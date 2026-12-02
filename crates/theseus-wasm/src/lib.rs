//! Browser-facing wrapper over `theseus-sm`.
//!
//! The wrapper is intentionally thin: it stores a [`Theseus`] machine, exposes
//! scalar getters for the renderer, and returns observations/masks as `Vec<f32>`.
//! The rules live in the `no_std` core.

use theseus_lab::{
    parse_faults_csv, predict_win_probabilities, predictor_info as lab_predictor_info,
    Arena as LabArena, ArenaConfig, FaultKind, FaultMode, FaultSpec, LabSession as Lab, PolicyKind,
};
use theseus_sm::{
    Action, Cell, Direction, Maze, Mode, RandomPolicy, Status, StepResult, Theseus, N_ACTIONS,
    N_OBS,
};
use wasm_bindgen::prelude::*;

const PRESETS: [(&str, &str); 5] = [
    (
        "getty",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/getty.maze"),
    ),
    (
        "trace",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/trace.maze"),
    ),
    (
        "video1",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/video1.maze"),
    ),
    (
        "video2",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/video2.maze"),
    ),
    (
        "video2a",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/video2a.maze"),
    ),
];

fn cell_from(index: u8) -> Result<Cell, JsValue> {
    Cell::from_index(index).ok_or_else(|| JsValue::from_str("cell index must be 0..25"))
}

fn direction_from(index: u8) -> Result<Direction, JsValue> {
    Direction::ALL
        .get(index as usize)
        .copied()
        .ok_or_else(|| JsValue::from_str("direction must be 0..4"))
}

/// One browser session.
#[wasm_bindgen]
pub struct Session {
    machine: Theseus,
    random: RandomPolicy,
    start: Cell,
    last: LastStep,
}

#[derive(Clone, Copy, Debug, Default)]
struct LastStep {
    valid: bool,
    moved: bool,
    bumped: bool,
    reached_goal: bool,
    timed_out: bool,
    from: u8,
    to: u8,
    direction: u8,
}

impl LastStep {
    fn record(&mut self, result: StepResult) {
        self.valid = result.valid;
        self.moved = result.moved;
        self.bumped = result.bumped;
        self.reached_goal = result.reached_goal;
        self.timed_out = result.timed_out;
        self.from = result.from.index() as u8;
        self.to = result.to.index() as u8;
        self.direction = result.direction as u8;
    }
}

#[wasm_bindgen]
impl Session {
    /// Build a session from the 11-line ASCII maze format.
    #[wasm_bindgen(constructor)]
    pub fn new(ascii: &str, start: u8, goal: u8) -> Result<Session, JsValue> {
        let maze =
            Maze::from_ascii(ascii).map_err(|error| JsValue::from_str(&error.to_string()))?;
        let start = cell_from(start)?;
        let goal = cell_from(goal)?;
        Ok(Session {
            machine: Theseus::new(maze, start, goal),
            random: RandomPolicy::new(0x5EED_1234),
            start,
            last: LastStep::default(),
        })
    }

    /// Build a session from one of the five historical layouts.
    pub fn from_preset(name: &str, start: u8, goal: u8) -> Result<Session, JsValue> {
        let text = PRESETS
            .iter()
            .find(|(preset, _)| *preset == name)
            .map(|(_, text)| *text)
            .ok_or_else(|| JsValue::from_str("unknown preset"))?;
        Session::new(text, start, goal)
    }

    /// Comma-separated preset names.
    pub fn preset_names() -> String {
        PRESETS
            .iter()
            .map(|(name, _)| *name)
            .collect::<Vec<_>>()
            .join(",")
    }

    /// Start a fresh exploration run from `start`. Memory is preserved.
    pub fn reset_explore(&mut self, start: u8) -> Result<(), JsValue> {
        let start = cell_from(start)?;
        self.start = start;
        self.machine.start_explore(start);
        Ok(())
    }

    /// Start a learned goal run from `start`. Memory is preserved.
    pub fn reset_goal(&mut self, start: u8) -> Result<(), JsValue> {
        let start = cell_from(start)?;
        self.start = start;
        self.machine.start_goal_run(start);
        Ok(())
    }

    /// Restart from the current start cell.
    pub fn restart(&mut self) {
        self.machine.start_explore(self.start);
    }

