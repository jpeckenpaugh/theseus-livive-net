# Agent handoff

This repository is a research workspace plus a static browser demo for **Theseus**,
Claude Shannon's 1950 relay-based maze-solving mouse. The browser demo is the
public artifact; the Rust core is the rules engine.

## Read this first

| Need | Document |
|---|---|
| System boundaries and code map | [`docs/architecture.md`](docs/architecture.md) |
| Content, visuals, audio, and provenance | [`docs/assets-and-provenance.md`](docs/assets-and-provenance.md) |
| Screen flow, library stack, focus, and UI rules | [`docs/ui-shell.md`](docs/ui-shell.md) |
| Local checks before handing off | [`docs/verification.md`](docs/verification.md) |
| Decisions that are easy to accidentally undo | [`docs/decisions.md`](docs/decisions.md) |
| Lab boundaries and remaining slices | [`docs/lab-plan.md`](docs/lab-plan.md) |
| Fault model, predictor, and wager | [`docs/faults-and-oracle.md`](docs/faults-and-oracle.md) |
| Source URLs, rights, and checksums | [`docs/sources/SOURCES.md`](docs/sources/SOURCES.md) |
| Front-end build and module notes | [`web/README.md`](web/README.md) |

## Non-negotiable boundaries

- **The rules live in Rust.** `lib.rs` is the `no_std` state machine;
  `crates/theseus-wasm` is the browser ABI. Do not reimplement explore/goal logic
  in JavaScript.
- **The Lab is separate and bounded.** `crates/theseus-lab` holds extension
  policies only. Its historical preset wraps `Theseus::autopilot_step`; other
  brains get a restricted `View`, never `&Theseus`. Do not merge Lab controls
  into the historical run. Pest Control (`#lab/pest`) adds the fault arena and
  fake-points forecast; its predictor never receives the run seed, and its purse
  is `theseus.lab.purse.v1`, never historical records.
- **The demo is static.** GitHub Pages serves committed files from `web/`.
  There is no runtime TTS, database, or backend.
- **Synthetic voice is labeled.** The 7:30 reading and the 28 card readings are
  reconstructions, not recordings. Keep the synthetic badges and provenance notes.
- **The library is a cabinet mode, not a web overlay.** The back stack is
  `film/document → card → collection → title`; preserve it.
- **Third-party material is not project-licensed.** Scans, film frames, online
  photos, and screenshots retain their original terms. Update credits when adding
  assets.

## Canonical commands

```sh
cargo test
cargo run --example demo
cargo run --example compare
cargo run --example sweep
cargo run --example lab          # theseus-lab preset table
cargo run --release -p theseus-lab --example train_predictor
                                  # offline: regenerate predictor_weights.rs

./scripts/build-wasm.sh          # rebuild web/pkg
./scripts/build_docs.py          # rebuild document HTML/Markdown/PDF + manifest
./scripts/serve.sh               # http://localhost:8765

/path/to/chtbx-livive-net/.venv/bin/python scripts/build_card_voice.py
```

`build_card_voice.py` needs the Chatterbox voice-clone environment, ffmpeg, and
Apple MPS (or a compatible PyTorch device). It is a long offline render, not part
of the Pages build.

## Before committing

1. Run the checks in [`docs/verification.md`](docs/verification.md).
2. Bump the `?v=YYYY-MM-DD.N` query string in `web/index.html` and the imports in
   `web/app.js` whenever CSS or JS changes.
3. Keep `web/data/library.json` synchronized with card images and audio.
4. Check `git diff --check` and confirm no generated temporary files are staged.
5. Commit only after the local browser pass. The public site is
   `https://theseus.livive.net/`.

## Current known limitation

The deterministic historical exploration strategy can enter a stable cycle for
some mazes after a learned route is walled off. The five historical layouts and
700+ random blank-memory mazes are validated; conditioned relearning is not
guaranteed. See [`README.md`](README.md) and
[`docs/corpus-notes.md`](docs/corpus-notes.md).
