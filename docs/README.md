# Project documentation

This folder contains research notes and durable handoff documentation. Start with
[`../AGENTS.md`](../AGENTS.md) if you are an agent picking up the repository.

## Handoff and engineering

- [`architecture.md`](architecture.md) — Rust core, WASM bridge, Lab crate,
  browser shell, library controller, and generated assets.
- [`assets-and-provenance.md`](assets-and-provenance.md) — card visuals, documents,
  audio, film metadata, regeneration commands, credits, and rights.
- [`ui-shell.md`](ui-shell.md) — screens, routing, the library back stack, focus,
  reduced motion, and asset versioning.
- [`verification.md`](verification.md) — local build and browser checks.
- [`decisions.md`](decisions.md) — architectural and content decisions that should
  not be silently reversed.

## Lab work

- [`lab-plan.md`](lab-plan.md) — the Lab design. Slice 1 (the `theseus-lab` crate
  and its boundaries), slice 2 (the Workshop), and the fault/arena scaffold are
  implemented; custom knobs, multi-mouse, and variable-size mazes remain proposed.
- [`faults-and-oracle.md`](faults-and-oracle.md) — fault injection (mechanical,
  magnetic, EM, instability) and the Pest Control arena. The fault/arena scaffold
  is implemented; the predictor/odds layer and betting remain deferred.

## Research

- [`apparatus.md`](apparatus.md) — the physical carriage, relay bank, reed matrix,
  and controls.
- [`references.md`](references.md) — codebases, primary sources, replicas, and the
  historical specification.
- [`corpus-notes.md`](corpus-notes.md) — reference-code lineage and Rust/WASM
  architecture notes.
- [`sources/SOURCES.md`](sources/SOURCES.md) — mirrored-source URLs, checksums,
  image credits, and third-party rights.
- [`sources/transcripts/README.md`](sources/transcripts/README.md) — verified
  transcript methodology.
- [`sources/transcripts/audio/README.md`](sources/transcripts/audio/README.md) —
  synthetic voice settings, text, source reference, and ethical note.
