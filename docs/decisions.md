# Decisions

Short architectural and content decisions. Change these deliberately, not by
accident.

## D1 — Rust owns the rules

The `no_std` Rust core is the only implementation of explore/goal behavior. The
WASM layer exposes it and the browser renders it. JavaScript must not grow a
parallel state machine for convenience.

The historical run uses `lib.rs` as its only implementation. The Lab may contain
extension policies with their own decision logic, but the Lab's **Historical**
preset must call `Theseus::autopilot_step` (through the `theseus-lab` wrapper)
and must never reimplement or mirror the historical strategy.

## D2 — Static GitHub Pages

The demo is a static site. There is no server, database, auth, or runtime TTS.
Generated assets are committed under `web/` and published by GitHub Actions.

## D3 — Pre-rendered synthetic voice

Chatterbox runs offline. The site only plays pre-rendered MP3s. The long 7:30
reading and the 28 card readings are clearly labeled as synthetic
reconstructions, not archival recordings. Arbitrary text-to-speech would require
a backend or a browser model and is intentionally out of scope.

## D4 — Card narration reads the whole card

A card's voice clip reads its title, source quote, and descriptive body. It is not
limited to the pull-quote sentence. The script persists metadata after each clip
so interrupted renders are recoverable.

## D5 — Library is a cabinet mode

The library is part of the shell, not a fixed web overlay/topper. The card reader
is an in-mode dialog. The back stack is `film/document → card → collection →
title`.

## D6 — Film embed with fallbacks

The Bell Labs film plays in an in-cabinet privacy-enhanced YouTube iframe, with
chapter jumps and YouTube/Archive.org fallbacks. The iframe is created only on
open and removed on close so audio cannot continue invisibly.

## D7 — Illustrated cards and visible credit

Every card has a visual. Source scans, film frames, redrawn diagrams, online
photos, and screenshots are all acceptable, but must be credited in
`imageCredit` when the source is external or derived. Third-party material keeps
its original rights.

## D8 — Game-shaped level select

Watch/Play is a live level select: each maze card previews the actual maze with a
moving mouse. It is not a radio-card form. Previews are lazy to the setup screen
and respect reduced motion.

## D9 — Asset version string

Shell CSS/JS uses a shared `?v=YYYY-MM-DD.N` query string in `web/index.html` and
`web/app.js`. Bump it for shell changes so Pages/browser caches do not serve stale
modules.

## D10 — Documents are generated from Markdown

`scripts/build_docs.py` owns document HTML, Markdown downloads, reading PDFs, and
the document manifest. Original scans are copied as downloads. Do not hand-edit
generated document HTML.

## D11 — The Lab is a separate destination with bounded perception

The Lab is its own surface, not a mode of the historical run. It gets a separate
`#lab` route and its own sixth title item ("The Workshop"); it is never merged
into the historical run, and Lab controls never appear on the historical run
screen.

Lab policies receive only a restricted `View` (current cell, heading, goal,
current-cell walls, own relay memory, turn, phase), never `&Theseus`. They cannot
read the maze, total walls, or future cells. Omniscient policies, when added, are
labeled as bounds and are never ranked with sensor-limited policies.

Lab results use a separate storage namespace from historical records. Records
must not mix.

The Lab family also includes the `#lab/pest` Pest Control arena and its
fake-points prediction game. The `pest-1` predictor is a spectator estimate: it
never receives the run seed, its odds are not presented as calibrated
probabilities, and the purse lives only in `theseus.lab.purse.v1`. The wager is
fake points, never money.

Multi-mouse runs and variable-size mazes are out of scope until a later slice;
the current Lab is single-mouse on the frozen 5×5 machine.
