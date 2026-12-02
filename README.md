# Theseus (Mighty Mouse)

A research workspace and simulation project for **Theseus**, Claude Shannon's
1950 relay-based maze-solving mouse — later nicknamed "Mighty Mouse."

## Simulation core (`theseus-sm`)

The crate at the repo root is a deterministic, `no_std`, dependency-free state
machine for the 5x5 maze. It has two surfaces:

- `Theseus::autopilot_step` / `run_autopilot` — the historical explore/goal
  strategy.
- `Theseus::apply(Action)` — an explicit action surface for RL and learned-policy
  evaluation.

```rust
use theseus_sm::{Action, Cell, Direction, Maze, Theseus};

let maze = Maze::from_ascii(include_str!(
    "vendor/TheseusSimProcessing/Theseus/video1.maze"
))?;
let start = Cell::new(0, 0).unwrap();
let goal = Cell::new(4, 4).unwrap();
let mut machine = Theseus::new(maze, start, goal);

machine.run_autopilot(100_000);      // explore until the goal
machine.start_goal_run(start);       // run again from memory
machine.run_autopilot(10_000);

// Action-driven surface:
let result = machine.apply(Action::Move(Direction::East));

let mut obs = [0.0f32; theseus_sm::N_OBS];
let mut mask = [0.0f32; theseus_sm::N_ACTIONS];
machine.write_observation(&mut obs);
machine.write_action_mask(&mut mask);
```

```sh
cargo test
cargo run --example demo      # five historical layouts, explore + learned run
cargo run --example sweep     # random solvable mazes from blank memory
```

Defaults follow the reference implementations: memory starts East, turn is
clockwise, a wall contact rotates the stored direction, goal mode abandons after
24 cell entries, and exploration skips the entrance direction once per cell
entry. `with_turn` switches to counterclockwise.

**Known limitation:** after a learned route is walled off, the deterministic
exploration strategy can enter a stable cycle for some wall configurations. All
five historical layouts and 700+ random solvable mazes from blank memory are
validated, but conditioned relearning is not guaranteed by this implementation.
See `docs/corpus-notes.md` for the reference-code lineage.

## Browser demo

`web/` is a static, viewport-filling game shell over `crates/theseus-wasm`.
The flow is boot → title/attract → Watch/Play setup → run → pause → results,
with Library, About, and Settings as first-class destinations. The title screen
runs a live autopilot attract loop inside a cabinet frame. Watch and Play use a
live level select: each historical maze card previews the maze with the mouse
moving through it. The rules stay in Rust; the JavaScript only draws state and
drives the screen flow.

```sh
./scripts/build-wasm.sh     # rebuild web/pkg (wasm-bindgen 0.2.129)
./scripts/serve.sh          # http://localhost:8765
```

The run view defaults to **X-ray**. Click a cell to place the mouse, click a wall
to move the partition, right-click a cell to place the goal. Click a relay-memory
cell to cycle its remembered direction (right-click to cycle back). The inspector
holds Memory, Cutaway, Voice, and Info. The **Library** exposes 28 sourced and
illustrated cards across The Machine, The Strategy, The Record, The People, The
Afterlife, and Objects & Media, with paging, related cards, a card rail, and
deep links. Card links open in-app documents with a TOC, anchored sections, and
Markdown/PDF downloads; original archival scans are available where they exist.
Cards include a synthetic Shannon reading of the title, quote, and description,
plus an auto-tour that advances through the collection at a chosen delay. The
Bell Labs film card opens an in-cabinet YouTube player with chapter jumps. The
**Voice** tab plays a longer synthetic “Shannon reads Shannon” reconstruction of
the 1951 transcript, cloned from the Bell Labs film. Records of best learned/explore runs persist in
`localStorage`.

The sixth title item, **The Workshop**, opens a second cabinet over the same
Rust `LabSession` ABI. It reuses the Run screen's grammar — runbar and HUD,
viewport board, console strip, inspector — with a policy **cartridge bank**, a
maze **dial**, and instrument meters. The board is blueprint-styled with
relay-memory arrows. Lab decisions come from Rust; Lab runs are not mixed with
historical records. Modern policy extensions are labeled as such — they are not
the 1950 machine.

