# The Lab: interactive behavioral policy (proposal)

Status: **slice 1 implemented; browser destination implemented in slice 2;
fault/arena scaffold implemented in slice 3; predictor/forecast/wager scaffold
implemented in slice 4.** The Rust crate `crates/theseus-lab` exists with a
restricted `View`, the `Brain` trait, `LabSession`, deterministic
summaries/action logs, and four presets (`Historical`,
`HistoricalCounterClockwise`, `RandomOpen`, `WallFollowerLeft`). It has tests
and a `cargo run --example lab` table. Slice 2 adds the browser `#lab`
destination ("The Workshop"), the `LabSession` WASM ABI, per-board
Auto/Pause/Step/Restart controls, and the blueprint renderer. Slice 3 adds the
fault primitives, lockstep `Arena`, outcomes, scoring, and the `#lab/pest`
Pest Control screen. Slice 4 adds the committed linear predictor
(`predict_odds` / `predictor_info`), the Forecast panel, a hidden run seed, and
the fixed fake-points purse. Custom knobs, separate Lab record storage,
multi-mouse, variable-size mazes, temperament, and probability calibration are
still not built.

This document captures the design direction for a second, clearly separated mode
that extends Theseus from a preserved artifact into an interactive policy
workbench. It does not change the historical machine.

## Framing: SMB1 vs SMB2

The historical demo is the "SMB1": canonical, preserved, and the default. The Lab
is a distinct "SMB2": its own product identity, its own entry point, its own
visual language — **not** a settings toggle bolted onto the canonical run.

The invariant: **Shannon's mouse is never made configurable.** The artifact stays a
sealed exhibit. Everything interactive lives behind a separate door.

## Locked decisions

- **Historical wraps, never mirrors.** The Lab's Historical presets call
  `Theseus::autopilot_step` through `theseus-lab`; they do not reimplement it.
- **Separate destination.** The Lab uses a `#lab` route and its own sixth title
  item, "The Workshop." It is never merged into the historical run.
- **Per-board canvases.** Each board is drawn independently; the Lab does not
  reuse the historical run screen's single canvas.
- **Three knobs in the first custom slice.** Start with turn direction, bump
  response, and tie-break; add more only deliberately.
- **Separate records.** Lab results use their own storage namespace and are
  never mixed with historical best-run records.
- **Deferred.** Multi-mouse and variable-size mazes wait for later slices.
  Slice 1 is single-mouse on the frozen 5×5 machine.

## Goals

- Pause and unpause a running mouse (per board, in a multi-board view).
- Single-step a mouse to inspect decisions.
- Offer ~10 selectable policies, including the current defaults, with an honest
  information-budget classification.
- Let visitors compose a custom policy from control factors (knobs).
- Run multiple boards side by side, racing different policies on a shared clock.
- Optionally run 2+ mice in the same maze.
- Eventually offer variable-size mazes and door-linked boards.
- Keep the historical experiment undiluted and still the front door.

## What the current code gives us

Helpful seams:

- `apply(Action)` separates decision from execution; a policy never reimplements
  physics.
- `Policy { next_action(&mut self, &Theseus) -> Action }` is a pluggable brain and
  may hold state.
- Everything is deterministic (SplitMix64); `state_key()` plus an action log make
  replay and URL sharing straightforward.
- Run timing is controller-owned (`app.js` already owns pause/RAF), so pause is not
  an engine concern.

Friction points:

- **Mode ownership is split.** `autopilot_step` owns Explore/Goal transitions;
  `Policy` does not. Lab brains must own their phase logic.
- **`Theseus` owns its `Maze` by value; memory is one array.** Multi-mouse in one
  maze needs an authoritative shared maze plus per-mouse memory (relays are on the
  mouse, so per-mouse memory is physically correct).
- **The grid is hard-wired.** `GRID = 5`, 30-bit wall masks, and a fixed 168-float
  observation with 25-cell one-hots. Variable size breaks that ABI.

Decision: **do not generalize `Theseus`.** Freeze `lib.rs` as the artifact and
build the Lab as a sibling crate (`theseus-lab`) that reuses `Direction` and the
movement semantics. This is the SMB1/SMB2 seam expressed in the workspace.

### Slice 1: what exists now

`crates/theseus-lab` implements the first seam:

- `View` exposes only current cell, heading, goal, current-cell openings, own
  relay memory, turn, and phase. It has no maze, total-wall, or future-cell
  accessor. This is stricter than the core's `Policy`, which receives `&Theseus`.
