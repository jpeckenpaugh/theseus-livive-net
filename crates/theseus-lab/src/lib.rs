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

mod arena;
mod faults;
mod predictor;
mod predictor_weights;

pub use arena::{
    Arena, ArenaBoard, ArenaConfig, ArenaOutcome, LoopDetector, ARENA_STEP_BUDGET, STAGNATION_LIMIT,
};
pub use faults::{
    parse_faults_csv, FaultEvent, FaultKind, FaultMode, FaultSchedule, FaultSpec,
};
pub use predictor::{
    feature_vector, predict_win_probabilities, predictor_info, PredictorInfo, FEATURE_COUNT,
    MAZE_IDS, MODE_IDS,
};

use faults::{direction_from_hash, effect_hash, mix64};

use theseus_sm::{
    Action, Cell, Direction, Maze, MazeParseError, Mode, Status, StepResult, Theseus,
    TurnDirection, N_CELLS,
};

/// Seed used by [`LabSession::new`] and [`LabSession::from_ascii`].
pub const LAB_DEFAULT_SEED: u64 = 0x5EED_1AB5;

// Effect salts keep each fault's derived choices independent.
const SALT_MEMORY_CELL: u64 = 0x1D8E_4E27_C47D_124F;
const SALT_MEMORY_DIR: u64 = 0x2C1B_3E5A_7F90_6D11;
const SALT_MAGNET: u64 = 0x6A09_E667_F3BC_C908;
const SALT_BENT: u64 = 0x3C6E_F372_FE94_F82B;
const SALT_INSTABILITY: u64 = 0xA54F_F53A_5F1D_36F1;
const SALT_WIND: u64 = 0x510E_527F_ADE6_82D1;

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

    /// Deterministic state beyond the machine, mixed into the arena's cycle
    /// signature. Stateless brains keep the default. A seeded brain must
    /// include its generator so a repeated machine state is a genuine cycle.
    fn signature(&self) -> u128 {
        0
    }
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

    fn signature(&self) -> u128 {
        self.rng.state as u128
    }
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
    fault_log: Vec<FaultEvent>,
    last_view: Option<View>,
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
            fault_log: Vec::new(),
            last_view: None,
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

    /// Wall bitmask for one cell: bit 0=N, 1=E, 2=S, 3=W.
    pub fn cell_walls(&self, cell: Cell) -> u8 {
        let mut walls = 0u8;
        for (bit, direction) in Direction::ALL.iter().enumerate() {
            if self.machine.maze().has_wall(cell, *direction) {
                walls |= 1 << bit;
            }
        }
        walls
    }

    /// Packed core signature, used by the arena's clean-run cycle detector.
    pub fn state_key(&self) -> u128 {
        self.machine.state_key()
    }

    /// Cycle signature: the core `state_key` plus the policy's own deterministic
    /// state (a seeded brain's generator) and the goal-mode counter.
    ///
    /// `Theseus::state_key` alone is not a complete signature for the Lab,
    /// because a RandomOpen brain carries an RNG that the core cannot see and
    /// the core omits `goal_moves`. A repeat of this value therefore implies a
    /// true repeat of the whole decision system.
    pub fn loop_signature(&self) -> u128 {
        let policy = match &self.driver {
            Driver::Historical => 0,
            Driver::Brain(brain) => brain.signature(),
        };
        let key = self.machine.state_key();
        let extra = policy ^ (self.machine.goal_moves() as u128);
        let lo = mix64(key as u64 ^ mix64(extra as u64));
        let hi = mix64(
            (key >> 64) as u64
                ^ (extra >> 64) as u64
                ^ 0xA54F_F53A_5F1D_36F1,
        );
        ((hi as u128) << 64) | lo as u128
    }

    /// The readable `(tick, kind)` fault log for this board.
    pub fn fault_log(&self) -> &[FaultEvent] {
        &self.fault_log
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
        self.last_view = Some(View::from_machine(&self.machine));

        Some(LabTick {
            result,
            action,
            outcome,
        })
    }

    /// Advance one decision under a faulted tick.
    ///
    /// `events` is the schedule's output for this board at `tick`. `run_seed`
    /// and `board` derive the deterministic effect choices. See the
    /// [fault module](crate::faults) for the settled semantics and the
    /// Historical perception approximation.
    pub fn tick_faulted(
        &mut self,
        tick: u32,
        events: &[FaultKind],
        run_seed: u64,
        board: u32,
    ) -> Option<LabTick> {
        if self.machine.status() == Status::Solved {
            return None;
        }

        let mut has = [false; 9];
        for kind in events {
            has[kind.index()] = true;
            if *kind != FaultKind::SolarFlare {
                self.fault_log.push(FaultEvent {
                    tick,
                    kind: *kind,
                });
            }
        }

        let is_historical = matches!(self.driver, Driver::Historical);
        let sensor = has[FaultKind::SensorGlitch.index()];
        let bent = has[FaultKind::BentWhisker.index()];
        let gear = has[FaultKind::GearFault.index()];
        let wind = has[FaultKind::WindShear.index()];

        // Magnet chooses per event: grip loss drops the command, uncommanded
        // fire adds a move after it.
        let magnet_hits = has[FaultKind::MagnetFault.index()];
        let magnet_hash = effect_hash(run_seed, board, tick, SALT_MAGNET);
        let magnet_extra = magnet_hits && (magnet_hash & 1 == 1);
        let magnet_drop = magnet_hits && !magnet_extra;

        let mut drop = has[FaultKind::FaultyThruster.index()] || magnet_drop;
        let mut spurious_bump = false;
        if has[FaultKind::Instability.index()] {
            let instability_hash = effect_hash(run_seed, board, tick, SALT_INSTABILITY);
            if instability_hash & 1 == 0 {
                drop = true;
            } else {
                spurious_bump = true;
            }
        }

        // Historical presets have no View to lie to. Sensor glitch becomes a
        // lost beat; bent whisker does nothing.
        if is_historical && sensor {
            drop = true;
        }

        // Memory corruption is a real relay write before the decision.
        if has[FaultKind::MemoryCorruption.index()] {
            let cell_hash = effect_hash(run_seed, board, tick, SALT_MEMORY_CELL);
            let dir_hash = effect_hash(run_seed, board, tick, SALT_MEMORY_DIR);
            if let Some(cell) = Cell::from_index((cell_hash % N_CELLS as u64) as u8) {
                self.machine.set_memory(cell, direction_from_hash(dir_hash));
            }
        }

        if drop || spurious_bump {
            let from = self.machine.position();
            let direction = self.machine.heading();
            if spurious_bump {
                // Mimic the core's wall-contact response: rotate the current
                // cell's relay one step, without moving the mouse.
                let rotated = self
                    .machine
                    .memory_at(from)
                    .turn(self.machine.turn_direction());
                self.machine.set_memory(from, rotated);
            }
            let result = StepResult {
                valid: true,
                moved: false,
                bumped: spurious_bump,
                reached_goal: false,
                timed_out: false,
                from,
                to: from,
                direction,
                mode: self.machine.mode(),
                status: self.machine.status(),
            };
            let outcome = classify(result);
            self.record(result, direction);
            self.last_view = Some(View::from_machine(&self.machine));
            return Some(LabTick {
                result,
                action: direction,
                outcome,
            });
        }

        let current = View::from_machine(&self.machine);
        let (action, result) = if is_historical {
            let result = self.machine.autopilot_step()?;
            (result.direction, result)
        } else {
            // Perception faults live only on the restricted View path.
            let mut decision_view = if sensor {
                self.last_view.unwrap_or(current)
            } else {
                current
            };
            if bent {
                let hash = effect_hash(run_seed, board, tick, SALT_BENT);
                let bit = (hash % 4) as usize;
                decision_view.open[bit] = !decision_view.open[bit];
            }

            let direction = match &mut self.driver {
                Driver::Brain(brain) => brain.next(&decision_view),
                Driver::Historical => unreachable!("historical handled above"),
            };
            let result = self.machine.apply(Action::Move(direction));
            if let Driver::Brain(brain) = &mut self.driver {
                let outcome = classify(result);
                let after = View::from_machine(&self.machine);
                brain.observe(&after, outcome);
            }
            (direction, result)
        };

        // Action-stream faults are extra `apply` calls after the commanded
        // action. Gear slips clockwise; magnet fire and wind shear use their
        // own deterministic directions.
        if gear || magnet_extra || wind {
            if gear {
                let direction = result.direction.turn(TurnDirection::Clockwise);
                let extra = self.machine.apply(Action::Move(direction));
                self.record_extra(extra);
            }
            if magnet_extra {
                let hash = effect_hash(run_seed, board, tick, SALT_MAGNET);
                let direction = direction_from_hash(hash >> 8);
                let extra = self.machine.apply(Action::Move(direction));
                self.record_extra(extra);
            }
            if wind {
                let hash = mix64(
                    run_seed
                        ^ (tick as u64).wrapping_mul(0xD6E8_FEB8_6659_FD93)
                        ^ SALT_WIND,
                );
                let direction = direction_from_hash(hash);
                let extra = self.machine.apply(Action::Move(direction));
                self.record_extra(extra);
            }
        }

        let outcome = classify(result);
        self.record(result, action);
        self.last_view = Some(View::from_machine(&self.machine));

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

        self.recompute_unique(result.to);
    }

    /// Record a fault-driven extra move. It updates physical counters and
    /// unique cells but does not consume a decision tick and is not appended to
    /// the action log.
    fn record_extra(&mut self, result: StepResult) {
        if !result.valid {
            return;
        }
        if result.moved {
            self.summary.moves += 1;
            self.summary.path_len += 1;
        }
        if result.bumped {
            self.summary.bumps += 1;
        }
        if result.reached_goal {
            self.summary.solved = true;
        }
        self.recompute_unique(result.to);
    }

    fn recompute_unique(&mut self, cell: Cell) {
        self.visited[cell.index()] = true;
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

    #[test]
    fn faulty_thruster_consumes_a_tick_without_moving() {
        let mut session =
            LabSession::new(PolicyKind::Historical, Maze::open(), cell(2, 2), cell(4, 4));
        let before = session.position();
        let tick = session
            .tick_faulted(0, &[FaultKind::FaultyThruster], 1, 0)
            .unwrap();

        assert_eq!(session.position(), before);
        assert!(!tick.result.moved);
        assert_eq!(session.summary().steps, 1);
        assert_eq!(session.fault_log().len(), 1);
        assert_eq!(session.fault_log()[0].tick, 0);
    }

    #[test]
    fn gear_fault_adds_a_perpendicular_move() {
        let mut session =
            LabSession::new(PolicyKind::Historical, Maze::open(), cell(2, 2), cell(4, 4));
        let tick = session
            .tick_faulted(0, &[FaultKind::GearFault], 1, 0)
            .unwrap();

        assert_eq!(session.summary().steps, 1);
        // One commanded move plus one gear-slip move.
        assert_eq!(session.summary().moves, 2);
        assert_eq!(
            tick.result.direction.turn(TurnDirection::Clockwise),
            Direction::South
        );
        assert_eq!(session.position(), cell(3, 3));
    }

    #[test]
    fn memory_corruption_writes_a_relay() {
        let mut session =
            LabSession::new(PolicyKind::Historical, Maze::open(), cell(2, 2), cell(4, 4));
        let before = session.view().memory;
        session.tick_faulted(0, &[FaultKind::MemoryCorruption], 7, 1);
        assert_ne!(session.view().memory, before);
    }

    #[test]
    fn historical_sensor_glitch_is_a_lost_beat() {
        let mut session =
            LabSession::new(PolicyKind::Historical, Maze::open(), cell(2, 2), cell(4, 4));
        let before = session.position();
        let tick = session
            .tick_faulted(0, &[FaultKind::SensorGlitch], 1, 0)
            .unwrap();
        assert_eq!(session.position(), before);
        assert!(!tick.result.bumped);
        assert_eq!(session.summary().steps, 1);
    }
}
