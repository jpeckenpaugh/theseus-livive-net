# The Lab: interactive behavioral policy (proposal)

Status: **proposed, not built.** This document captures the design direction for a
second, clearly separated mode that extends Theseus from a preserved artifact into
an interactive policy workbench. It does not change the historical machine.

## Framing: SMB1 vs SMB2

The historical demo is the "SMB1": canonical, preserved, and the default. The Lab
is a distinct "SMB2": its own product identity, its own entry point, its own
visual language — **not** a settings toggle bolted onto the canonical run.

The invariant: **Shannon's mouse is never made configurable.** The artifact stays a
sealed exhibit. Everything interactive lives behind a separate door.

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

- **Separate destination**, not a settings pane: a distinct `#/lab` route and nav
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

1. Lab shell + per-board pause/step + the 10 presets on the existing 5×5.
2. Custom knob panel (composable policy) + URL sharing + replay.
3. Arena: N boards, lockstep race, "Shannon's ghost" comparison view.
4. Multi-mouse world with explicit collision/goal rules.
5. Variable-size grids, then portal-linked boards.

Each step stays deterministic and testable, and the original experiment is only
ever compared against — never edited.

## Open questions

- Name and nav placement for the Lab ("The Workshop", "Theseus II", other).
- Which collision and goal-contention rules to make canonical for multi-mouse.
- Whether the Lab ships as a separate route within `web/` or a separate page.
- How much of the custom-policy surface to expose vs. keep as presets.
