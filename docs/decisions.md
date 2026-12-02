# Decisions

Short architectural and content decisions. Change these deliberately, not by
accident.

## D1 — Rust owns the rules

The `no_std` Rust core is the only implementation of explore/goal behavior. The
WASM layer exposes it and the browser renders it. JavaScript must not grow a
parallel state machine for convenience.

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
