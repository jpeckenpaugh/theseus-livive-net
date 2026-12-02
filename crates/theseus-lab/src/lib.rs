//! The Theseus Lab: a separate policy workbench around the frozen historical
//! machine.
//!
//! The historical run is still implemented only by `theseus-sm`'s
//! [`Theseus::autopilot_step`]. This crate adds *extension* policies for
//! experimentation. The [`PolicyKind::Historical`] and
//! [`PolicyKind::HistoricalCounterClockwise`] presets are thin wrappers around
//! `autopilot_step`; they are not reimplementations or mirrors of Shannon's
//! strategy.
//!
//! # Information budget
//!
//! A Lab policy never receives the machine. [`Brain::next`] and
//! [`Brain::observe`] see only a [`View`], which deliberately contains:
//!
//! * the mouse's current cell, heading, goal, and phase;
//! * the walls of the current cell only;
//! * the mouse's own relay memory;
//! * the configured turn direction.
//!
//! It does **not** contain the maze, the total wall mask, any future cell, or
//! any discovered-map structure. That keeps sensor-limited policies honest:
//! they can only learn from the current cell and from bump feedback, the same
//! channel the 1950 machine had. Future map-augmented or omniscient policies
//! must be labeled as different budgets and must never be ranked alongside
//! sensor-limited ones.
//!
//! # Determinism
//!
//! Everything here is deterministic. The only randomness is a local
//! SplitMix64 copy seeded per session; there is no clock, no threading, and no
//! hash-map iteration in any decision path. The action log plus the seed is the
//! replay handle. (`Theseus::state_key` is a core concern and is intentionally
//! not reused as the Lab's replay key.)

use theseus_sm::{
    Action, Cell, Direction, Maze, MazeParseError, Mode, Status, StepResult, Theseus,
    TurnDirection, N_CELLS,
};

/// Seed used by [`LabSession::new`] and [`LabSession::from_ascii`].
pub const LAB_DEFAULT_SEED: u64 = 0x5EED_1AB5;

/// Coarse phase visible to a policy.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Phase {
    /// Exploring; the historical machine is still learning.
    Explore,
    /// Following learned memory toward the goal.
    Goal,
    /// The goal has been reached.
    Solved,
}

/// The restricted information a Lab policy may use.
///
/// This is the whole perception surface. There is intentionally no accessor for
/// the maze, the full wall set, or unvisited cells. `memory` is the mouse's own
/// relay bank, not a map of walls the mouse has seen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct View {
    /// Current cell.
    pub position: Cell,
    /// Current facing direction.
    pub heading: Direction,
    /// Goal cell.
    pub goal: Cell,
    /// Open exits from the current cell, indexed by [`Direction::index`].
    /// `true` means the exit is passable. Current cell only.
    pub open: [bool; 4],
    /// The mouse's own 2-bit last-exit relay for every cell.
    pub memory: [Direction; N_CELLS],
    /// Rotation direction configured on the machine.
    pub turn: TurnDirection,
    /// Current explore/goal/solved phase.
    pub phase: Phase,
}

impl View {
    /// Project the public state of `machine` into a restricted view.
    fn from_machine(machine: &Theseus) -> View {
        let mut open = [false; 4];
        for dir in Direction::ALL {
            open[dir.index()] = machine.is_open(dir);
        }

        let phase = match (machine.status(), machine.mode()) {
            (Status::Solved, _) => Phase::Solved,
            (Status::Running, Mode::Goal) => Phase::Goal,
            (Status::Running, Mode::Explore) => Phase::Explore,
        };

        View {
            position: machine.position(),
            heading: machine.heading(),
            goal: machine.goal(),
            open,
            memory: *machine.memory(),
            turn: machine.turn_direction(),
            phase,
        }
    }

    /// Whether the current cell has a passable exit in `dir`.
    pub const fn is_open(&self, dir: Direction) -> bool {
        self.open[dir.index()]
    }

    /// Open exits in canonical N, E, S, W order.
    pub fn open_directions(&self) -> impl Iterator<Item = Direction> + '_ {
        Direction::ALL
            .iter()
            .copied()
            .filter(move |dir| self.is_open(*dir))
    }
}

