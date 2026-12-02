# Theseus browser demo

Static game-shell over `crates/theseus-wasm`, which wraps the `no_std` Rust core
in `lib.rs`. The rules live in Rust; the JavaScript draws state and drives the
screen flow.

## Build

Requirements: `wasm32-unknown-unknown` target and `wasm-bindgen-cli` 0.2.129.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.129   # if not already installed
./scripts/build-wasm.sh
```

The generated files land in `web/pkg/` and are committed so the demo works
without a Rust toolchain.

### Rebuild the document reader

The library's in-app documents are generated from `docs/`:

```sh
brew install pandoc typst        # one-time build dependencies
./scripts/build_docs.py
```

This writes `web/library/docs/<id>.html`, the exact `.md` download, a generated
`.pdf`, copied original scans under `web/library/downloads/`, and
`web/data/documents.json` with the TOC and file sizes.

## Deploy

`web/` is published as a GitHub Pages artifact by
`.github/workflows/pages.yml`. In the repository settings, set **Pages → Source**
to **GitHub Actions**. The committed `web/pkg` is uploaded as-is; no Rust
toolchain is needed in CI. `web/CNAME` points the site at
`theseus.livive.net`.

## Run

```sh
./scripts/serve.sh          # http://localhost:8765
```

## Flow

```
BOOT → TITLE/ATTRACT → WATCH or PLAY setup → RUN → PAUSE → RESULTS
                     ↳ LIBRARY
                     ↳ SETTINGS
```

- **Boot** — short relay/carriage/reed/WASM check.
- **Title** — a live autopilot attract loop, records line, and four choices:
  Watch, Play, Library, Settings.
- **Watch** — choose one of the five historical mazes and either the historical
  autopilot or the random walker.
- **Play** — choose a maze and drive the sandbox yourself: place the mouse,
  move partitions, set the goal, edit relay memory.
- **Run** — the simulator. X-ray is the default: the floor fades to reveal the
  X–Y gantry, electromagnet carriage, reed-switch matrix, and memory-relay
  strip. The inspector tabs hold Memory, Cutaway, Voice, and Info.
- **Pause** — Resume, Restart, Finish run, Library, Settings, Return to title.
- **Results** — steps, moves, bumps, goal entries, replay/next maze/library.
- **Library** — 28 sourced cards across The Machine, The Strategy, The Record,
  The People, The Afterlife, and Objects & Media. Search and section filters.
  Card readers have prev/next paging through the current filtered view,
  `←`/`→` keys, swipe, a bottom rail of cards in view, related cards, and
  deep links (`#library/<card-id>`).
- **Document reader** — “Read the apparatus notes” and “Read the full
  transcript” now open in-app documents with a TOC, anchored entry, and a
  download menu: raw Markdown, a generated reading PDF, and the original
  archival scan where one exists. Document links use
  `#library/doc/<id>/<anchor>`.
- **Settings** — SFX, music, CRT effect, reduced motion. Preferences persist.

## Interaction

- Click a cell to place the mouse.
- Click a wall edge to toggle that partition.
- Right-click a cell to place the goal.
- Click a relay-memory cell to cycle its remembered direction; right-click
  cycles backwards.
- **Top / X-ray** switches the floor treatment.
- **Historical / Random** switches the policy.
- **CW / CCW** switches the rotation direction.
- **Explore**, **Goal run**, **Step**, **Auto**, **Restart**, **Reset memory**
  control the run.
- **Voice** plays the synthetic “Shannon reads Shannon” reconstruction.

## Modules

| File | Role |
|---|---|
| `app.js` | boot, router, attract loop, run lifecycle, drawing, simulation UI |
| `library.js` | searchable source-card library, reader, document reader |
| `data/library.json` | 28 library cards and 6 sections |
| `data/documents.json` | document metadata, TOCs, download paths, sizes |
| `library/docs/` | generated HTML, Markdown, and reading PDFs |
| `library/downloads/` | original archival PDF scans |
| `audio.js` | WebAudio SFX, bell, optional music beds, persisted prefs |
| `records.js` | best learned/explore runs, solved mazes, `localStorage` |
| `input.js` | keyboard and gamepad menu focus |
| `pkg/` | committed wasm-bindgen output |
