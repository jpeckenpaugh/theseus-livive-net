# Architecture

## System boundary

```text
lib.rs                         no_std deterministic Theseus state machine
  ├── crates/theseus-wasm      wasm-bindgen Session API
  │     └── web/pkg            committed WASM + JS bindings
  │           └── web/         static browser shell, library, and assets
  │                 └── GitHub Pages
  └── crates/theseus-lab       policy workbench (std, no new dependencies)
```

The Rust core owns the rules. `web/app.js` renders state and forwards user
actions; `web/library.js` renders archive content; `web/lab.js` advances a single
`LabSession`; `web/pest.js` advances a lockstep fault `Arena`. None of them should
reimplement explore/goal behavior, fault scheduling, outcomes, or scoring.

`crates/theseus-lab` is a separate crate for extension policies. It depends only
on `theseus-sm` and does not change the core or the WASM ABI. Its historical
presets are thin wrappers around `Theseus::autopilot_step`; its other presets
receive a restricted `View` and decide through the `Brain` trait. See
[`lab-plan.md`](lab-plan.md).

## Core

`lib.rs` exposes two surfaces:

- `Theseus::autopilot_step` / `run_autopilot` — the historical algorithm.
- `Theseus::apply(Action)` — an explicit action API for learned policies and
  experiments.

The maze is a 5×5 grid with reconfigurable walls. Relay memory stores one 2-bit
last-exit direction per cell. Exploration rotates the remembered direction,
skips the entrance direction once, and writes failed directions back. Goal mode
follows memory directly and falls back to exploration after 24 cell entries
without reaching the goal.

The observation and action-mask ABI is documented in `Theseus::write_observation`
and `Theseus::write_action_mask`. `state_key()` packs the policy-relevant state
for replay or tabular experiments.

## WASM bridge

`crates/theseus-wasm/src/lib.rs` exposes four surfaces:

- `Session` — the historical machine: construct from ASCII or preset; reset,
  place, toggle walls, set memory; step autopilot, random, or explicit action;
  read position, heading, mode, status, counters, memory, walls, observation, and
  masks.
- `LabSession` — one Workshop board over the restricted `View`.
- `Arena` — a lockstep fault race over cloned mazes.
- `predict_odds` / `predictor_info` — the committed `pest-1` forecast.

`web/app.js` imports the shell APIs from `web/pkg/theseus_wasm.js`; `web/lab.js`
and `web/pest.js` use the Lab and Arena classes. The generated `web/pkg` is
committed so Pages needs no Rust toolchain.

## Lab crate

`crates/theseus-lab` is the interactive workbench crate. It is a normal `std`
crate (the core stays `no_std`) with one dependency,
`theseus-sm = { path = "../.." }`.

- `LabSession` owns a `Theseus` plus either the historical driver or a `Brain`.
- `PolicyKind` names the presets: `Historical`, `HistoricalCounterClockwise`,
  `RandomOpen`, and `WallFollowerLeft`.
- `tick()` returns one `LabTick`; `run(max_steps)` returns a `LabSummary` with
  steps, moves, bumps, timeouts, solved, unique cells, path length, seed, and the
  action log.
- Historical presets call `Theseus::autopilot_step` directly. Brain presets see
  only `View` — current cell, heading, goal, current-cell openings, own relay
  memory, turn, and phase — never the maze, total walls, or future cells.
- Randomness is a local SplitMix64 copy seeded per session; there is no clock,
  threading, or hash-map iteration in a decision path.

The crate is in `default-members`, so bare `cargo test` covers it.

### Lab WASM ABI

`crates/theseus-wasm` exposes a second class, `LabSession`, alongside `Session`:

- `new LabSession(ascii, start, goal, policy, seed)` and
  `LabSession.from_preset(preset, start, goal, policy, seed)`; presets are
  `getty`, `trace`, `video1`, `video2`, and `video2a`.
- `tick() -> boolean` advances one decision; `run(max) -> number` advances a
  batch and returns the steps taken.
- Read-only state: `position()`, `heading()`, `goal()`, `solved()`, `status()`,
  `memory() -> Uint8Array(25)`, `cell_walls(cell) -> u8` (bit 0 = N … bit 3 = W),
  `steps()`, `moves()`, `bumps()`, `timeouts()`, `unique_cells_visited()`,
  `path_len()`, `policy_name()`, `seed()`, and `actions()`.
- Free functions `lab_policy_names()` (comma-separated display order) and
  `lab_policy_label(name)` back the browser policy cartridges.

The renderer may read the maze through `cell_walls`; the policy itself still
only sees the Lab's restricted `View`. The browser Workshop is single-mouse on
the frozen 5×5 machine in this slice. Variable-size grids remain a later slice.

### Arena WASM ABI

