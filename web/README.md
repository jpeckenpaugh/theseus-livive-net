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

### Rebuild the card voice clips

The card voice clips read each card’s title, quote, and description. They are
rendered offline with the Chatterbox voice-clone bench, using a ten-second
reference extracted from the Bell Labs film:

```sh
/path/to/chtbx-livive-net/.venv/bin/python scripts/build_card_voice.py
```

This writes `web/library/audio/quotes/<card-id>.mp3` and adds a `voice` object
to each card in `web/data/library.json`. The static site only plays the
pre-rendered clips; it does not run the model in the browser.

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
- **Title** — a live autopilot attract loop, records line, and five choices:
  Watch, Play, Library, About, Settings.
- **Watch** — a live level select: five historical mazes, each with an animated
  in-card preview of the maze and mouse, plus the historical autopilot or the
  random walker.
- **Play** — choose a maze and drive the sandbox yourself: place the mouse,
  move partitions, set the goal, edit relay memory.
- **Run** — the simulator. X-ray is the default: the floor fades to reveal the
  X–Y gantry, electromagnet carriage, reed-switch matrix, and memory-relay
  strip. The inspector tabs hold Memory, Cutaway, Voice, and Info.
- **Pause** — Resume, Restart, Finish run, Library, Settings, Return to title.
- **Results** — steps, moves, bumps, goal entries, replay/next maze/library.
- **Library** — a cabinet mode, not an overlay: 28 sourced and illustrated cards
  across The Machine, The Strategy, The Record, The People, The Afterlife, and
  Objects & Media, including document scans, source diagrams, film frames, and
  credited images. Search and section filters. Card readers have prev/next
  paging through the current filtered view, `←`/`→` keys, swipe, a bottom rail
  of cards in view, related cards, and deep links (`#library/<card-id>`). Each
  card has a synthetic Shannon reading of its title, quote, and description;
  **Play all cards** auto-advances through the collection after a selectable
  pause. Escape/Back walks the stack:
  film/document → card → collection → title.
- **Film view** — the Bell Labs film card opens a 16:9 YouTube player inside the
  cabinet, with chapter jumps and YouTube/Archive.org fallbacks. Deep link:
  `#library/film/<card-id>/<seconds>`.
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
| `library.js` | source-card library, reader, film player, document reader |
| `data/library.json` | 28 cards, 6 sections, images, voice/film metadata |
| `data/documents.json` | document metadata, TOCs, download paths, sizes |
| `library/docs/` | generated HTML, Markdown, and reading PDFs |
| `library/downloads/` | original archival PDF scans |
| `library/audio/quotes/` | pre-rendered synthetic card voice clips |
| `audio.js` | WebAudio SFX, bell, optional music beds, persisted prefs |
| `records.js` | best learned/explore runs, solved mazes, `localStorage` |
| `input.js` | keyboard and gamepad menu focus |
| `pkg/` | committed wasm-bindgen output |
