//! Browser-facing wrapper over `theseus-sm`.
//!
//! The wrapper is intentionally thin: it stores a [`Theseus`] machine, exposes
//! scalar getters for the renderer, and returns observations/masks as `Vec<f32>`.
//! The rules live in the `no_std` core.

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

/// Preset names, for convenience before constructing a session.
#[wasm_bindgen]
pub fn preset_names() -> String {
    Session::preset_names()
}
