/* tslint:disable */
/* eslint-disable */

/**
 * A lockstep race of policies on one maze under one fault schedule.
 *
 * `faultsCsv` is `"sensor-glitch:10,faulty-thruster:10"`; an omitted intensity
 * or `:0` is off. `policiesCsv` is comma-separated names from
 * [`lab_policy_names`]; an empty list means all four presets.
 */
export class Arena {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Wall contacts, including spurious instability bumps.
     */
    bumps(index: number): number;
    /**
     * Walls around one cell, bit 0=N, 1=E, 2=S, 3=W.
     */
    cell_walls(index: number, cell: number): number;
    /**
     * Number of boards.
     */
    count(): number;
    /**
     * Count of exhausted boards.
     */
    exhausted_count(): number;
    /**
     * Build an arena from one of the five historical layouts.
     */
    static from_preset(preset: string, start: number, goal: number, seed: number, mode: string, policies_csv: string, faults_csv: string): Arena;
    /**
     * Heading as 0=N, 1=E, 2=S, 3=W.
     */
    heading(index: number): number;
    /**
     * Last fault that fired on this board, or an empty string if none.
     */
    last_fault(index: number): string;
    /**
     * Count of looped boards.
     */
    looped_count(): number;
    /**
     * All 25 remembered last-exit directions.
     */
    memory(index: number): Uint8Array;
    /**
     * Successful cell entries, including fault-driven extra moves.
     */
    moves(index: number): number;
    /**
     * Build an arena from the 11-line ASCII maze format.
     */
    constructor(ascii: string, start: number, goal: number, seed: number, mode: string, policies_csv: string, faults_csv: string);
    /**
     * 0 = running, 1 = solved, 2 = looped, 3 = exhausted.
     */
    outcome(index: number): number;
    /**
     * Score under the documented formula.
     */
    points(index: number): number;
    /**
     * Policy name for one board.
     */
    policy(index: number): string;
    /**
     * Current cell index in 0..25.
     */
    position(index: number): number;
    /**
     * Tick up to `max_ticks` times. Returns the number of ticks advanced.
     */
    run(max_ticks: number): number;
    /**
     * Count of solved boards.
     */
    solved_count(): number;
    /**
     * Decisions made, including consumed fault ticks.
     */
    steps(index: number): number;
    /**
     * Advance every still-running board exactly once. Returns whether any
     * board is still running.
     */
    tick(): boolean;
    /**
     * Sum of every board's points.
     */
    total_points(): number;
}

/**
 * One Lab run: a Theseus machine driven by a restricted-perception policy.
 *
 * This is an ABI adapter over [`theseus_lab::LabSession`]. It keeps its own
 * copy of the parsed maze so the renderer can read walls; the policy itself
 * still only ever sees the Lab's restricted `View`.
 */
export class LabSession {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Every attempted direction, in order.
     */
    actions(): Uint8Array;
    /**
     * Wall contacts.
     */
    bumps(): number;
    /**
     * Walls around one cell, bit 0=N, 1=E, 2=S, 3=W.
     */
    cell_walls(cell: number): number;
    /**
     * Build a Lab session from one of the five historical layouts.
     */
    static from_preset(preset: string, start: number, goal: number, policy: string, seed: number): LabSession;
    /**
     * Goal cell index.
     */
    goal(): number;
    /**
     * Heading as 0=N, 1=E, 2=S, 3=W.
     */
    heading(): number;
    /**
     * All 25 remembered last-exit directions.
     */
    memory(): Uint8Array;
    /**
     * Successful cell entries.
     */
    moves(): number;
    /**
     * Build a Lab session from the 11-line ASCII maze format.
     *
     * `start` and `goal` are cell indices in `0..25`. `policy` is one of the
     * names from [`lab_policy_names`]. `seed` is widened to the Lab's `u64`.
     */
    constructor(ascii: string, start: number, goal: number, policy: string, seed: number);
    /**
     * Successful moves (replayable path length).
     */
    path_len(): number;
    /**
     * Preset name this session was built with.
     */
    policy_name(): string;
    /**
     * Current cell index in 0..25.
     */
    position(): number;
    /**
     * Run up to `max_steps` decisions. Returns the number of steps taken by
     * this call (not the session total, which is available from `steps()`).
     */
    run(max_steps: number): number;
    /**
     * Seed used by this session's randomness. Returned as `f64` to keep the
     * JS ABI free of BigInt; seeds are widened from `u32` and therefore exact.
     */
    seed(): number;
    /**
     * Whether the goal has been reached.
     */
    solved(): boolean;
    /**
     * 0 = running, 1 = solved.
     */
    status(): number;
    /**
     * Decisions made, including bumps and timeout events.
     */
    steps(): number;
    /**
     * Advance one decision. Returns false once the goal has been reached.
     */
    tick(): boolean;
    /**
     * Goal-mode timeout events.
     */
    timeouts(): number;
    /**
     * Distinct cells occupied at any point, including the start.
     */
    unique_cells_visited(): number;
}

/**
 * One browser session.
 */
