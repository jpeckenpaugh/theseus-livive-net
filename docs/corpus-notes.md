# Corpus notes — reusable pieces for Theseus

Surveyed `corpus_nov_30.md` (80 repos) plus local checkouts on 2026-12-02.
The corpus has **no existing Theseus implementation**. What it does have is a
well-developed pattern for exactly the kind of core we need, plus several
adjacent projects worth reusing.

## The relevant lineage

```
mine-sm (Oct 16)  ->  cc-livive-net (Oct 24)  ->  wasm-fb (Oct 29+)
single-file core      Cargo workspace + WASM      hypervisor hosting
u64 bitboard          solver + tables             multiple *_sm guests
[f32; 64] ABI         Docker repro builds         framebuffer + input
```

### 1. `mines-sm` — closest template (repo #48)

Local: `/Users/jarad/git/mine-sm`; crate `mine-sm`; MIT OR Apache-2.0.

- 388-line `lib.rs`, `#![no_std]`, **zero dependencies**.
- 64-cell `u64` bitboard (`mine_mask`, `revealed_mask`, `flagged_mask`,
  `detonated_mask`) plus a parallel `[u8; 64]` for adjacency counts.
- `BoardState::new(seed, num_bombs, rules)` → deterministic SplitMix64.
- `BoardState::from_mine_mask(mask, rules)` → pinned fixtures with no seed.
- `BoardState::step(Action) -> StepResult`; invalid moves are explicit and
  do not advance state.
- `get_observation(&mut [f32; 64])` and `get_action_mask(&mut [f32; 64])`.
- Tests: determinism, exact observation/mask encodings, 128 single-bomb
  win/lose fixtures, all 4,032 two-bomb fixtures, Burnside collapse to 278
  canonical geometries, sampled 3–10 bomb families, `proptest`, and an
  `#[ignore]`d exhaustive suite.
- Live harness (`engine.js`, `index.html`) runs conformance checks against the
  Rust engine rather than reimplementing the rules.

**What to borrow for Theseus:** the single-file shape, the bitboard discipline,
the `seed`/`from_*` constructor split, the `StepResult` contract, the
`[f32; N]` ABI, and the fixture methodology. A 5×5 maze is small enough that
the whole core can stay under ~500 lines.

**What differs:** Theseus needs walls (between cells, not just boundary),
4-direction memory (2 bits/cell), a mode machine (explore/goal), and both a
faithful autopilot and an optional external-action surface. The maze itself is
an input, not generated from bombs.

### 2. `cc-livive-net` — workspace/WASM reference (repo #62)

Local: `/Users/jarad/git/cc-livive-net`; vendored at `vendor/cc-livive-net`.

- Cargo workspace: `color-cube` (no_std core), `color-cube-solver`,
  `color-cube-cli`, `color-cube-wasm`.
- `concept.md` as the authoritative spec + `docs/DECISIONS.md` for amendments.
- Frozen conventions, golden hashes, deterministic seeded state, Docker-based
  reproducible WASM builds, and a static browser demo with no JS rules mirror.
- `no_std` core with `write_observation`/`write_action_mask` and an action
  index space.

**What to borrow:** the workspace layout *if* Theseus grows a solver/CLI/WASM
split; the `concept.md` + `DECISIONS.md` discipline; and the single-source-of-
truth WASM story. Do **not** copy its heavy solver machinery — Theseus has no
combinatorial solve phase.

### 3. `wasm-fb-livive-net` — likely deployment target (repo #69)

Local: `/Users/jarad/git/wasm-fb-01`; upstream `wasm-fb-livive-net`.

- A `#![no_std]` Rust/WASM framebuffer window manager with guest apps.
- Already embeds `src/mine_sm.rs` (389 lines), `src/chess_sm.rs` (1,330),
  and `src/checkers_sm.rs` (1,230) as self-contained state machines.
- `src/mines.rs`, `chess.rs`, `checkers.rs` are the framebuffer UIs; `lib.rs`
  wires input and rendering.
- 2-player matchmaking, A/B build provenance, AutoPilot trajectories.

**Why it matters:** Theseus can be a fourth guest: `theseus_sm.rs` (rules) plus
`theseus.rs` (framebuffer UI). That gives a no-DOM, no-JS-rules deployment in a
proven harness, with multi-instance/autopilot support for free.

### 4. `loombench-livive-net` — direct Theseus material (not in the Nov 30 index)

