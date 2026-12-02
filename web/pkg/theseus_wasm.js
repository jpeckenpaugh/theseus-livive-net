/* @ts-self-types="./theseus_wasm.d.ts" */

/**
 * A lockstep race of policies on one maze under one fault schedule.
 *
 * `faultsCsv` is `"sensor-glitch:10,faulty-thruster:10"`; an omitted intensity
 * or `:0` is off. `policiesCsv` is comma-separated names from
 * [`lab_policy_names`]; an empty list means all four presets.
 */
export class Arena {
    static __wrap(ptr) {
        const obj = Object.create(Arena.prototype);
        obj.__wbg_ptr = ptr;
        ArenaFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ArenaFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_arena_free(ptr, 0);
    }
    /**
     * Wall contacts, including spurious instability bumps.
     * @param {number} index
     * @returns {number}
     */
    bumps(index) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_bumps(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0 >>> 0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Walls around one cell, bit 0=N, 1=E, 2=S, 3=W.
     * @param {number} index
     * @param {number} cell
     * @returns {number}
     */
    cell_walls(index, cell) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_cell_walls(retptr, this.__wbg_ptr, index, cell);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Number of boards.
     * @returns {number}
     */
    count() {
        const ret = wasm.arena_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Count of exhausted boards.
     * @returns {number}
     */
    exhausted_count() {
        const ret = wasm.arena_exhausted_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Build an arena from one of the five historical layouts.
     * @param {string} preset
     * @param {number} start
     * @param {number} goal
     * @param {number} seed
     * @param {string} mode
     * @param {string} policies_csv
     * @param {string} faults_csv
     * @returns {Arena}
     */
    static from_preset(preset, start, goal, seed, mode, policies_csv, faults_csv) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(preset, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(mode, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            const ptr2 = passStringToWasm0(policies_csv, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len2 = WASM_VECTOR_LEN;
            const ptr3 = passStringToWasm0(faults_csv, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len3 = WASM_VECTOR_LEN;
            wasm.arena_from_preset(retptr, ptr0, len0, start, goal, seed, ptr1, len1, ptr2, len2, ptr3, len3);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return Arena.__wrap(r0);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Heading as 0=N, 1=E, 2=S, 3=W.
     * @param {number} index
     * @returns {number}
     */
    heading(index) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_heading(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Last fault that fired on this board, or an empty string if none.
     * @param {number} index
     * @returns {string}
     */
    last_fault(index) {
        let deferred2_0;
        let deferred2_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_last_fault(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            var ptr1 = r0;
            var len1 = r1;
            if (r3) {
                ptr1 = 0; len1 = 0;
                throw takeObject(r2);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * Count of looped boards.
     * @returns {number}
     */
    looped_count() {
        const ret = wasm.arena_looped_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * All 25 remembered last-exit directions.
     * @param {number} index
     * @returns {Uint8Array}
     */
    memory(index) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_memory(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            if (r3) {
                throw takeObject(r2);
            }
            var v1 = getArrayU8FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export3(r0, r1 * 1, 1);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Successful cell entries, including fault-driven extra moves.
     * @param {number} index
     * @returns {number}
     */
    moves(index) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_moves(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0 >>> 0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Build an arena from the 11-line ASCII maze format.
     * @param {string} ascii
     * @param {number} start
     * @param {number} goal
     * @param {number} seed
     * @param {string} mode
     * @param {string} policies_csv
     * @param {string} faults_csv
     */
    constructor(ascii, start, goal, seed, mode, policies_csv, faults_csv) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(ascii, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(mode, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            const ptr2 = passStringToWasm0(policies_csv, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len2 = WASM_VECTOR_LEN;
            const ptr3 = passStringToWasm0(faults_csv, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len3 = WASM_VECTOR_LEN;
            wasm.arena_new(retptr, ptr0, len0, start, goal, seed, ptr1, len1, ptr2, len2, ptr3, len3);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            this.__wbg_ptr = r0;
            ArenaFinalization.register(this, this.__wbg_ptr, this);
            return this;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * 0 = running, 1 = solved, 2 = looped, 3 = exhausted.
     * @param {number} index
     * @returns {number}
     */
    outcome(index) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_outcome(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Score under the documented formula.
     * @param {number} index
     * @returns {number}
     */
    points(index) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_points(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Policy name for one board.
     * @param {number} index
     * @returns {string}
     */
    policy(index) {
        let deferred2_0;
        let deferred2_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_policy(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
            var ptr1 = r0;
            var len1 = r1;
            if (r3) {
                ptr1 = 0; len1 = 0;
                throw takeObject(r2);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * Current cell index in 0..25.
     * @param {number} index
     * @returns {number}
     */
    position(index) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_position(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Tick up to `max_ticks` times. Returns the number of ticks advanced.
     * @param {number} max_ticks
     * @returns {number}
     */
    run(max_ticks) {
        const ret = wasm.arena_run(this.__wbg_ptr, max_ticks);
        return ret >>> 0;
    }
    /**
     * Count of solved boards.
     * @returns {number}
     */
    solved_count() {
        const ret = wasm.arena_solved_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Decisions made, including consumed fault ticks.
     * @param {number} index
     * @returns {number}
     */
    steps(index) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.arena_steps(retptr, this.__wbg_ptr, index);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0 >>> 0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Advance every still-running board exactly once. Returns whether any
     * board is still running.
     * @returns {boolean}
     */
    tick() {
        const ret = wasm.arena_tick(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Sum of every board's points.
     * @returns {number}
     */
    total_points() {
        const ret = wasm.arena_total_points(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) Arena.prototype[Symbol.dispose] = Arena.prototype.free;

/**
 * One Lab run: a Theseus machine driven by a restricted-perception policy.
 *
 * This is an ABI adapter over [`theseus_lab::LabSession`]. It keeps its own
 * copy of the parsed maze so the renderer can read walls; the policy itself
 * still only ever sees the Lab's restricted `View`.
 */
export class LabSession {
    static __wrap(ptr) {
        const obj = Object.create(LabSession.prototype);
        obj.__wbg_ptr = ptr;
        LabSessionFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LabSessionFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_labsession_free(ptr, 0);
    }
    /**
     * Every attempted direction, in order.
     * @returns {Uint8Array}
     */
    actions() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.labsession_actions(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayU8FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export3(r0, r1 * 1, 1);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Wall contacts.
     * @returns {number}
     */
    bumps() {
        const ret = wasm.labsession_bumps(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Walls around one cell, bit 0=N, 1=E, 2=S, 3=W.
     * @param {number} cell
     * @returns {number}
     */
    cell_walls(cell) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.labsession_cell_walls(retptr, this.__wbg_ptr, cell);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Build a Lab session from one of the five historical layouts.
     * @param {string} preset
     * @param {number} start
     * @param {number} goal
     * @param {string} policy
     * @param {number} seed
     * @returns {LabSession}
     */
    static from_preset(preset, start, goal, policy, seed) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(preset, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(policy, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            wasm.labsession_from_preset(retptr, ptr0, len0, start, goal, ptr1, len1, seed);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return LabSession.__wrap(r0);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Goal cell index.
     * @returns {number}
     */
    goal() {
        const ret = wasm.labsession_goal(this.__wbg_ptr);
        return ret;
    }
    /**
     * Heading as 0=N, 1=E, 2=S, 3=W.
     * @returns {number}
     */
    heading() {
        const ret = wasm.labsession_heading(this.__wbg_ptr);
        return ret;
    }
    /**
     * All 25 remembered last-exit directions.
     * @returns {Uint8Array}
     */
    memory() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.labsession_memory(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayU8FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export3(r0, r1 * 1, 1);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Successful cell entries.
     * @returns {number}
     */
    moves() {
        const ret = wasm.labsession_moves(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Build a Lab session from the 11-line ASCII maze format.
     *
     * `start` and `goal` are cell indices in `0..25`. `policy` is one of the
     * names from [`lab_policy_names`]. `seed` is widened to the Lab's `u64`.
     * @param {string} ascii
     * @param {number} start
     * @param {number} goal
     * @param {string} policy
     * @param {number} seed
     */
    constructor(ascii, start, goal, policy, seed) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(ascii, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(policy, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len1 = WASM_VECTOR_LEN;
            wasm.labsession_new(retptr, ptr0, len0, start, goal, ptr1, len1, seed);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            this.__wbg_ptr = r0;
            LabSessionFinalization.register(this, this.__wbg_ptr, this);
            return this;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Successful moves (replayable path length).
     * @returns {number}
     */
    path_len() {
        const ret = wasm.labsession_path_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Preset name this session was built with.
     * @returns {string}
     */
    policy_name() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.labsession_policy_name(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Current cell index in 0..25.
     * @returns {number}
     */
    position() {
        const ret = wasm.labsession_position(this.__wbg_ptr);
        return ret;
    }
    /**
     * Run up to `max_steps` decisions. Returns the number of steps taken by
     * this call (not the session total, which is available from `steps()`).
     * @param {number} max_steps
     * @returns {number}
     */
    run(max_steps) {
        const ret = wasm.labsession_run(this.__wbg_ptr, max_steps);
        return ret >>> 0;
    }
    /**
     * Seed used by this session's randomness. Returned as `f64` to keep the
     * JS ABI free of BigInt; seeds are widened from `u32` and therefore exact.
     * @returns {number}
     */
    seed() {
        const ret = wasm.labsession_seed(this.__wbg_ptr);
        return ret;
    }
    /**
     * Whether the goal has been reached.
     * @returns {boolean}
     */
    solved() {
        const ret = wasm.labsession_solved(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * 0 = running, 1 = solved.
     * @returns {number}
     */
    status() {
        const ret = wasm.labsession_status(this.__wbg_ptr);
        return ret;
    }
    /**
     * Decisions made, including bumps and timeout events.
     * @returns {number}
     */
    steps() {
        const ret = wasm.labsession_steps(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Advance one decision. Returns false once the goal has been reached.
     * @returns {boolean}
     */
    tick() {
        const ret = wasm.labsession_tick(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Goal-mode timeout events.
     * @returns {number}
     */
    timeouts() {
        const ret = wasm.labsession_timeouts(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Distinct cells occupied at any point, including the start.
     * @returns {number}
     */
    unique_cells_visited() {
        const ret = wasm.labsession_unique_cells_visited(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) LabSession.prototype[Symbol.dispose] = LabSession.prototype.free;

/**
 * One browser session.
 */
export class Session {
    static __wrap(ptr) {
        const obj = Object.create(Session.prototype);
        obj.__wbg_ptr = ptr;
        SessionFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SessionFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_session_free(ptr, 0);
    }
    /**
     * All four actions are legal attempts while running.
     * @returns {Float32Array}
     */
    action_mask() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_action_mask(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export3(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Walls around one cell, bit 0=N, 1=E, 2=S, 3=W.
     * @param {number} cell
     * @returns {number}
     */
    cell_walls(cell) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_cell_walls(retptr, this.__wbg_ptr, cell);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Build a session from one of the five historical layouts.
     * @param {string} name
     * @param {number} start
     * @param {number} goal
     * @returns {Session}
     */
    static from_preset(name, start, goal) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len0 = WASM_VECTOR_LEN;
            wasm.session_from_preset(retptr, ptr0, len0, start, goal);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return Session.__wrap(r0);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Goal cell index.
     * @returns {number}
     */
    goal() {
        const ret = wasm.session_goal(this.__wbg_ptr);
        return ret;
    }
    /**
     * Goal-mode entries since the run started.
     * @returns {number}
     */
    goal_moves() {
        const ret = wasm.session_goal_moves(this.__wbg_ptr);
        return ret;
    }
    /**
     * Heading as 0=N, 1=E, 2=S, 3=W.
     * @returns {number}
     */
    heading() {
        const ret = wasm.session_heading(this.__wbg_ptr);
        return ret;
    }
    /**
     * Whether the last step hit a wall.
     * @returns {boolean}
     */
    last_bumped() {
        const ret = wasm.session_last_bumped(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Direction attempted on the last step.
     * @returns {number}
     */
    last_direction() {
        const ret = wasm.session_last_direction(this.__wbg_ptr);
        return ret;
    }
    /**
     * Cell the last step started from.
     * @returns {number}
     */
    last_from() {
        const ret = wasm.session_last_from(this.__wbg_ptr);
        return ret;
    }
    /**
     * Whether the last step moved the mouse.
     * @returns {boolean}
     */
    last_moved() {
        const ret = wasm.session_last_moved(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Whether the last step reached the goal.
     * @returns {boolean}
     */
    last_reached_goal() {
        const ret = wasm.session_last_reached_goal(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Whether the last step was a goal-mode timeout.
     * @returns {boolean}
     */
    last_timed_out() {
        const ret = wasm.session_last_timed_out(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Cell the last step ended in.
     * @returns {number}
     */
    last_to() {
        const ret = wasm.session_last_to(this.__wbg_ptr);
        return ret;
    }
    /**
     * Whether the last step was accepted.
     * @returns {boolean}
     */
    last_valid() {
        const ret = wasm.session_last_valid(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * All 25 memory directions.
     * @returns {Uint8Array}
     */
    memory() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_memory(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayU8FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export3(r0, r1 * 1, 1);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Last-exit direction for one cell.
     * @param {number} cell
     * @returns {number}
     */
    memory_at(cell) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_memory_at(retptr, this.__wbg_ptr, cell);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * 0 = explore, 1 = goal.
     * @returns {number}
     */
    mode() {
        const ret = wasm.session_mode(this.__wbg_ptr);
        return ret;
    }
    /**
     * Build a session from the 11-line ASCII maze format.
     * @param {string} ascii
     * @param {number} start
     * @param {number} goal
     */
    constructor(ascii, start, goal) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(ascii, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len0 = WASM_VECTOR_LEN;
            wasm.session_new(retptr, ptr0, len0, start, goal);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            this.__wbg_ptr = r0;
            SessionFinalization.register(this, this.__wbg_ptr, this);
            return this;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Canonical observation tensor.
     * @returns {Float32Array}
     */
    observation() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_observation(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export3(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Only directions that are currently open.
     * @returns {Float32Array}
     */
    open_mask() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_open_mask(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export3(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Set the mouse down on a cell, preserving relay memory.
     * @param {number} cell
     */
    place_mouse(cell) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_place_mouse(retptr, this.__wbg_ptr, cell);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Current cell index in 0..25.
     * @returns {number}
     */
    position() {
        const ret = wasm.session_position(this.__wbg_ptr);
        return ret;
    }
    /**
     * Comma-separated preset names.
     * @returns {string}
     */
    static preset_names() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_preset_names(retptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Start a fresh exploration run from `start`. Memory is preserved.
     * @param {number} start
     */
    reset_explore(start) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_reset_explore(retptr, this.__wbg_ptr, start);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Start a learned goal run from `start`. Memory is preserved.
     * @param {number} start
     */
    reset_goal(start) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_reset_goal(retptr, this.__wbg_ptr, start);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Clear every relay to `direction` (0..4).
     * @param {number} direction
     */
    reset_memory(direction) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_reset_memory(retptr, this.__wbg_ptr, direction);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Restart from the current start cell.
     */
    restart() {
        wasm.session_restart(this.__wbg_ptr);
    }
    /**
     * Successful cell entries in this run.
     * @returns {number}
     */
    run_moves() {
        const ret = wasm.session_run_moves(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Set the goal cell.
     * @param {number} goal
     */
    set_goal(goal) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_set_goal(retptr, this.__wbg_ptr, goal);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Overwrite one cell's remembered exit direction.
     * @param {number} cell
     * @param {number} direction
     */
    set_memory(cell, direction) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_set_memory(retptr, this.__wbg_ptr, cell, direction);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Seed the random baseline.
     * @param {number} seed
     */
    set_random_seed(seed) {
        wasm.session_set_random_seed(this.__wbg_ptr, seed);
    }
    /**
     * Use clockwise or counterclockwise rotation.
     * @param {boolean} clockwise
     */
    set_turn_clockwise(clockwise) {
        wasm.session_set_turn_clockwise(this.__wbg_ptr, clockwise);
    }
    /**
     * Packed state key, as 32 hex digits.
     * @returns {string}
     */
    state_key() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_state_key(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * 0 = running, 1 = solved.
     * @returns {number}
     */
    status() {
        const ret = wasm.session_status(this.__wbg_ptr);
        return ret;
    }
    /**
     * Apply one explicit action. Returns false if the machine is solved.
     * @param {number} direction
     * @returns {boolean}
     */
    step_action(direction) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_step_action(retptr, this.__wbg_ptr, direction);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return r0 !== 0;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Advance the historical autopilot. Returns false when solved.
     * @returns {boolean}
     */
    step_autopilot() {
        const ret = wasm.session_step_autopilot(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Advance the random baseline.
     * @returns {boolean}
     */
    step_random() {
        const ret = wasm.session_step_random(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Toggle the wall on one side of a cell.
     * @param {number} cell
     * @param {number} direction
     */
    toggle_wall(cell, direction) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.session_toggle_wall(retptr, this.__wbg_ptr, cell, direction);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            if (r1) {
                throw takeObject(r0);
            }
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
}
if (Symbol.dispose) Session.prototype[Symbol.dispose] = Session.prototype.free;

/**
 * Comma-separated fault mode ids.
 * @returns {string}
 */
export function fault_mode_names() {
    let deferred1_0;
    let deferred1_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.fault_mode_names(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred1_0 = r0;
        deferred1_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Comma-separated fault ids, in canonical order.
 * @returns {string}
 */
export function fault_names() {
    let deferred1_0;
    let deferred1_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.fault_names(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred1_0 = r0;
        deferred1_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Human-facing label for a Lab policy name. Unknown names are returned as-is.
 * @param {string} name
 * @returns {string}
 */
export function lab_policy_label(name) {
    let deferred2_0;
    let deferred2_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.lab_policy_label(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred2_0 = r0;
        deferred2_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export3(deferred2_0, deferred2_1, 1);
    }
}

/**
 * Comma-separated Lab policy names, in display order.
 * @returns {string}
 */
export function lab_policy_names() {
    let deferred1_0;
    let deferred1_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.lab_policy_names(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred1_0 = r0;
        deferred1_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
    }
}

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
 * @param {string} preset
 * @param {string} mode
 * @param {string} faults_csv
 * @param {string} policies_csv
 * @returns {Float32Array}
 */
export function predict_odds(preset, mode, faults_csv, policies_csv) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        const ptr0 = passStringToWasm0(preset, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(mode, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(faults_csv, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passStringToWasm0(policies_csv, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len3 = WASM_VECTOR_LEN;
        wasm.predict_odds(retptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v5 = getArrayF32FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export3(r0, r1 * 4, 4);
        return v5;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * Predictor metadata as JSON: version, training sample count, held-out
 * accuracy, and the policy order used by [`predict_odds`].
 * @returns {string}
 */
export function predictor_info() {
    let deferred1_0;
    let deferred1_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.predictor_info(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred1_0 = r0;
        deferred1_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Preset names, for convenience before constructing a session.
 * @returns {string}
 */
export function preset_names() {
    let deferred1_0;
    let deferred1_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
        wasm.preset_names(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred1_0 = r0;
        deferred1_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
    }
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_generic_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return addHeapObject(ret);
        },
        __wbindgen_object_drop_ref: function(arg0) {
            takeObject(arg0);
        },
    };
    return {
        __proto__: null,
        "./theseus_wasm_bg.js": import0,
    };
}

const ArenaFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_arena_free(ptr, 1));
const LabSessionFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_labsession_free(ptr, 1));
const SessionFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_session_free(ptr, 1));

function addHeapObject(obj) {
    if (heap_next === heap.length) heap.push(heap.length + 1);
    const idx = heap_next;
    heap_next = heap[idx];

    heap[idx] = obj;
    return idx;
}

function dropObject(idx) {
    if (idx < 1028) return;
    heap[idx] = heap_next;
    heap_next = idx;
}

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function getObject(idx) { return heap[idx]; }

let heap = new Array(1024).fill(undefined);
heap.push(undefined, null, true, false);

let heap_next = heap.length;

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeObject(idx) {
    const ret = getObject(idx);
    dropObject(idx);
    return ret;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedFloat32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('theseus_wasm_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