export class Session {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * All four actions are legal attempts while running.
     */
    action_mask(): Float32Array;
    /**
     * Walls around one cell, bit 0=N, 1=E, 2=S, 3=W.
     */
    cell_walls(cell: number): number;
    /**
     * Build a session from one of the five historical layouts.
     */
    static from_preset(name: string, start: number, goal: number): Session;
    /**
     * Goal cell index.
     */
    goal(): number;
    /**
     * Goal-mode entries since the run started.
     */
    goal_moves(): number;
    /**
     * Heading as 0=N, 1=E, 2=S, 3=W.
     */
    heading(): number;
    /**
     * Whether the last step hit a wall.
     */
    last_bumped(): boolean;
    /**
     * Direction attempted on the last step.
     */
    last_direction(): number;
    /**
     * Cell the last step started from.
     */
    last_from(): number;
    /**
     * Whether the last step moved the mouse.
     */
    last_moved(): boolean;
    /**
     * Whether the last step reached the goal.
     */
    last_reached_goal(): boolean;
    /**
     * Whether the last step was a goal-mode timeout.
     */
    last_timed_out(): boolean;
    /**
     * Cell the last step ended in.
     */
    last_to(): number;
    /**
     * Whether the last step was accepted.
     */
    last_valid(): boolean;
    /**
     * All 25 memory directions.
     */
    memory(): Uint8Array;
    /**
     * Last-exit direction for one cell.
     */
    memory_at(cell: number): number;
    /**
     * 0 = explore, 1 = goal.
     */
    mode(): number;
    /**
     * Build a session from the 11-line ASCII maze format.
     */
    constructor(ascii: string, start: number, goal: number);
    /**
     * Canonical observation tensor.
     */
    observation(): Float32Array;
    /**
     * Only directions that are currently open.
     */
    open_mask(): Float32Array;
    /**
     * Set the mouse down on a cell, preserving relay memory.
     */
    place_mouse(cell: number): void;
    /**
     * Current cell index in 0..25.
     */
    position(): number;
    /**
     * Comma-separated preset names.
     */
    static preset_names(): string;
    /**
     * Start a fresh exploration run from `start`. Memory is preserved.
     */
    reset_explore(start: number): void;
    /**
     * Start a learned goal run from `start`. Memory is preserved.
     */
    reset_goal(start: number): void;
    /**
     * Clear every relay to `direction` (0..4).
     */
    reset_memory(direction: number): void;
    /**
     * Restart from the current start cell.
     */
    restart(): void;
    /**
     * Successful cell entries in this run.
     */
    run_moves(): number;
    /**
     * Set the goal cell.
     */
    set_goal(goal: number): void;
    /**
     * Overwrite one cell's remembered exit direction.
     */
    set_memory(cell: number, direction: number): void;
    /**
     * Seed the random baseline.
     */
    set_random_seed(seed: number): void;
    /**
     * Use clockwise or counterclockwise rotation.
     */
    set_turn_clockwise(clockwise: boolean): void;
    /**
     * Packed state key, as 32 hex digits.
     */
    state_key(): string;
    /**
     * 0 = running, 1 = solved.
     */
    status(): number;
    /**
     * Apply one explicit action. Returns false if the machine is solved.
     */
    step_action(direction: number): boolean;
    /**
     * Advance the historical autopilot. Returns false when solved.
     */
    step_autopilot(): boolean;
    /**
     * Advance the random baseline.
     */
    step_random(): boolean;
    /**
     * Toggle the wall on one side of a cell.
     */
    toggle_wall(cell: number, direction: number): void;
}

/**
 * Comma-separated fault mode ids.
 */
export function fault_mode_names(): string;

/**
 * Comma-separated fault ids, in canonical order.
 */
export function fault_names(): string;

/**
 * Human-facing label for a Lab policy name. Unknown names are returned as-is.
 */
export function lab_policy_label(name: string): string;

/**
 * Comma-separated Lab policy names, in display order.
 */
export function lab_policy_names(): string;

/**
 * Predicted win probabilities for one condition, as a `Float32Array`.
 *
 * `preset` is one of [`preset_names`], `mode` is one of [`fault_mode_names`],
 * `faults_csv` is the usual `"sensor-glitch:10,faulty-thruster:10"` loadout, and
 * `policies_csv` is comma-separated names from [`lab_policy_names`] (empty means
 * all four). The probabilities are returned in request order and sum to one.
 *
 * On an unknown preset/mode, a malformed fault loadout, or an unknown policy
 * name this returns an **empty array**. It never substitutes a uniform guess,
 * so callers can tell "no model" from "the model says even odds".
 *
 * The predictor does not take the run seed; see the `theseus-lab` predictor
 * module for the honesty rule.
 */
export function predict_odds(preset: string, mode: string, faults_csv: string, policies_csv: string): Float32Array;

/**
 * Predictor metadata as JSON: version, training sample count, held-out
 * accuracy, and the policy order used by [`predict_odds`].
 */
export function predictor_info(): string;