- `Brain::next` chooses a direction; `Brain::observe` receives the post-move
  view and an `Outcome`.
- `LabSession` owns the machine and either the Historical wrapper or a brain.
  `tick()` advances one decision; `run(max_steps)` returns a `LabSummary`.
- `PolicyKind` currently has four presets: Historical,
  HistoricalCounterClockwise, RandomOpen, WallFollowerLeft.
- `LabSummary` records steps, moves, bumps, timeouts, solved, unique cells,
  path length, seed, and the action log. There is no clock, threading, or
  hash-map iteration in a decision path.
- `theseus-lab` is in workspace `default-members`, so bare `cargo test` covers
  it. `cargo run --example lab` prints a video1 preset table.

Not built yet: custom knobs, separate Lab record storage, multi-mouse, and
variable-size grids. The browser destination now exists: the `#lab` route and
sixth title item mount `web/lab.js` over the `LabSession` WASM ABI as a second
cabinet (runbar + HUD, viewport board, console strip, inspector) with a policy
cartridge bank, maze dial, and instrument meters. Lab runs use no storage at all
in this slice, so historical records stay untouched.

### Slice 3: fault/arena scaffold

`theseus-lab` now has fault primitives (deterministic schedules, shared and
independent modes, nine fault kinds) and a lockstep `Arena` with loop detection,
outcomes (`solved / looped / exhausted`), and per-board points. The WASM `Arena`
ABI exposes the race and the aggregate counters. The browser `#lab/pest` screen
("Pest Control") presents four policy mini-boards, a fault loadout with
OFF/5%/10%/20% intensity chips, Clean/Shared/Independent mode, Start/Pause, Step,
Reset, Speed, and a maze dial. Everything that affects the run comes from Rust.

### Slice 4: predictor, forecast, and fake-points wager

The predictor and forecast/wager scaffold is implemented. `theseus-lab` ships an
offline corpus and a committed multinomial logistic regression (`pest-1`, 18
features, four 18-coefficient vectors, 89.9% held-out top-1). The WASM ABI
exposes `predict_odds` and `predictor_info`; the prediction never receives the
run seed. The `#lab/pest` Forecast panel renders per-policy estimates, lets the
visitor pick one winner, generates a fresh `u32` seed only at Start, hides it
until the finish, and pays a fixed `+100` (winner or tied winner) or `+20`
(pick solved but did not win) into the separate
`theseus.lab.purse.v1` purse. Reset or a condition change during a paid run
voids the wager; replaying the revealed seed is unwagered.

Still deferred: temperament knobs, richer pick types (order, outcome, margin),
probability calibration, and a browser-side calibration display. Pest Control
now deliberately owns only the fake-points purse — never historical records.

## Policy model: base strategy × control knobs

Define a policy as **(base strategy, knob vector)** rather than 10 unrelated
implementations. Ship ten presets plus a **Custom** mode. Knobs are integer/enum
values with seeded randomness, so everything stays deterministic and replayable.

### Information budget (keeps comparisons honest)

| Tier | Knows | Meaning |
|---|---|---|
| Sensor-limited | current-cell walls + own relay memory | Historical-legal; learns only from bumps |
| Map-augmented | walls it has discovered | Still must explore, but remembers |
| Omniscient | the full maze | A bound, not a fair opponent; label as cheating |

### Ten presets (defaults in bold)

| # | Policy | Tier | Notes |
|---|---|---|---|
| 1 | **Relay, clockwise** | sensor | the 1950 artifact |
| 2 | **Relay, counterclockwise** | sensor | already supported via `with_turn` |
| 3 | **Random open exit** | sensor | existing `RandomPolicy` baseline |
| 4 | Wall-follower (left hand) | sensor | classic deterministic |
| 5 | Wall-follower (right hand) | sensor | mirror; good contrast |
| 6 | Trémaux (mark visited edges) | sensor | anti-retread |
| 7 | Greedy Manhattan | sensor | hill-climb toward goal |
| 8 | Cartographer (BFS on discovered walls) | map | the "smart explorer" |
| 9 | Oracle (A\* on true walls) | omniscient | upper bound / demo |
| 10 | LRU relay (prefer least-recently-used exit) | sensor | memory with decay; foil to #1 |

Because #1, #8, and #10 all execute through the same `apply`, the physical bump
cost is identical — only the decision differs. That is what makes a side-by-side
comparison meaningful and lets the historical mouse run as a ghost beside a modern
policy.