/// What happened after a policy's chosen direction was executed.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Outcome {
    /// The mouse entered the next cell.
    Moved,
    /// The whiskers hit a wall; the mouse stayed put.
    Bumped,
    /// The move entered the goal cell.
    ReachedGoal,
    /// Goal mode exceeded its timeout and fell back to exploration.
    TimedOut,
    /// The action could not advance the mouse. Reserved for future
    /// multi-mouse contention; not produced by a normal single-mouse tick.
    Blocked,
}

/// A policy that decides one direction at a time from a restricted [`View`].
pub trait Brain {
    /// Choose the direction to attempt.
    fn next(&mut self, view: &View) -> Direction;

    /// Receive the result of the attempted move. `view` is the post-move view,
    /// so the brain can see its updated position, current-cell walls, and relay
    /// memory.
    fn observe(&mut self, view: &View, outcome: Outcome);
}

/// The presets available in the Lab.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum PolicyKind {
    /// Shannon's historical strategy, wrapping [`Theseus::autopilot_step`].
    Historical,
    /// The same wrapper around a counterclockwise machine.
    HistoricalCounterClockwise,
    /// Uniform choice among open exits, seeded locally.
    RandomOpen,
    /// Classic left-hand wall follower.
    WallFollowerLeft,
}

impl PolicyKind {
    /// Every preset, in display order.
    pub const ALL: [PolicyKind; 4] = [
        PolicyKind::Historical,
        PolicyKind::HistoricalCounterClockwise,
        PolicyKind::RandomOpen,
        PolicyKind::WallFollowerLeft,
    ];

    /// Stable short name for logs, tables, and future UI.
    pub const fn name(self) -> &'static str {
        match self {
            PolicyKind::Historical => "historical",
            PolicyKind::HistoricalCounterClockwise => "historical-ccw",
            PolicyKind::RandomOpen => "random-open",
            PolicyKind::WallFollowerLeft => "wall-follower-left",
        }
    }

    /// Whether this preset is the historical `autopilot_step` wrapper.
    pub const fn is_historical(self) -> bool {
        matches!(
            self,
            PolicyKind::Historical | PolicyKind::HistoricalCounterClockwise
        )
    }
}

/// Local deterministic SplitMix64. The core's copy is private by design, so the
/// Lab carries its own to keep randomness seeded and replayable.
#[derive(Clone, Debug)]
struct SplitMix64 {
    state: u64,
}

impl SplitMix64 {
    const fn new(seed: u64) -> SplitMix64 {
        SplitMix64 { state: seed }
    }

    fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
}

/// Deterministic baseline: uniform choice among open exits.
#[derive(Clone, Debug)]
pub struct RandomOpenBrain {
    rng: SplitMix64,
}

impl RandomOpenBrain {
    /// Create the baseline with an explicit seed.
    pub const fn new(seed: u64) -> RandomOpenBrain {
        RandomOpenBrain {
            rng: SplitMix64::new(seed),
        }
    }
}

impl Brain for RandomOpenBrain {
    fn next(&mut self, view: &View) -> Direction {
        let mut open = [Direction::North; 4];
        let mut count = 0usize;
        for dir in Direction::ALL {
            if view.is_open(dir) {
                open[count] = dir;
                count += 1;
            }
        }

        if count == 0 {
            // No passable exit: bump a deterministic pseudo-random direction.
            return Direction::ALL[(self.rng.next_u64() % 4) as usize];
        }

        open[(self.rng.next_u64() % count as u64) as usize]
    }

    fn observe(&mut self, _view: &View, _outcome: Outcome) {}
}

/// Classic left-hand-rule wall follower. Stateless: it reads only the heading
/// and the current cell's open exits.
#[derive(Clone, Copy, Debug, Default)]
pub struct WallFollowerLeftBrain;

impl WallFollowerLeftBrain {
    /// Create the follower.
    pub const fn new() -> WallFollowerLeftBrain {
        WallFollowerLeftBrain
    }
}

impl Brain for WallFollowerLeftBrain {
    fn next(&mut self, view: &View) -> Direction {
        let left = view.heading.turn(TurnDirection::CounterClockwise);
        let right = view.heading.turn(TurnDirection::Clockwise);
        for dir in [left, view.heading, right, view.heading.opposite()] {
            if view.is_open(dir) {
                return dir;
            }
        }

        // Fully enclosed (not reachable in a boundary-closed single maze): bump.
        view.heading
    }

