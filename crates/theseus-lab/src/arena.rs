//! Lockstep arena: N policies race the identical maze under an identical fault
//! schedule.
//!
//! # Fairness
//!
//! [`Arena::new`] clones one maze into every board and gives every board the
//! same start, goal, turn direction, memory initialization, seed, fault
//! schedule, and step budget. Only [`PolicyKind`] varies.
//!
//! [`Arena::tick_all`] advances every still-running board exactly once per tick.
//! The fault schedule is queried at the arena's current tick, so a
//! [`FaultMode::Shared`] run fires the same events on every board. A
//! [`FaultMode::Clean`] run calls the ordinary [`LabSession::tick`] path, which
//! is why it reproduces an individual session exactly.
//!
//! # Outcomes
//!
//! * [`ArenaOutcome::Solved`] — the goal was reached.
//! * [`ArenaOutcome::Exhausted`] — the step budget was reached first.
//! * [`ArenaOutcome::Looped`] — either a repeated `Theseus::state_key()` on a
//!   clean run (a deterministic cycle) or, under faults, no new cell for
//!   [`STAGNATION_LIMIT`] steps. Faults can break a clean cycle and can also
//!   create one, so the two detections are kept separate.
//! * [`ArenaOutcome::Running`] — still active.
//!
//! # Scoring
//!
//! One formula, clamped at zero:
//!
//! ```text
//! solved    = 500 + max(0, 200 - steps) + 5 * unique_cells - 2 * bumps
//! otherwise = 0
//! ```
//!
//! `unique_cells` counts every cell occupied at least once, including the start
//! and any cell reached by a fault-driven extra move.

use crate::{
    faults::{FaultEvent, FaultKind, FaultMode, FaultSchedule, FaultSpec},
    LabSession, LabSummary, PolicyKind,
};
use theseus_sm::{Cell, Direction, Maze, N_CELLS};

/// Default step budget for an arena run.
pub const ARENA_STEP_BUDGET: u32 = 1000;

/// Steps without visiting a new cell before a faulted board is called looped.
pub const STAGNATION_LIMIT: u32 = 200;

/// Terminal or active state of one arena board.
#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum ArenaOutcome {
    Running,
    Solved,
    Looped,
    Exhausted,
}

impl ArenaOutcome {
    /// Stable numeric code for the JS ABI.
    pub const fn code(self) -> u8 {
        match self {
            ArenaOutcome::Running => 0,
            ArenaOutcome::Solved => 1,
            ArenaOutcome::Looped => 2,
            ArenaOutcome::Exhausted => 3,
        }
    }
}

/// Configuration for one arena.
#[derive(Clone, Debug)]
pub struct ArenaConfig {
    /// Maze cloned into every board.
    pub maze: Maze,
    pub start: Cell,
    pub goal: Cell,
    /// Seed for the fault schedule and, unchanged, for every session.
    pub seed: u64,
    pub mode: FaultMode,
    pub faults: Vec<FaultSpec>,
    pub policies: Vec<PolicyKind>,
    pub step_budget: u32,
}

impl ArenaConfig {
    /// A clean config on an open maze, with the default budget.
    pub fn clean(maze: Maze, start: Cell, goal: Cell, seed: u64, policies: Vec<PolicyKind>) -> Self {
        ArenaConfig {
            maze,
            start,
            goal,
            seed,
            mode: FaultMode::Clean,
            faults: Vec::new(),
            policies,
            step_budget: ARENA_STEP_BUDGET,
        }
    }
}

/// Tracks a clean run's repeated signatures.
///
/// A repeated [`Theseus::state_key`](theseus_sm::Theseus::state_key) means the
/// deterministic machine is in a cycle: the future can only repeat. Kept as a
/// standalone helper so the detector itself is unit-testable.
#[derive(Clone, Debug, Default)]
pub struct LoopDetector {
    seen: Vec<u128>,
}

impl LoopDetector {
    /// Start a detector with the initial signature already recorded.
    pub fn new(initial: u128) -> LoopDetector {
        LoopDetector {
            seen: vec![initial],
        }
    }

    /// Record `key`. Returns true if it was already present.
    pub fn observe(&mut self, key: u128) -> bool {
        if self.seen.contains(&key) {
            return true;
        }
        self.seen.push(key);
        false
    }