    /// Clear every relay to `direction` (0..4).
    pub fn reset_memory(&mut self, direction: u8) -> Result<(), JsValue> {
        self.machine.reset_memory(direction_from(direction)?);
        Ok(())
    }

    /// Set the mouse down on a cell, preserving relay memory.
    pub fn place_mouse(&mut self, cell: u8) -> Result<(), JsValue> {
        self.machine.place_mouse(cell_from(cell)?);
        Ok(())
    }

    /// Overwrite one cell's remembered exit direction.
    pub fn set_memory(&mut self, cell: u8, direction: u8) -> Result<(), JsValue> {
        self.machine
            .set_memory(cell_from(cell)?, direction_from(direction)?);
        Ok(())
    }

    /// Set the goal cell.
    pub fn set_goal(&mut self, goal: u8) -> Result<(), JsValue> {
        self.machine.set_goal(cell_from(goal)?);
        Ok(())
    }

    /// Toggle the wall on one side of a cell.
    pub fn toggle_wall(&mut self, cell: u8, direction: u8) -> Result<(), JsValue> {
        let cell = cell_from(cell)?;
        let direction = direction_from(direction)?;
        self.machine.toggle_wall(cell, direction);
        Ok(())
    }

    /// Use clockwise or counterclockwise rotation.
    pub fn set_turn_clockwise(&mut self, clockwise: bool) {
        self.machine.set_turn_direction(if clockwise {
            theseus_sm::TurnDirection::Clockwise
        } else {
            theseus_sm::TurnDirection::CounterClockwise
        });
    }

    /// Seed the random baseline.
    pub fn set_random_seed(&mut self, seed: u32) {
        self.random = RandomPolicy::new(seed as u64);
    }

    /// Advance the historical autopilot. Returns false when solved.
    pub fn step_autopilot(&mut self) -> bool {
        match self.machine.autopilot_step() {
            Some(result) => {
                self.last.record(result);
                true
            }
            None => false,
        }
    }

    /// Apply one explicit action. Returns false if the machine is solved.
    pub fn step_action(&mut self, direction: u8) -> Result<bool, JsValue> {
        let direction = direction_from(direction)?;
        let result = self.machine.apply(Action::Move(direction));
        self.last.record(result);
        Ok(result.valid)
    }

    /// Advance the random baseline.
    pub fn step_random(&mut self) -> bool {
        let action = self.random.next_action(&self.machine);
        let result = self.machine.apply(action);
        self.last.record(result);
        result.valid
    }

    /// Whether the last step was accepted.
    pub fn last_valid(&self) -> bool {
        self.last.valid
    }

    /// Whether the last step moved the mouse.
    pub fn last_moved(&self) -> bool {
        self.last.moved
    }

    /// Whether the last step hit a wall.
    pub fn last_bumped(&self) -> bool {
        self.last.bumped
    }

    /// Whether the last step reached the goal.
    pub fn last_reached_goal(&self) -> bool {
        self.last.reached_goal
    }

    /// Whether the last step was a goal-mode timeout.
    pub fn last_timed_out(&self) -> bool {
        self.last.timed_out
    }

    /// Cell the last step started from.
    pub fn last_from(&self) -> u8 {
        self.last.from
    }

    /// Cell the last step ended in.
    pub fn last_to(&self) -> u8 {
        self.last.to
    }

    /// Direction attempted on the last step.
    pub fn last_direction(&self) -> u8 {
        self.last.direction
    }

    /// Current cell index in 0..25.
    pub fn position(&self) -> u8 {
        self.machine.position().index() as u8
    }

    /// Heading as 0=N, 1=E, 2=S, 3=W.
    pub fn heading(&self) -> u8 {
        self.machine.heading() as u8
    }

    /// Goal cell index.
    pub fn goal(&self) -> u8 {
        self.machine.goal().index() as u8
    }

    /// 0 = explore, 1 = goal.
    pub fn mode(&self) -> u8 {
        match self.machine.mode() {
            Mode::Explore => 0,
            Mode::Goal => 1,
        }
    }

    /// 0 = running, 1 = solved.
    pub fn status(&self) -> u8 {
        match self.machine.status() {
            Status::Running => 0,
            Status::Solved => 1,
        }
    }