### Custom control factors

- Turn direction (CW/CCW); memory init direction.
- Explore↔exploit blend (ε over recall).
- Bump response: rotate / reverse / randomize.
- Goal-chase timeout length.
- Forgetting: memory decays after N re-visits.
- Tie-break: nearest / farthest / LRU / seeded-random.

## Extended scopes

### Multiple tables (do first)

Pure orchestration, no engine change:

```
Arena { boards: Vec<Board> }        Board = { maze, machine, brain }
```

A lockstep scheduler advances every board one action per tick. Same preset+seed
across boards is a fair race; different presets is a tour. Fully deterministic.
This directly answers "which policy is better?" without touching the artifact.

### Two mice in one maze

Semantic work, not just code:

- Per-mouse memory (each mouse carries its own relays).
- One authoritative `Maze`; wall edits restamped everywhere.
- Collision rule: block / mutual bump / pass-through — choose and label it.
- Goal contention: first-to-goal wins vs cooperative (both must arrive).
- Fixed turn order (A then B) or simultaneous with deterministic conflict
  resolution.

Prompts a `World { maze, mice }` type in `theseus-lab`.

### Variable-size mazes

A `GridMaze { w, h, h_edges, v_edges }` (or bitboards) in the lab crate. The
historical `Maze` and the 168-float RL observation ABI stay frozen; the Lab defines
its own observation.

### Door-linked boards

Model boards as a graph: an edge on a cell can be a **portal** to
`(board_id, cell)`. Start with one-way vs two-way and open vs conditional; render
doors as gates. Most ambitious piece — ship after arena and multi-mouse are solid.

## Pause, step, and replay

- Pause/unpause is controller-owned; add **per-board clocks** so one racer can be
  inspected while others continue.
- Add a **single-tick** control for decision inspection.
- Shareable experiments: encode (preset/seed, board config, policy+knobs, RNG seed)
  in the URL and replay from the action log, matching the existing deep-link
  pattern.

## Guardrails against dilution

- **Separate destination**, not a settings pane: a distinct `#lab` route and nav
  entry ("The Workshop" / "Theseus II"), never merged into the historical run.
- **Historical mode stays default**; the title attract loop is untouched.
- **Visual language split**: brass cabinet for the artifact, blueprint/graph-paper
  for the Lab.
- **Copy discipline**: every lab result labeled "modern extension — not the 1950
  machine"; omniscient policies explicitly marked as bounds.
- **Code discipline**: `lib.rs` frozen; Lab in a new crate with its own
  golden/proptest fixtures; keep the 168-float ABI for the RL surface.
- **No lab knobs on the historical run screen.** Nothing there changes Shannon's
  mouse.

## Suggested phasing

0. ~~Crate + decisions.~~ **Done in slice 1:** `theseus-lab` with restricted
   `View`, `Brain`, `LabSession`, summaries, four presets, tests, and example.
1. ~~Lab shell + per-board pause/step + the 10 presets on the existing 5×5.~~
   **Partial in slice 2:** the `#lab` browser shell, `LabSession` WASM ABI, and
   Auto/Pause/Step/Restart exist with the four current presets. The remaining
   six presets, custom knobs, URL sharing, and replay are still open.
2. Custom knob panel (composable policy) + URL sharing + replay.
3. ~~Arena: N boards, lockstep race, fault schedules, outcomes, and counters.~~
   **Done in slice 3:** `theseus-lab` faults + `Arena`, the `Arena` WASM ABI,
   and the compressed `#lab/pest` Pest Control screen (not a full tournament
   surface). **Slice 4** adds the predictor ABI and forecast/wager strip;
   temperament and calibration remain deferred.
4. Multi-mouse world with explicit collision/goal rules.
5. Variable-size grids, then portal-linked boards.

Each step stays deterministic and testable, and the original experiment is only
ever compared against — never edited.

## Related directions

- [`faults-and-oracle.md`](faults-and-oracle.md) — the stress-lab extension:
  mechanical/magnetic/EM/instability faults, policy temperament, and the
  predictor/odds layer that turn the arena into a competitive experiment.

## Open questions

- Nav placement for the Lab beyond the locked sixth title item ("The Workshop").
- Which collision and goal-contention rules to make canonical for multi-mouse.
- How much of the custom-policy surface to expose beyond the first three knobs.