    fn observe(&mut self, _view: &View, _outcome: Outcome) {}
}

/// One recorded decision.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LabTick {
    /// The machine's result for this decision.
    pub result: StepResult,
    /// The direction attempted.
    pub action: Direction,
    /// Classified outcome passed to a brain.
    pub outcome: Outcome,
}

/// Aggregate result of a Lab run.
///
/// All fields are derived from public [`StepResult`] values and positions.
/// `path_len` is the number of successful moves and therefore matches `moves`
/// in this single-mouse slice; it is kept separate because later slices may
/// distinguish attempted path length from replayable edges.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct LabSummary {
    /// Seed used by the session's randomness.
    pub seed: u64,
    /// Decisions made, including bumps and timeout events.
    pub steps: u32,
    /// Successful cell entries.
    pub moves: u32,
    /// Wall contacts.
    pub bumps: u32,
    /// Goal-mode timeout events.
    pub timeouts: u32,
    /// Whether the goal was reached.
    pub solved: bool,
    /// Distinct cells occupied at any point, including the start.
    pub unique_cells_visited: u32,
    /// Successful moves (replayable path length).
    pub path_len: u32,
    /// Every attempted direction, in order.
    pub actions: Vec<Direction>,
}

enum Driver {
    Historical,
    Brain(Box<dyn Brain>),
}

/// One Lab run: a Theseus machine plus either the historical wrapper or a
/// restricted-perception brain.
pub struct LabSession {
    machine: Theseus,
    driver: Driver,
    policy: PolicyKind,
    seed: u64,
    visited: [bool; N_CELLS],
    summary: LabSummary,
}

impl LabSession {
    /// Build a session with the default seed.
    pub fn new(policy: PolicyKind, maze: Maze, start: Cell, goal: Cell) -> LabSession {
        LabSession::with_seed(policy, maze, start, goal, LAB_DEFAULT_SEED)
    }

    /// Build a session with an explicit seed. Only brain presets consume it.
    pub fn with_seed(
        policy: PolicyKind,
        maze: Maze,
        start: Cell,
        goal: Cell,
        seed: u64,
    ) -> LabSession {
        let machine = match policy {
            PolicyKind::HistoricalCounterClockwise => {
                Theseus::with_turn(maze, start, goal, TurnDirection::CounterClockwise)
            }
            _ => Theseus::new(maze, start, goal),
        };

        let driver = match policy {
            PolicyKind::Historical | PolicyKind::HistoricalCounterClockwise => Driver::Historical,
            PolicyKind::RandomOpen => Driver::Brain(Box::new(RandomOpenBrain::new(seed))),
            PolicyKind::WallFollowerLeft => Driver::Brain(Box::new(WallFollowerLeftBrain::new())),
        };

        LabSession::assemble(machine, driver, policy, seed)
    }

    /// Parse an ASCII maze and build a session with the default seed.
    pub fn from_ascii(
        policy: PolicyKind,
        text: &str,
        start: Cell,
        goal: Cell,
    ) -> Result<LabSession, MazeParseError> {
        LabSession::from_ascii_with_seed(policy, text, start, goal, LAB_DEFAULT_SEED)
    }

    /// Parse an ASCII maze and build a session with an explicit seed.
    pub fn from_ascii_with_seed(
        policy: PolicyKind,
        text: &str,
        start: Cell,
        goal: Cell,
        seed: u64,
    ) -> Result<LabSession, MazeParseError> {
        let maze = Maze::from_ascii(text)?;
        Ok(LabSession::with_seed(policy, maze, start, goal, seed))
    }

    fn assemble(machine: Theseus, driver: Driver, policy: PolicyKind, seed: u64) -> LabSession {
        let mut visited = [false; N_CELLS];
        visited[machine.position().index()] = true;

        LabSession {
            machine,
            driver,
            policy,
            seed,
            visited,
            summary: LabSummary {
                seed,
                unique_cells_visited: 1,
                ..LabSummary::default()
            },
        }
    }

    /// The preset this session was built with.
    pub const fn policy(&self) -> PolicyKind {
        self.policy
    }