    /// Successful cell entries in this run.
    pub fn run_moves(&self) -> u32 {
        self.machine.run_moves()
    }

    /// Goal-mode entries since the run started.
    pub fn goal_moves(&self) -> u16 {
        self.machine.goal_moves()
    }

    /// Last-exit direction for one cell.
    pub fn memory_at(&self, cell: u8) -> Result<u8, JsValue> {
        Ok(self.machine.memory_at(cell_from(cell)?) as u8)
    }

    /// All 25 memory directions.
    pub fn memory(&self) -> Vec<u8> {
        self.machine.memory().iter().map(|dir| *dir as u8).collect()
    }

    /// Walls around one cell, bit 0=N, 1=E, 2=S, 3=W.
    pub fn cell_walls(&self, cell: u8) -> Result<u8, JsValue> {
        let cell = cell_from(cell)?;
        let mut walls = 0u8;
        for (bit, dir) in Direction::ALL.iter().enumerate() {
            if self.machine.maze().has_wall(cell, *dir) {
                walls |= 1 << bit;
            }
        }
        Ok(walls)
    }

    /// Canonical observation tensor.
    pub fn observation(&self) -> Vec<f32> {
        let mut out = vec![0.0; N_OBS];
        self.machine.write_observation(&mut out);
        out
    }

    /// All four actions are legal attempts while running.
    pub fn action_mask(&self) -> Vec<f32> {
        let mut out = vec![0.0; N_ACTIONS];
        self.machine.write_action_mask(&mut out);
        out
    }

    /// Only directions that are currently open.
    pub fn open_mask(&self) -> Vec<f32> {
        let mut out = vec![0.0; N_ACTIONS];
        self.machine.write_open_mask(&mut out);
        out
    }

    /// Packed state key, as 32 hex digits.
    pub fn state_key(&self) -> String {
        format!("{:032x}", self.machine.state_key())
    }
}

/// Map a Lab policy name to its preset. Unknown names are a JS error.
fn policy_from_name(name: &str) -> Result<PolicyKind, JsValue> {
    PolicyKind::ALL
        .iter()
        .copied()
        .find(|policy| policy.name() == name)
        .ok_or_else(|| {
            let known = PolicyKind::ALL
                .iter()
                .map(|policy| policy.name())
                .collect::<Vec<_>>()
                .join(",");
            JsValue::from_str(&format!(
                "unknown policy '{name}' (expected one of: {known})"
            ))
        })
}

/// Human-facing label for a Lab policy name. Unknown names are returned as-is.
fn policy_label(name: &str) -> &str {
    match name {
        "historical" => "Historical (clockwise)",
        "historical-ccw" => "Historical (counterclockwise)",
        "random-open" => "Random open exit",
        "wall-follower-left" => "Wall follower (left hand)",
        _ => name,
    }
}

/// One Lab run: a Theseus machine driven by a restricted-perception policy.
///
/// This is an ABI adapter over [`theseus_lab::LabSession`]. It keeps its own
/// copy of the parsed maze so the renderer can read walls; the policy itself
/// still only ever sees the Lab's restricted `View`.
#[wasm_bindgen]
pub struct LabSession {
    inner: Lab,
    maze: Maze,
}

#[wasm_bindgen]
impl LabSession {
    /// Build a Lab session from the 11-line ASCII maze format.
    ///
    /// `start` and `goal` are cell indices in `0..25`. `policy` is one of the
    /// names from [`lab_policy_names`]. `seed` is widened to the Lab's `u64`.
    #[wasm_bindgen(constructor)]
    pub fn new(
        ascii: &str,
        start: u8,
        goal: u8,
        policy: &str,
        seed: u32,
    ) -> Result<LabSession, JsValue> {
        let policy = policy_from_name(policy)?;
        let maze =
            Maze::from_ascii(ascii).map_err(|error| JsValue::from_str(&error.to_string()))?;
        let start = cell_from(start)?;
        let goal = cell_from(goal)?;
        Ok(LabSession {
            inner: Lab::with_seed(policy, maze, start, goal, seed as u64),
            maze,
        })
    }