    /// Number of distinct signatures seen.
    pub fn len(&self) -> usize {
        self.seen.len()
    }

    /// Whether nothing has been recorded.
    pub fn is_empty(&self) -> bool {
        self.seen.is_empty()
    }
}

/// One racer: a Lab session plus arena bookkeeping.
pub struct ArenaBoard {
    session: LabSession,
    outcome: ArenaOutcome,
    last_fault: Option<FaultKind>,
    loops: LoopDetector,
    last_new_cell_step: u32,
    last_unique: u32,
}

impl ArenaBoard {
    fn new(session: LabSession) -> ArenaBoard {
        let unique = session.summary().unique_cells_visited;
        ArenaBoard {
            loops: LoopDetector::new(session.loop_signature()),
            session,
            outcome: ArenaOutcome::Running,
            last_fault: None,
            last_new_cell_step: 0,
            last_unique: unique,
        }
    }

    /// The board's policy.
    pub const fn policy(&self) -> PolicyKind {
        self.session.policy()
    }

    /// Current cell.
    pub const fn position(&self) -> Cell {
        self.session.position()
    }

    /// Current heading.
    pub const fn heading(&self) -> Direction {
        self.session.heading()
    }

    /// Current relay memory.
    pub fn memory(&self) -> [Direction; N_CELLS] {
        self.session.view().memory
    }

    /// Wall bitmask for one cell: bit 0=N, 1=E, 2=S, 3=W.
    pub fn cell_walls(&self, cell: Cell) -> u8 {
        self.session.cell_walls(cell)
    }

    /// Decisions made, including consumed fault ticks.
    pub fn steps(&self) -> u32 {
        self.session.summary().steps
    }

    /// Successful cell entries, including fault-driven extra moves.
    pub fn moves(&self) -> u32 {
        self.session.summary().moves
    }

    /// Wall contacts, including spurious instability bumps.
    pub fn bumps(&self) -> u32 {
        self.session.summary().bumps
    }

    /// Distinct cells occupied.
    pub fn unique_cells(&self) -> u32 {
        self.session.summary().unique_cells_visited
    }

    /// Current signature for replay and cycle inspection.
    pub fn state_key(&self) -> u128 {
        self.session.state_key()
    }

    /// Current outcome.
    pub const fn outcome(&self) -> ArenaOutcome {
        self.outcome
    }

    /// Last fault that fired on this board, if any.
    pub const fn last_fault(&self) -> Option<FaultKind> {
        self.last_fault
    }

    /// Readable `(tick, kind)` fault log.
    pub fn fault_log(&self) -> &[FaultEvent] {
        self.session.fault_log()
    }

    /// The underlying session, for inspection that the arena does not wrap.
    pub fn session(&self) -> &LabSession {
        &self.session
    }

    /// The score for this board under the documented formula.
    pub fn points(&self) -> i32 {
        match self.outcome {
            ArenaOutcome::Solved => {
                let summary = self.session.summary();
                let steps = summary.steps as i64;
                let unique = summary.unique_cells_visited as i64;
                let bumps = summary.bumps as i64;
                let score = 500 + (200 - steps).max(0) + 5 * unique - 2 * bumps;
                score.clamp(0, i32::MAX as i64) as i32
            }
            _ => 0,
        }
    }

    /// Summary so far.
    pub fn summary(&self) -> &LabSummary {
        self.session.summary()
    }

    fn settle(&mut self, step_budget: u32, clean_loops: bool) {
        if self.outcome != ArenaOutcome::Running {
            return;
        }

        if self.session.solved() {
            self.outcome = ArenaOutcome::Solved;
            return;
        }

        let summary = self.session.summary();
        if summary.steps >= step_budget {
            self.outcome = ArenaOutcome::Exhausted;
            return;
        }

        if clean_loops {
            if self.loops.observe(self.session.loop_signature()) {
                self.outcome = ArenaOutcome::Looped;
            }
        } else {
            let unique = summary.unique_cells_visited;
            if unique > self.last_unique {
                self.last_unique = unique;
                self.last_new_cell_step = summary.steps;
            }
            if summary
                .steps
                .saturating_sub(self.last_new_cell_step)
                >= STAGNATION_LIMIT
            {
                self.outcome = ArenaOutcome::Looped;
            }
        }
    }
}