    /// Seed used by this session's randomness. Pair with [`LabSession::actions`]
    /// for replay.
    pub const fn seed(&self) -> u64 {
        self.seed
    }

    /// Current cell.
    pub const fn position(&self) -> Cell {
        self.machine.position()
    }

    /// Current heading.
    pub const fn heading(&self) -> Direction {
        self.machine.heading()
    }

    /// Current goal.
    pub const fn goal(&self) -> Cell {
        self.machine.goal()
    }

    /// Current run status.
    pub const fn status(&self) -> Status {
        self.machine.status()
    }

    /// Whether the goal has been reached.
    pub const fn solved(&self) -> bool {
        matches!(self.machine.status(), Status::Solved)
    }

    /// The current restricted view a brain would see.
    pub fn view(&self) -> View {
        View::from_machine(&self.machine)
    }

    /// Summary so far.
    pub const fn summary(&self) -> &LabSummary {
        &self.summary
    }

    /// The action log so far.
    pub fn actions(&self) -> &[Direction] {
        &self.summary.actions
    }

    /// Advance one decision, or return `None` once the goal has been reached.
    ///
    /// Historical presets call [`Theseus::autopilot_step`] directly and translate
    /// its result. Brain presets build a [`View`], ask the brain for a direction,
    /// apply it, and report the post-move view and outcome.
    pub fn tick(&mut self) -> Option<LabTick> {
        if self.machine.status() == Status::Solved {
            return None;
        }

        let view = self.view();
        let (action, result) = match &mut self.driver {
            Driver::Historical => {
                let result = self.machine.autopilot_step()?;
                (result.direction, result)
            }
            Driver::Brain(brain) => {
                let direction = brain.next(&view);
                let result = self.machine.apply(Action::Move(direction));
                let outcome = classify(result);
                let after = View::from_machine(&self.machine);
                brain.observe(&after, outcome);
                (direction, result)
            }
        };

        let outcome = classify(result);
        self.record(result, action);

        Some(LabTick {
            result,
            action,
            outcome,
        })
    }

    /// Tick until the goal is reached or `max_steps` decisions have been made.
    pub fn run(&mut self, max_steps: u32) -> LabSummary {
        for _ in 0..max_steps {
            if self.tick().is_none() {
                break;
            }
        }

        self.summary.clone()
    }

    fn record(&mut self, result: StepResult, action: Direction) {
        self.summary.steps += 1;
        self.summary.actions.push(action);

        if result.moved {
            self.summary.moves += 1;
            self.summary.path_len += 1;
        }
        if result.bumped {
            self.summary.bumps += 1;
        }
        if result.timed_out {
            self.summary.timeouts += 1;
        }
        if result.reached_goal {
            self.summary.solved = true;
        }

        self.visited[result.to.index()] = true;
        let mut unique = 0u32;
        for was_visited in self.visited {
            if was_visited {
                unique += 1;
            }
        }
        self.summary.unique_cells_visited = unique;
    }
}

fn classify(result: StepResult) -> Outcome {
    if result.reached_goal {
        Outcome::ReachedGoal
    } else if result.timed_out {
        Outcome::TimedOut
    } else if result.bumped {
        Outcome::Bumped
    } else if result.moved {
        Outcome::Moved
    } else {
        Outcome::Blocked
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cell(row: u8, col: u8) -> Cell {
        Cell::new(row, col).unwrap()
    }

    #[test]
    fn view_only_exposes_the_current_cell() {
        let maze = Maze::open();
        let session = LabSession::new(PolicyKind::WallFollowerLeft, maze, cell(2, 2), cell(4, 4));
        let view = session.view();

        assert_eq!(view.position, cell(2, 2));
        assert_eq!(view.open, [true; 4]);
        assert_eq!(view.phase, Phase::Explore);
    }

    #[test]
    fn boundary_view_reports_walls() {
        let session = LabSession::new(
            PolicyKind::WallFollowerLeft,
            Maze::open(),
            cell(0, 0),
            cell(4, 4),
        );
        let view = session.view();

        assert!(!view.is_open(Direction::North));
        assert!(!view.is_open(Direction::West));
        assert!(view.is_open(Direction::East));
        assert!(view.is_open(Direction::South));
    }
}