    /// Build a Lab session from one of the five historical layouts.
    pub fn from_preset(
        preset: &str,
        start: u8,
        goal: u8,
        policy: &str,
        seed: u32,
    ) -> Result<LabSession, JsValue> {
        let text = PRESETS
            .iter()
            .find(|(name, _)| *name == preset)
            .map(|(_, text)| *text)
            .ok_or_else(|| JsValue::from_str("unknown preset"))?;
        LabSession::new(text, start, goal, policy, seed)
    }

    /// Advance one decision. Returns false once the goal has been reached.
    pub fn tick(&mut self) -> bool {
        self.inner.tick().is_some()
    }

    /// Run up to `max_steps` decisions. Returns the number of steps taken by
    /// this call (not the session total, which is available from `steps()`).
    pub fn run(&mut self, max_steps: u32) -> u32 {
        let before = self.inner.summary().steps;
        self.inner.run(max_steps);
        self.inner.summary().steps - before
    }

    /// Current cell index in 0..25.
    pub fn position(&self) -> u8 {
        self.inner.position().index() as u8
    }

    /// Heading as 0=N, 1=E, 2=S, 3=W.
    pub fn heading(&self) -> u8 {
        self.inner.heading() as u8
    }

    /// Goal cell index.
    pub fn goal(&self) -> u8 {
        self.inner.goal().index() as u8
    }

    /// Whether the goal has been reached.
    pub fn solved(&self) -> bool {
        self.inner.solved()
    }

    /// 0 = running, 1 = solved.
    pub fn status(&self) -> u8 {
        match self.inner.status() {
            Status::Running => 0,
            Status::Solved => 1,
        }
    }

    /// All 25 remembered last-exit directions.
    pub fn memory(&self) -> Vec<u8> {
        self.inner
            .view()
            .memory
            .iter()
            .map(|direction| *direction as u8)
            .collect()
    }

    /// Walls around one cell, bit 0=N, 1=E, 2=S, 3=W.
    pub fn cell_walls(&self, cell: u8) -> Result<u8, JsValue> {
        let cell = cell_from(cell)?;
        let mut walls = 0u8;
        for (bit, direction) in Direction::ALL.iter().enumerate() {
            if self.maze.has_wall(cell, *direction) {
                walls |= 1 << bit;
            }
        }
        Ok(walls)
    }

    /// Decisions made, including bumps and timeout events.
    pub fn steps(&self) -> u32 {
        self.inner.summary().steps
    }

    /// Successful cell entries.
    pub fn moves(&self) -> u32 {
        self.inner.summary().moves
    }

    /// Wall contacts.
    pub fn bumps(&self) -> u32 {
        self.inner.summary().bumps
    }

    /// Goal-mode timeout events.
    pub fn timeouts(&self) -> u32 {
        self.inner.summary().timeouts
    }

    /// Distinct cells occupied at any point, including the start.
    pub fn unique_cells_visited(&self) -> u32 {
        self.inner.summary().unique_cells_visited
    }

    /// Successful moves (replayable path length).
    pub fn path_len(&self) -> u32 {
        self.inner.summary().path_len
    }

    /// Preset name this session was built with.
    pub fn policy_name(&self) -> String {
        self.inner.policy().name().to_string()
    }

    /// Seed used by this session's randomness. Returned as `f64` to keep the
    /// JS ABI free of BigInt; seeds are widened from `u32` and therefore exact.
    pub fn seed(&self) -> f64 {
        self.inner.seed() as f64
    }

    /// Every attempted direction, in order.
    pub fn actions(&self) -> Vec<u8> {
        self.inner
            .actions()
            .iter()
            .map(|direction| *direction as u8)
            .collect()
    }
}

/// Comma-separated Lab policy names, in display order.
#[wasm_bindgen]
pub fn lab_policy_names() -> String {
    PolicyKind::ALL
        .iter()
        .map(|policy| policy.name())
        .collect::<Vec<_>>()
        .join(",")
}

/// Human-facing label for a Lab policy name. Unknown names are returned as-is.
#[wasm_bindgen]
pub fn lab_policy_label(name: &str) -> String {
    policy_label(name).to_string()
}

/// Preset names, for convenience before constructing a session.
#[wasm_bindgen]
pub fn preset_names() -> String {
    Session::preset_names()
}

// ---------------------------------------------------------------------------
// Pest Control arena
// ---------------------------------------------------------------------------