/**
 * Preset names, for convenience before constructing a session.
 */
export function preset_names(): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_arena_free: (a: number, b: number) => void;
    readonly __wbg_labsession_free: (a: number, b: number) => void;
    readonly __wbg_session_free: (a: number, b: number) => void;
    readonly arena_bumps: (a: number, b: number, c: number) => void;
    readonly arena_cell_walls: (a: number, b: number, c: number, d: number) => void;
    readonly arena_count: (a: number) => number;
    readonly arena_exhausted_count: (a: number) => number;
    readonly arena_from_preset: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
    readonly arena_heading: (a: number, b: number, c: number) => void;
    readonly arena_last_fault: (a: number, b: number, c: number) => void;
    readonly arena_looped_count: (a: number) => number;
    readonly arena_memory: (a: number, b: number, c: number) => void;
    readonly arena_moves: (a: number, b: number, c: number) => void;
    readonly arena_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
    readonly arena_outcome: (a: number, b: number, c: number) => void;
    readonly arena_points: (a: number, b: number, c: number) => void;
    readonly arena_policy: (a: number, b: number, c: number) => void;
    readonly arena_position: (a: number, b: number, c: number) => void;
    readonly arena_run: (a: number, b: number) => number;
    readonly arena_solved_count: (a: number) => number;
    readonly arena_steps: (a: number, b: number, c: number) => void;
    readonly arena_tick: (a: number) => number;
    readonly arena_total_points: (a: number) => number;
    readonly fault_mode_names: (a: number) => void;
    readonly fault_names: (a: number) => void;
    readonly lab_policy_label: (a: number, b: number, c: number) => void;
    readonly lab_policy_names: (a: number) => void;
    readonly labsession_actions: (a: number, b: number) => void;
    readonly labsession_bumps: (a: number) => number;
    readonly labsession_cell_walls: (a: number, b: number, c: number) => void;
    readonly labsession_from_preset: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly labsession_goal: (a: number) => number;
    readonly labsession_heading: (a: number) => number;
    readonly labsession_memory: (a: number, b: number) => void;
    readonly labsession_moves: (a: number) => number;
    readonly labsession_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly labsession_path_len: (a: number) => number;
    readonly labsession_policy_name: (a: number, b: number) => void;
    readonly labsession_position: (a: number) => number;
    readonly labsession_run: (a: number, b: number) => number;
    readonly labsession_seed: (a: number) => number;
    readonly labsession_solved: (a: number) => number;
    readonly labsession_status: (a: number) => number;
    readonly labsession_steps: (a: number) => number;
    readonly labsession_tick: (a: number) => number;
    readonly labsession_timeouts: (a: number) => number;
    readonly labsession_unique_cells_visited: (a: number) => number;
    readonly predict_odds: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly predictor_info: (a: number) => void;
    readonly preset_names: (a: number) => void;
    readonly session_action_mask: (a: number, b: number) => void;
    readonly session_cell_walls: (a: number, b: number, c: number) => void;
    readonly session_from_preset: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly session_goal: (a: number) => number;
    readonly session_goal_moves: (a: number) => number;
    readonly session_heading: (a: number) => number;
    readonly session_last_bumped: (a: number) => number;
    readonly session_last_direction: (a: number) => number;
    readonly session_last_from: (a: number) => number;
    readonly session_last_moved: (a: number) => number;
    readonly session_last_reached_goal: (a: number) => number;
    readonly session_last_timed_out: (a: number) => number;
    readonly session_last_to: (a: number) => number;
    readonly session_last_valid: (a: number) => number;
    readonly session_memory: (a: number, b: number) => void;
    readonly session_memory_at: (a: number, b: number, c: number) => void;
    readonly session_mode: (a: number) => number;
    readonly session_new: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly session_observation: (a: number, b: number) => void;
    readonly session_open_mask: (a: number, b: number) => void;
    readonly session_place_mouse: (a: number, b: number, c: number) => void;
    readonly session_position: (a: number) => number;
    readonly session_preset_names: (a: number) => void;
    readonly session_reset_explore: (a: number, b: number, c: number) => void;
    readonly session_reset_goal: (a: number, b: number, c: number) => void;
    readonly session_reset_memory: (a: number, b: number, c: number) => void;
    readonly session_restart: (a: number) => void;
    readonly session_run_moves: (a: number) => number;
    readonly session_set_goal: (a: number, b: number, c: number) => void;
    readonly session_set_memory: (a: number, b: number, c: number, d: number) => void;
    readonly session_set_random_seed: (a: number, b: number) => void;
    readonly session_set_turn_clockwise: (a: number, b: number) => void;
    readonly session_state_key: (a: number, b: number) => void;
    readonly session_status: (a: number) => number;
    readonly session_step_action: (a: number, b: number, c: number) => void;
    readonly session_step_autopilot: (a: number) => number;
    readonly session_step_random: (a: number) => number;
    readonly session_toggle_wall: (a: number, b: number, c: number, d: number) => void;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_export3: (a: number, b: number, c: number) => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