The Workshop also opens **Pest Control**, a fault arena over the Rust `Arena`
WASM class. Four policies race the identical maze under one shared fault
timeline, with nine physical faults (sensor glitch, faulty thrusters, relay bit
flip, bent whisker, floor draft, gear fault, magnet fault, table shake, solar
flare), Clean/Shared/Independent modes, and solved/looped/exhausted outcomes.
The fault schedule, outcomes, and points are computed in Rust; the browser only
advances and draws. Each fault card keeps its technical label, while a hover/
focus **bestiary tooltip** names the literal culprit ("Bug on a switch", "Moth in
the relay", "Cricket in the coil") and explains the mechanism. A **Forecast**
strip adds a fake-points prediction game: the
Rust `pest-1` linear model estimates each policy's win chance from the maze,
mode, and faults, you pick a winner, and the run seed is generated only at Start
and revealed at finish. A correct pick pays `+100`, a solved pick that did not
win pays `+20`, and the purse persists separately under
`theseus.lab.purse.v1`. It is an estimate for spectators, not real-money
gambling, and the predictor never sees the seed.

### Deployment

GitHub Pages branch sources only support `/` or `/docs`, so this repo publishes
`web/` with `.github/workflows/pages.yml` instead. In **Settings → Pages**, set
**Source** to **GitHub Actions**. The workflow uploads `web/` on every push to
`main`; `web/CNAME` keeps the custom domain `theseus.livive.net`.

DNS should be:

```text
theseus.livive.net  CNAME  jpeckenpaugh.github.io
```

## Policy comparison

```sh
cargo run --example compare
```

Prints historical exploration, the learned goal run, and the average random
baseline over 32 seeds for each historical layout.

## Lab and Pest Control

`crates/theseus-lab` is the policy workbench behind the browser Workshop. It
adds a restricted `View`, a `Brain` trait, four policy presets, a deterministic
lockstep `Arena` with fault injection, and a committed linear predictor. It does
not change the historical core.

- Presets: `Historical`, `HistoricalCounterClockwise`, `RandomOpen`,
  `WallFollowerLeft`.
- Historical presets wrap `Theseus::autopilot_step`; they never mirror it.
- Other brains receive only a restricted `View` (current cell, heading, goal,
  current-cell openings, own relay memory, turn, phase), not the maze.
- `LabSummary` records steps, moves, bumps, timeouts, solved, unique cells, path
  length, seed, and the action log. There is no clock or thread, and randomness
  is a local seeded SplitMix64.
- `Arena` races the four policies on one maze and one fault timeline. Nine fault
  kinds span perception, actuation, memory, world, apparatus, and envelope
  categories; they run in Clean, Shared, or Independent mode, and outcomes are
  solved / looped / exhausted.
- The `pest-1` predictor is an 18-feature multinomial logistic regression with
  89.9% held-out top-1 accuracy. It predicts from maze, mode, and faults only —
  never the run seed — so its odds are estimates, not calibrated probabilities.

```sh
cargo run --example lab       # preset table for video1
cargo run --release -p theseus-lab --example train_predictor   # regenerate weights
```

The browser surfaces are `#lab` (The Workshop) and `#lab/pest` (Pest Control);
the fake-points purse lives in `theseus.lab.purse.v1`. Custom knobs, multi-mouse,
variable-size mazes, temperament, and probability calibration remain open.

## Layout

```
lib.rs                   theseus-sm core (no_std, zero dependencies)
crates/theseus-wasm/     wasm-bindgen wrapper over the core
crates/theseus-lab/      policy workbench, arena, faults, and predictor
web/                      static browser demo and committed wasm/pkg build
scripts/                  build-wasm.sh, build_docs.py, build_card_voice.py,
                          render_shannon_voice.py, serve.sh
tests/                    engine, historical-layout, and proptest suites
examples/                 demo, compare, random-maze sweep, train_predictor
docs/
  README.md              Documentation index and handoff map
  architecture.md        Rust/WASM/shell/library boundaries and code map
  assets-and-provenance.md  Visual, document, audio, and credit pipelines
  ui-shell.md            Screen graph, library stack, focus, motion, versioning
  verification.md        Static and browser test checklist
  decisions.md           Decisions that should not be accidentally reversed
  lab-plan.md            Lab, Workshop, Pest Control, and remaining slices
  faults-and-oracle.md   Fault model, temperament, predictor, and wager
  apparatus.md           Under-table mechanism and component arrangement
  references.md          Survey of codebases, demos, replicas, primary sources
  corpus-notes.md        Architecture notes across the GitHub corpus
  sources/               Mirrored papers, film, articles, and scans
    SOURCES.md           Provenance, original URLs, checksums
    transcripts/         Searchable Markdown transcriptions of the two PDFs
vendor/
  TheseusSimProcessing/  Processing/Java 2D simulator (raigl) — best algorithm base
  TheseusSoftware/       HNF museum replica firmware (raigl) — behavioral reference
  mines-sm/              Single-file no_std Rust state machine — closest code template
  cc-livive-net/         Rust no_std state-machine + WASM reference architecture
  chtbx-livive-net/      Chatterbox zero-shot voice-clone bench (audio demo)
```

## Submodules

```sh
git submodule update --init --recursive
```

| Path | Upstream |
|---|---|
| `vendor/TheseusSimProcessing` | https://github.com/raigl/TheseusSimProcessing |
| `vendor/TheseusSoftware` | https://github.com/raigl/TheseusSoftware |
| `vendor/mines-sm` | git@github.com:jpeckenpaugh/mines-sm.git |
| `vendor/cc-livive-net` | git@github.com:jpeckenpaugh/cc-livive-net.git |
| `vendor/chtbx-livive-net` | git@github.com:jpeckenpaugh/chtbx-livive-net.git |

`vendor/mines-sm` (crate `mine-sm`) is the closest template for our core: a
388-line, dependency-free `#![no_std]` state machine with a `u64` bitboard,
`[f32; 64]` observation/action-mask ABI, deterministic SplitMix64, and golden /
exhaustive test fixtures.

`vendor/cc-livive-net` is an unrelated project (a deterministic 3x3 cube state
machine) included as an architectural reference for scaling the same pattern to
a Cargo workspace with a WASM front end. See `docs/corpus-notes.md`.

`vendor/chtbx-livive-net` is the Chatterbox zero-shot voice-clone bench used for
the Loombench narration: it clones voices from short reference clips, batch
renders web audio, and serves the four-voice demo at
<https://chtbx.livive.net/>.

## Documentation

- [`AGENTS.md`](AGENTS.md) — agent handoff, boundaries, commands, and pre-commit checks.
- [`docs/README.md`](docs/README.md) — documentation index.
- [`docs/architecture.md`](docs/architecture.md) — Rust/WASM/shell/library boundaries.
- [`docs/assets-and-provenance.md`](docs/assets-and-provenance.md) — visual, document, and voice pipelines.
- [`docs/ui-shell.md`](docs/ui-shell.md) — screen flow, library stack, focus, and motion.
- [`docs/verification.md`](docs/verification.md) — local verification checklist.
- [`docs/lab-plan.md`](docs/lab-plan.md) — Lab, Workshop, Pest Control, and remaining slices.
- [`docs/faults-and-oracle.md`](docs/faults-and-oracle.md) — fault model, temperament, predictor, and wager.
- [`web/README.md`](web/README.md) — browser modules, build, and screen flow.

## Design notes

- **Maze** — two 30-bit masks (horizontal and vertical edges), boundary forced
  closed, interior walls reconfigurable without touching memory.
- **Memory** — one 2-bit last-exit direction per cell; a bump rotates it.
- **Modes** — `Explore` rotates from memory on entry and skips the entrance on
  its first rotation; `Goal` follows memory directly and falls back after 24
  entries.
- **Observation** — 168 floats: memory one-hot (100), current-cell walls (4),
  goal (25), position (25), heading (4), mode (2), entry (4), entry lock,
  goal-move progress, solved, just-entered. See `Theseus::write_observation`'s
  doc comment for exact offsets. (`cargo doc --open`.)
- **Action mask** — all four directions are legal attempts while running,
  because a bump is a normal machine event. `write_open_mask` excludes walls.
- **Replay** — `state_key()` packs the policy-relevant state into a `u128`.
- **Policies** — implement `Policy::next_action` and call `run_policy`, or use
  the built-in `RandomPolicy`; `RunSummary` reports steps, moves, bumps, and
  timeouts.

Current state: the historical core, WASM wrapper, renderer, library, generated
documents, card narration, film player, the Workshop, Pest Control, and the
static Pages deployment are in place. The open research surface is policy
evaluation and calibration: custom knobs, multi-mouse, variable-size mazes,
temperament, and calibrated predictions.

See `AGENTS.md` for the handoff map, `docs/references.md` for the source survey,
and `docs/corpus-notes.md` for the Rust/WASM architecture lineage.