/// Parse a comma-separated policy list. An empty list means all four presets.
fn policies_from_csv(text: &str) -> Result<Vec<PolicyKind>, JsValue> {
    let mut policies = Vec::new();
    for entry in text.split(',') {
        let entry = entry.trim();
        if entry.is_empty() {
            continue;
        }
        policies.push(policy_from_name(entry)?);
    }
    if policies.is_empty() {
        policies.extend_from_slice(&PolicyKind::ALL);
    }
    Ok(policies)
}

fn mode_from_name(name: &str) -> Result<FaultMode, JsValue> {
    FaultMode::from_id(name).ok_or_else(|| {
        JsValue::from_str(&format!(
            "unknown fault mode '{name}' (expected clean, shared, or independent)"
        ))
    })
}

fn arena_board(arena: &LabArena, index: usize) -> Result<&theseus_lab::ArenaBoard, JsValue> {
    arena
        .board(index)
        .ok_or_else(|| JsValue::from_str("board index out of range"))
}

/// A lockstep race of policies on one maze under one fault schedule.
///
/// `faultsCsv` is `"sensor-glitch:10,faulty-thruster:10"`; an omitted intensity
/// or `:0` is off. `policiesCsv` is comma-separated names from
/// [`lab_policy_names`]; an empty list means all four presets.
#[wasm_bindgen]
pub struct Arena {
    inner: LabArena,
}

#[wasm_bindgen]
impl Arena {
    /// Build an arena from the 11-line ASCII maze format.
    #[wasm_bindgen(constructor)]
    pub fn new(
        ascii: &str,
        start: u8,
        goal: u8,
        seed: u32,
        mode: &str,
        policies_csv: &str,
        faults_csv: &str,
    ) -> Result<Arena, JsValue> {
        let maze =
            Maze::from_ascii(ascii).map_err(|error| JsValue::from_str(&error.to_string()))?;
        let start = cell_from(start)?;
        let goal = cell_from(goal)?;
        let mode = mode_from_name(mode)?;
        let policies = policies_from_csv(policies_csv)?;
        let faults: Vec<FaultSpec> =
            parse_faults_csv(faults_csv).map_err(|error| JsValue::from_str(&error))?;

        Ok(Arena {
            inner: LabArena::new(ArenaConfig {
                maze,
                start,
                goal,
                seed: seed as u64,
                mode,
                faults,
                policies,
                step_budget: theseus_lab::ARENA_STEP_BUDGET,
            }),
        })
    }

    /// Build an arena from one of the five historical layouts.
    pub fn from_preset(
        preset: &str,
        start: u8,
        goal: u8,
        seed: u32,
        mode: &str,
        policies_csv: &str,
        faults_csv: &str,
    ) -> Result<Arena, JsValue> {
        let text = PRESETS
            .iter()
            .find(|(name, _)| *name == preset)
            .map(|(_, text)| *text)
            .ok_or_else(|| JsValue::from_str("unknown preset"))?;
        Arena::new(text, start, goal, seed, mode, policies_csv, faults_csv)
    }

    /// Advance every still-running board exactly once. Returns whether any
    /// board is still running.
    pub fn tick(&mut self) -> bool {
        self.inner.tick_all()
    }

    /// Tick up to `max_ticks` times. Returns the number of ticks advanced.
    pub fn run(&mut self, max_ticks: u32) -> u32 {
        self.inner.run(max_ticks)
    }

    /// Number of boards.
    pub fn count(&self) -> usize {
        self.inner.count()
    }

    /// Policy name for one board.
    pub fn policy(&self, index: usize) -> Result<String, JsValue> {
        Ok(arena_board(&self.inner, index)?.policy().name().to_string())
    }

    /// Current cell index in 0..25.
    pub fn position(&self, index: usize) -> Result<u8, JsValue> {
        Ok(arena_board(&self.inner, index)?.position().index() as u8)
    }

    /// Heading as 0=N, 1=E, 2=S, 3=W.
    pub fn heading(&self, index: usize) -> Result<u8, JsValue> {
        Ok(arena_board(&self.inner, index)?.heading() as u8)
    }

    /// All 25 remembered last-exit directions.
    pub fn memory(&self, index: usize) -> Result<Vec<u8>, JsValue> {
        Ok(arena_board(&self.inner, index)?
            .memory()
            .iter()
            .map(|direction| *direction as u8)
            .collect())
    }