Local: `/Users/jarad/git/loombench-livive-net`; created Dec 1, 2026, after the
corpus snapshot.

- Episodes 0–4 are a produced audio/visual series about Shannon, Theseus, the
  1951 Macy conference, and a "weighted maze" analogy.
- Contains a six-page typeset copy of the 1951 Macy transcript
  (`assets/tmp1/conduit/sidecar/shannon-maze-demonstration.pdf`) with SHA-256
  provenance, plus `companion/shannon-maze-source.md`.
- Contains period-flavored code artifacts: `weighted-maze.lisp` (prefix-trie
  probability flow), `simple-maze-basic/maze.bas`, and captured outputs.
- These are **not** a Theseus simulator — `weighted-maze` is a semantic-
  bottleneck analogy — but the source notes and narrative constraints are a
  useful independent check on the historical spec.

### 5. Adjacent projects

| Repo | Corpus # | Relevance |
|---|---:|---|
| `rl-livive-net` | 43 | Pyodide/ONNX policy lab; harness patterns for evaluating learned policies |
| `mines-livive-net` | 46 | 9-checkpoint ONNX RL cabinet; visualization and lockstep evaluation ideas |
| `trot-livive-net` | 54 | From-scratch Rust MLP + hand-rolled ONNX encoder; use if we add a learned policy |
| `ocr-livive-net` | 55 | From-scratch Rust training in WASM; same |
| `gm-livive-net` | 66 | Godot 3D grid on a 488-voxel shell; 3D presentation reference |
| `oblique-livive-net` | 44 | 2.5D orthogonal grid engine; 2D renderer reference |
| `sprites-livive-net` | 45 | 3D→2D turntable/sprite sheets; assets for a 2D view |
| `herons-fountain` | 21 | Deterministic physics simulation; fixed-step/verification style |
| `sm3` | 13 | SQLite SDLC state machine; governance only, not runtime |
| `wasm-livive-net` | 52 | Portfolio-wide WASM audit/guide; deployment checklist |
| `chtbx-livive-net` | 53 | Chatterbox zero-shot voice-clone bench; Loombench narration, web-audio batch rendering |
| `app-livive-net` | 70 | WEFT/LOOM hypervisor spec; host/guest architecture |
| `tiny-rs-livive-net` | 78 | Rust/WASM port discipline for a constrained runtime |

## Recommended shape

Start with the `mines-sm` pattern, not the `cc-livive-net` workspace:

```rust
// theseus-sm / lib.rs  (no_std, zero deps)
pub struct Maze { /* horizontal + vertical wall bitmaps */ }
pub struct Theseus {
    maze: Maze,
    memory: [Dir; 25],     // 2 bits/cell, packable to u64
    pos: Cell,
    heading: Dir,
    goal: Cell,
    mode: Mode,            // Explore | Goal
    entry: Option<Dir>,
    skip_entry: bool,
    goal_moves: u8,
    status: Status,
}
pub struct Action { /* TurnLeft | TurnRight | Forward, or Move(Dir) */ }
pub struct StepResult { /* moved, bumped, mode_changed, reached_goal, terminal */ }
```

Then add the `cc-livive-net` layer only if needed:

```
theseus-sm/          single-file core (mines-sm shape)
theseus-sm-wasm/     thin wasm-bindgen wrapper (cc-livive shape)
theseus-sm-cli/      trace runner / golden-trace generator
web/                 renderer only
```

If the goal is a showcase rather than a library, skip the workspace entirely
and add `theseus_sm.rs` + `theseus.rs` to `wasm-fb`.

## Test plan borrowed from the corpus

- **Golden traces** for the five historical `.maze` layouts in
  `vendor/TheseusSimProcessing/Theseus/`.
- **Determinism**: same `(seed/spec, actions)` → identical trace across native
  and WASM.
- **Encoding goldens**: exact observation and action-mask values, as in
  `mines-sm`.
- **Invariants**: never cross a wall; memory always a valid direction; goal
  reachable; 24-move timeout; mode transitions.
- **Symmetry**: canonicalize 5×5 wall configurations under the 8 dihedral
  symmetries (Burnside) for fixture coverage.
- **Differential**: compare `theseus-sm` against `raigl`'s Processing strategy
  on the same mazes, and against `TheseusSoftware`'s `MasterControl.ino` for
  mode edge cases.