/// A lockstep race of N policies on one cloned maze.
pub struct Arena {
    boards: Vec<ArenaBoard>,
    schedule: FaultSchedule,
    step_budget: u32,
    tick: u32,
}

impl Arena {
    /// Build an arena from a config. Every board gets a clone of the same maze
    /// and the same seed.
    pub fn new(config: ArenaConfig) -> Arena {
        let schedule = FaultSchedule::new(config.mode, config.seed, config.faults);
        let boards = config
            .policies
            .iter()
            .copied()
            .map(|policy| {
                let session = LabSession::with_seed(
                    policy,
                    config.maze,
                    config.start,
                    config.goal,
                    config.seed,
                );
                ArenaBoard::new(session)
            })
            .collect();

        Arena {
            boards,
            schedule,
            step_budget: config.step_budget,
            tick: 0,
        }
    }

    /// Number of boards.
    pub fn count(&self) -> usize {
        self.boards.len()
    }

    /// Current arena tick.
    pub const fn tick(&self) -> u32 {
        self.tick
    }

    /// Step budget.
    pub const fn step_budget(&self) -> u32 {
        self.step_budget
    }

    /// The fault schedule.
    pub fn schedule(&self) -> &FaultSchedule {
        &self.schedule
    }

    /// One board by index.
    pub fn board(&self, index: usize) -> Option<&ArenaBoard> {
        self.boards.get(index)
    }

    /// Every board.
    pub fn boards(&self) -> &[ArenaBoard] {
        &self.boards
    }

    /// Whether at least one board is still running.
    pub fn has_running(&self) -> bool {
        self.boards
            .iter()
            .any(|board| board.outcome == ArenaOutcome::Running)
    }

    /// Advance every still-running board exactly once.
    ///
    /// Returns true while at least one board is still running afterwards.
    pub fn tick_all(&mut self) -> bool {
        if !self.has_running() {
            return false;
        }

        let tick = self.tick;
        let seed = self.schedule.seed();
        let step_budget = self.step_budget;
        let clean = self.schedule.mode() == FaultMode::Clean || self.schedule.is_empty();

        for (index, board) in self.boards.iter_mut().enumerate() {
            if board.outcome != ArenaOutcome::Running {
                continue;
            }

            let events = self.schedule.events_for(index, tick);
            if events.is_empty() {
                board.session.tick();
            } else {
                board
                    .session
                    .tick_faulted(tick, &events, seed, index as u32);
            }
            if let Some(kind) = events.last() {
                board.last_fault = Some(*kind);
            }
            board.settle(step_budget, clean);
        }

        self.tick += 1;
        self.has_running()
    }

    /// Tick until every board finishes or `max_ticks` is reached. Returns the
    /// number of ticks advanced by this call.
    pub fn run(&mut self, max_ticks: u32) -> u32 {
        let mut advanced = 0;
        while advanced < max_ticks && self.has_running() {
            self.tick_all();
            advanced += 1;
        }
        advanced
    }

    /// Count of solved boards.
    pub fn solved_count(&self) -> usize {
        self.count_outcome(ArenaOutcome::Solved)
    }

    /// Count of looped boards.
    pub fn looped_count(&self) -> usize {
        self.count_outcome(ArenaOutcome::Looped)
    }

    /// Count of exhausted boards.
    pub fn exhausted_count(&self) -> usize {
        self.count_outcome(ArenaOutcome::Exhausted)
    }

    /// Sum of every board's points.
    pub fn total_points(&self) -> i32 {
        self.boards.iter().map(ArenaBoard::points).sum()
    }