`crates/theseus-wasm` also exposes `Arena`, a lockstep race of policies on one
maze under one fault schedule:

- `new Arena(ascii, start, goal, seed, mode, policiesCsv, faultsCsv)` and
  `Arena.from_preset(preset, start, goal, seed, mode, policiesCsv, faultsCsv)`;
  presets are `getty`, `trace`, `video1`, `video2`, and `video2a`.
- `mode` is `clean`, `shared`, or `independent`.
- `policiesCsv` is a comma-separated subset of `lab_policy_names()`; an empty
  list means all four presets.
- `faultsCsv` is e.g. `sensor-glitch:10,faulty-thruster:10`; an omitted
  intensity or `:0` is off. `fault_names()` and `fault_mode_names()` return the
  canonical id lists.
- `tick() -> boolean` advances every still-running board once and returns
  whether any board is still running; `run(max) -> number` advances a batch;
  `count()` is the board count.
- Per board: `policy(i)`, `position(i)`, `heading(i)`, `memory(i) ->
  Uint8Array(25)`, `cell_walls(i, cell) -> u8` (bit 0 = N … bit 3 = W),
  `steps(i)`, `moves(i)`, `bumps(i)`, `points(i)`, `outcome(i) -> u8`
  (0 running, 1 solved, 2 looped, 3 exhausted), and `last_fault(i)`.
- Aggregate: `solved_count()`, `looped_count()`, `exhausted_count()`, and
  `total_points()`.

The fault schedule, per-board realization, loop detection, outcome taxonomy, and
points formula live in `crates/theseus-lab`. The browser never computes them.

### Predictor WASM ABI

`crates/theseus-wasm` exposes two free functions over the committed
`theseus-lab` predictor:

- `predict_odds(preset, mode, faultsCsv, policiesCsv) -> Float32Array` returns
  per-policy win estimates in request order. It is a softmax over the requested
  policies from a multinomial logistic regression (`pest-1`, 18 features, four
  18-coefficient vectors). An empty policy list, unknown preset/mode, malformed
  loadout, or unknown policy returns an **empty array**; callers must show "no
  forecast" rather than substitute uniform odds.
- `predictor_info() -> string` returns JSON:
  `{"version","samples","accuracy","policies"}`.

The predictor's inputs are `(maze, mode, fault intensities, requested policies)`
only. It never receives the run seed. In `#lab/pest`, `web/pest.js` calls
`predict_odds` whenever maze, mode, or faults change and on show, then renders
the bars and percentages. The seed is generated at Start **after** the odds are
drawn, passed only to `Arena.from_preset`, held in memory, and revealed at
finish. The browser also owns the fixed `+100`/`+20` payout and the
`theseus.lab.purse.v1` fake-points purse; it does not simulate policies or
faults to compute odds.

## Browser shell

`web/index.html` contains all screens and static shell chrome.

`web/app.js` is the single-page controller:

- boot sequence and WASM initialization;
- title/attract loop;
- Watch and Play level select;
- per-maze preview sessions and animation;
- run lifecycle, pause overlay, results, audio, settings, records;
- keyboard/menu navigation integration.

Important functions:

| Function | Responsibility |
|---|---|
| `showScreen(name)` | switches shell screens and starts/stops previews |
| `goBack()` | Escape/back behavior, delegating to the library controller |
| `buildMazeCards()` | builds animated level-select cards and preview sessions |
| `startMazePreviews()` | starts the preview RAF loop |
| `newSession(name)` | creates the active WASM run session |
| `drawMaze()` / `drawAttract()` | main and attract canvas renderers |

Screens are declared with `data-screen`:

`boot`, `title`, `watch-setup`, `play-setup`, `run`, `results`, `library`,
`lab`, `pest`, `settings`, `about`. Pause is an overlay inside the run screen.

## Library controller

`web/library.js` is mounted into `#library-body` by `mountLibraryScreen()`. It
returns `{ back, suspend }`:

- `back()` handles film/document → card → collection transitions.
- `suspend()` stops card audio and removes the film iframe when the shell leaves
  the library.

Data inputs:

- `web/data/library.json` — sections, cards, images, credits, voice metadata,
  film metadata, document links.
- `web/data/documents.json` — generated document metadata, TOCs, download paths,
  and sizes.

Sub-views inside the library:

- card reader dialog: paging, rail, related cards, voice, links;
- document view: TOC, anchored sections, downloads;
- film view: privacy-enhanced YouTube embed with chapter jumps.

Deep-link routes:

```text
#library/<card-id>
#library/doc/<doc-id>/<anchor>
#library/film/<card-id>/<seconds>
```

## Lab controller