    /// Walls around one cell, bit 0=N, 1=E, 2=S, 3=W.
    pub fn cell_walls(&self, index: usize, cell: u8) -> Result<u8, JsValue> {
        let cell = cell_from(cell)?;
        Ok(arena_board(&self.inner, index)?.cell_walls(cell))
    }

    /// Decisions made, including consumed fault ticks.
    pub fn steps(&self, index: usize) -> Result<u32, JsValue> {
        Ok(arena_board(&self.inner, index)?.steps())
    }

    /// Successful cell entries, including fault-driven extra moves.
    pub fn moves(&self, index: usize) -> Result<u32, JsValue> {
        Ok(arena_board(&self.inner, index)?.moves())
    }

    /// Wall contacts, including spurious instability bumps.
    pub fn bumps(&self, index: usize) -> Result<u32, JsValue> {
        Ok(arena_board(&self.inner, index)?.bumps())
    }

    /// Score under the documented formula.
    pub fn points(&self, index: usize) -> Result<i32, JsValue> {
        Ok(arena_board(&self.inner, index)?.points())
    }

    /// 0 = running, 1 = solved, 2 = looped, 3 = exhausted.
    pub fn outcome(&self, index: usize) -> Result<u8, JsValue> {
        Ok(arena_board(&self.inner, index)?.outcome().code())
    }

    /// Last fault that fired on this board, or an empty string if none.
    pub fn last_fault(&self, index: usize) -> Result<String, JsValue> {
        Ok(arena_board(&self.inner, index)?
            .last_fault()
            .map(|kind| kind.id().to_string())
            .unwrap_or_default())
    }

    /// Count of solved boards.
    pub fn solved_count(&self) -> usize {
        self.inner.solved_count()
    }

    /// Count of looped boards.
    pub fn looped_count(&self) -> usize {
        self.inner.looped_count()
    }

    /// Count of exhausted boards.
    pub fn exhausted_count(&self) -> usize {
        self.inner.exhausted_count()
    }

    /// Sum of every board's points.
    pub fn total_points(&self) -> i32 {
        self.inner.total_points()
    }
}

/// Comma-separated fault ids, in canonical order.
#[wasm_bindgen]
pub fn fault_names() -> String {
    FaultKind::ALL
        .iter()
        .map(|kind| kind.id())
        .collect::<Vec<_>>()
        .join(",")
}

/// Comma-separated fault mode ids.
#[wasm_bindgen]
pub fn fault_mode_names() -> String {
    FaultMode::ALL
        .iter()
        .map(|mode| mode.id())
        .collect::<Vec<_>>()
        .join(",")
}

// ---------------------------------------------------------------------------
// Pest Control predictor
// ---------------------------------------------------------------------------

/// Predicted win probabilities for one condition, as a `Float32Array`.
///
/// `preset` is one of [`preset_names`], `mode` is one of [`fault_mode_names`],
/// `faults_csv` is the usual `"sensor-glitch:10,faulty-thruster:10"` loadout, and
/// `policies_csv` is comma-separated names from [`lab_policy_names`] (empty means
/// all four). The probabilities are returned in request order and sum to one.
///
/// On an unknown preset/mode, a malformed fault loadout, or an unknown policy
/// name this returns an **empty array**. It never substitutes a uniform guess,
/// so callers can tell "no model" from "the model says even odds".
///
/// The predictor does not take the run seed; see the `theseus-lab` predictor
/// module for the honesty rule.
#[wasm_bindgen]
pub fn predict_odds(preset: &str, mode: &str, faults_csv: &str, policies_csv: &str) -> Vec<f32> {
    let faults = match parse_faults_csv(faults_csv) {
        Ok(faults) => faults,
        Err(_) => return Vec::new(),
    };
    let policies = match policies_from_csv(policies_csv) {
        Ok(policies) => policies,
        Err(_) => return Vec::new(),
    };
    predict_win_probabilities(preset, mode, &faults, &policies).unwrap_or_default()
}

/// Predictor metadata as JSON: version, training sample count, held-out
/// accuracy, and the policy order used by [`predict_odds`].
#[wasm_bindgen]
pub fn predictor_info() -> String {
    lab_predictor_info().to_json()
}