    fn count_outcome(&self, outcome: ArenaOutcome) -> usize {
        self.boards
            .iter()
            .filter(|board| board.outcome == outcome)
            .count()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::faults::FaultSpec;
    use theseus_sm::Cell;

    const VIDEO1: &str = include_str!("../../../vendor/TheseusSimProcessing/Theseus/video1.maze");

    fn cell(row: u8, col: u8) -> Cell {
        Cell::new(row, col).unwrap()
    }

    fn video1_arena(mode: FaultMode, faults: Vec<FaultSpec>, budget: u32) -> Arena {
        Arena::new(ArenaConfig {
            maze: Maze::from_ascii(VIDEO1).unwrap(),
            start: cell(0, 0),
            goal: cell(4, 4),
            seed: 42,
            mode,
            faults,
            policies: PolicyKind::ALL.to_vec(),
            step_budget: budget,
        })
    }

    #[test]
    fn loop_detector_flags_a_repeated_signature() {
        let mut detector = LoopDetector::new(7);
        assert!(!detector.observe(8));
        assert!(!detector.observe(9));
        assert!(detector.observe(8));
        assert_eq!(detector.len(), 3);
    }

    #[test]
    fn clean_arena_matches_individual_sessions() {
        let arena = {
            let mut arena = video1_arena(FaultMode::Clean, Vec::new(), 1000);
            arena.run(1000);
            arena
        };

        for (index, policy) in PolicyKind::ALL.iter().copied().enumerate() {
            let mut session =
                LabSession::from_ascii_with_seed(policy, VIDEO1, cell(0, 0), cell(4, 4), 42)
                    .unwrap();
            session.run(1000);

            let board = arena.board(index).unwrap();
            assert_eq!(board.policy(), policy);
            assert_eq!(board.position(), session.position(), "position {}", policy.name());
            assert_eq!(board.outcome(), ArenaOutcome::Solved, "outcome {}", policy.name());
            assert_eq!(board.steps(), session.summary().steps, "steps {}", policy.name());
            assert_eq!(board.moves(), session.summary().moves, "moves {}", policy.name());
            assert_eq!(board.bumps(), session.summary().bumps, "bumps {}", policy.name());
        }
    }

    #[test]
    fn shared_and_independent_schedules_are_deterministic() {
        let specs = vec![
            FaultSpec::new(FaultKind::SensorGlitch, 10),
            FaultSpec::new(FaultKind::FaultyThruster, 10),
        ];

        let a = video1_arena(FaultMode::Shared, specs.clone(), 1000);
        let b = video1_arena(FaultMode::Shared, specs.clone(), 1000);
        for tick in 0..100 {
            assert_eq!(a.schedule().events_for(0, tick), b.schedule().events_for(0, tick));
        }

        // Shared: every board sees the same events.
        for tick in 0..100 {
            let reference = a.schedule().events_for(0, tick);
            for board in 1..a.count() {
                assert_eq!(a.schedule().events_for(board, tick), reference);
            }
        }

        // Independent: boards diverge somewhere in the first 200 ticks.
        let independent = video1_arena(FaultMode::Independent, specs, 1000);
        let mut diverged = false;
        for tick in 0..200 {
            if independent.schedule().events_for(0, tick)
                != independent.schedule().events_for(1, tick)
            {
                diverged = true;
                break;
            }
        }
        assert!(diverged);
    }

    #[test]
    fn dropped_promise_clean_and_faulted_runs_differ() {
        let mut clean = video1_arena(FaultMode::Clean, Vec::new(), 1000);
        clean.run(1000);

        let heavy = vec![
            FaultSpec::new(FaultKind::SensorGlitch, 100),
            FaultSpec::new(FaultKind::FaultyThruster, 100),
        ];
        let mut faulted = video1_arena(FaultMode::Shared, heavy, 1000);
        faulted.run(1000);

        assert!(clean.solved_count() > 0);
        assert!(faulted.solved_count() < clean.solved_count());
        assert_ne!(clean.total_points(), faulted.total_points());
    }

    #[test]
    fn budget_of_one_exhausts_an_unsolved_board() {
        let mut arena = video1_arena(FaultMode::Clean, Vec::new(), 1);
        arena.tick_all();
        for board in arena.boards() {
            assert_eq!(board.steps(), 1);
            assert_eq!(board.outcome(), ArenaOutcome::Exhausted);
        }
        assert_eq!(arena.exhausted_count(), arena.count());
    }

    #[test]
    fn fault_log_records_ticks_and_kinds() {
        let mut arena = video1_arena(
            FaultMode::Shared,
            vec![FaultSpec::new(FaultKind::FaultyThruster, 100)],
            50,
        );
        arena.run(50);
        for board in arena.boards() {
            assert!(!board.fault_log().is_empty());
            for event in board.fault_log() {
                assert_eq!(event.kind, FaultKind::FaultyThruster);
            }
        }
    }
}