`web/lab.js` exports `createLabController({ onLeave })`, mounted lazily by
`web/app.js` when the shell enters `#lab`. It returns
`{ element, show(policy?), hide(), back(), suspend(), setReducedMotion(flag),
destroy() }`.

- Owns one WASM `LabSession`, recreated on Restart, policy change, or maze
  change. Policy decisions are never reimplemented in JavaScript.
- Auto advances on a `setTimeout` loop (~220 ms); Pause and Step clear it, Step
  advances exactly one `tick()`, and the loop stops on solved.
- `suspend()`/`hide()` stop the timer when leaving `#lab`; the session is kept
  so returning resumes from the same state.
- `web/lab.js` owns its own canvas renderer for `#lab-board` (blueprint paper,
  walls, memory arrows, mouse, goal). It does not call `drawMaze()`.
- Reduced motion disables auto-run. Lab results are never written to
  `localStorage`.

Routes:

```text
#lab
#lab/<policy>
```

## Pest Control controller

`web/pest.js` exports `createPestController()`, mounted lazily by `web/app.js`
when the shell enters `#lab/pest` from the Workshop's **PEST CONTROL** entry
button. It returns
`{ element, show(), hide(), back(), suspend(), setReducedMotion(flag), destroy() }`.

- Owns one WASM `Arena`, recreated on Reset, maze change, fault change, or mode
  change. The four policy boards advance in lockstep through `Arena.tick()`.
- Auto advances on a `setTimeout` loop controlled by the Speed slider; Pause and
  Step clear the timer, and Step advances exactly one `tick()`. The loop stops
  when `tick()` returns false or every outcome is finished.
- Renders four mini-boards from per-index getters: faint 5×5 blueprint grid,
  walls, goal crosshair, mouse triangle with heading, and optional faint memory
  arrows. It does not call `drawMaze()`.
- The inspector owns the fault mode (Clean/Shared/Independent), the nine-fault
  loadout with OFF/5%/10%/20% chips, the armed/difficulty summary, the aggregate
  solved/looped/exhausted counters, and the last-fault readout.
- `suspend()`/`hide()` stop the timer; the arena is kept so returning resumes
  from the same state. `destroy()` releases it. `setReducedMotion(true)`
  disables auto-run and leaves Step available.
- The Forecast panel calls `predict_odds` for the current maze/mode/loadout and
  renders an estimate bar, percentage, and Pick button per policy. The model
  hint comes from defensively parsed `predictor_info()`. Empty odds render
  `no forecast`.
- At Start (or the first Step), a pick triggers a fresh `u32` seed after the
  forecast is drawn. The seed goes to `Arena.from_preset`, stays in memory, and
  is rendered only at finish. Pause/Resume keeps the same arena.
- Finish computes the winner from `Arena.points`, settles the fixed
  `+100`/`+20` fake-points payout once, persists `{ points, wins, plays }` under
  `theseus.lab.purse.v1`, reveals the seed, and offers **Replay seed** (replay is
  unwagered). Reset or a condition change during a paid run voids the wager.
- No native `<select>` exists on the surface.

Route:

```text
#lab/pest
```

Back/Escape returns to the Workshop (`#lab`), not the title screen.

## Generated content

| Asset | Source | Build |
|---|---|---|
| `web/pkg/` | `lib.rs`, `crates/theseus-wasm` | `./scripts/build-wasm.sh` |
| `web/library/docs/` | Markdown under `docs/` | `./scripts/build_docs.py` |
| `web/library/downloads/` | archival PDFs under `docs/sources/` | `./scripts/build_docs.py` |
| `web/library/audio/quotes/` | card text + voice reference | `scripts/build_card_voice.py` |
| `web/library/*.jpg` | scans, film frames, diagrams, screenshots | documented in `docs/assets-and-provenance.md` |
| `crates/theseus-lab/src/predictor_weights.rs` | `examples/train_predictor.rs` corpus | `cargo run --release -p theseus-lab --example train_predictor` |

The generated files are committed so GitHub Pages can publish `web/` directly.

## Versioning

`web/index.html` and `web/app.js` use a shared asset query string such as
`?v=YYYY-MM-DD.N`. Bump it whenever CSS/JS changes so browsers do not serve stale
shell files. Data JSON requests are fetched with `cache: "no-cache"`; voice and
image filenames are content-specific.

## Testing layers

- Rust unit/historical/property tests: `cargo test`
- Lab crate tests (included in `cargo test` via default members):
  `cargo test -p theseus-lab`
- Examples: `cargo run --example demo|compare|sweep|lab`
- Predictor regeneration (offline):
  `cargo run --release -p theseus-lab --example train_predictor`
- Static checks: `node --check` (including `web/pest.js`),
  `python3 -m py_compile`, `python3 -m json.tool`
- Browser verification: `docs/verification.md`
