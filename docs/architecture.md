# Architecture

## System boundary

```text
lib.rs                         no_std deterministic Theseus state machine
  └── crates/theseus-wasm      wasm-bindgen Session API
        └── web/pkg            committed WASM + JS bindings
              └── web/         static browser shell, library, and assets
                    └── GitHub Pages
```

The Rust core owns the rules. `web/app.js` renders state and forwards user
actions; `web/library.js` renders archive content. Neither should reimplement
explore/goal behavior.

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

`crates/theseus-wasm/src/lib.rs` wraps the core in a `Session` class:

- construct from ASCII maze or preset;
- reset/restart/place mouse/set goal/toggle wall/set memory;
- step autopilot, random policy, or explicit action;
- read position, heading, mode, status, counters, memory, walls, observation, and
  masks.

`web/app.js` imports `Session` and `preset_names` from `web/pkg/theseus_wasm.js`.
The generated `web/pkg` is committed so Pages needs no Rust toolchain.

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
`settings`, `about`. Pause is an overlay inside the run screen.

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

## Generated content

| Asset | Source | Build |
|---|---|---|
| `web/pkg/` | `lib.rs`, `crates/theseus-wasm` | `./scripts/build-wasm.sh` |
| `web/library/docs/` | Markdown under `docs/` | `./scripts/build_docs.py` |
| `web/library/downloads/` | archival PDFs under `docs/sources/` | `./scripts/build_docs.py` |
| `web/library/audio/quotes/` | card text + voice reference | `scripts/build_card_voice.py` |
| `web/library/*.jpg` | scans, film frames, diagrams, screenshots | documented in `docs/assets-and-provenance.md` |

The generated files are committed so GitHub Pages can publish `web/` directly.

## Versioning

`web/index.html` and `web/app.js` use a shared asset query string such as
`?v=2026-12-02.15`. Bump it whenever CSS/JS changes so browsers do not serve stale
shell files. Data JSON requests are fetched with `cache: "no-cache"`; voice and
image filenames are content-specific.

## Testing layers

- Rust unit/historical/property tests: `cargo test`
- Examples: `cargo run --example demo|compare|sweep`
- Static checks: `node --check`, `python3 -m py_compile`,
  `python3 -m json.tool`
- Browser verification: `docs/verification.md`
