<p align="center">
  <a href="https://www.livive.net/">
    <img src="docs/assets/livive-banner.png" alt="Livive — interactive portfolio of games, AI/ML, vision, language, and dev tools" width="100%">
  </a>
</p>

# theseus-livive-net

A deterministic, `no_std` Rust state machine for Claude Shannon's 1950
relay-based maze-solving mouse — plus an interactive X-ray browser cabinet where
you can watch it, drive it, and race policies through injected faults.

[![CI](https://github.com/jpeckenpaugh/theseus-livive-net/actions/workflows/ci.yml/badge.svg)](https://github.com/jpeckenpaugh/theseus-livive-net/actions/workflows/ci.yml)
[![Pages](https://github.com/jpeckenpaugh/theseus-livive-net/actions/workflows/pages.yml/badge.svg)](https://theseus.livive.net/)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](#license)

**▶ [Try Theseus in the browser](https://theseus.livive.net/)** — watch the
historical autopilot, drive the mouse yourself, inspect relay memory, and stress
the machine in the Workshop and Pest Control.

<p align="center">
  <a href="https://theseus.livive.net/">
    <img src="docs/assets/demos/latest/demo.gif" alt="Theseus browser cabinet demo: X-ray gantry, relay memory, maze runs, Workshop, and Pest Control fault arena" width="100%">
  </a>
</p>
<p align="center"><sub>Interactive X-ray cabinet demo · <a href="https://theseus.livive.net/">Play live</a> · <a href="https://www.livive.net/p/theseus-livive-net/">Livive project page</a></sub></p>

## What it is

- **Deterministic core.** Same `(maze, memory, actions)` → same run. `lib.rs` is
  `no_std`, allocation-free, and dependency-free: a reconfigurable 5×5 maze with
  one 2-bit last-exit direction per cell.
- **Faithful to the machine.** Implements Shannon's explore/goal strategy from
  the 1951 paper, with turn and memory behavior matched to the HNF museum replica
  and the `raigl/TheseusSimProcessing` simulator.
- **Agent-shaped, too.** `Theseus::apply(Action)` exposes the same machine to
  learned policies, alongside packed `state_key()`, observation, and action-mask
  writers.
- **Browser cabinet.** An X-ray gantry, electromagnet carriage, relay bank, and
  reed-switch matrix over five historical layouts — with a policy Workshop and a
  lockstep Pest Control fault arena.
- **Archival library.** 28 sourced cards with scans, diagrams, film frames,
  synthetic Shannon readings, and an in-app document reader.
- **Verified.** Workspace tests cover the engine, historical layouts, and
  property-based invariants; `cargo test` includes the Lab crate.

## Quick start

```sh
cargo test
cargo run --example demo      # five historical layouts, explore + learned run
cargo run --example sweep     # random solvable mazes from blank memory
cargo run --example compare   # historical vs. random baseline
```

Browser cabinet locally:

```sh
./scripts/build-wasm.sh       # rebuild web/pkg (wasm32 + wasm-bindgen 0.2.129)
./scripts/serve.sh            # http://localhost:8765
```

Or run it with Docker:

```sh
docker compose -f docker/compose.yaml up --build
```

Default run settings live in [config/default.json](config/default.json).

## Documentation

| Doc | Contents |
| --- | --- |
| [Architecture](docs/architecture.md) | Rust core, WASM bridge, Lab crate, browser shell, generated assets |
| [Apparatus](docs/apparatus.md) | physical carriage, relay bank, reed matrix, and controls |
| [UI shell](docs/ui-shell.md) | screens, routing, library back stack, focus, reduced motion |
| [Faults & oracle](docs/faults-and-oracle.md) | fault injection, Pest Control arena, predictor, and wager |
| [Lab plan](docs/lab-plan.md) | implemented policy slices and remaining work |
| [Verification](docs/verification.md) | local build, browser, data-consistency, and deployment checks |
| [Sources & rights](docs/sources/SOURCES.md) | mirrored sources, checksums, image credits, third-party terms |
| [Docs index](docs/README.md) | all research notes and handoff documentation |
| [Web notes](web/README.md) | front-end build, module map, flow, and asset versioning |

## Project layout

```
lib.rs      no_std, dependency-free Theseus state machine
crates/     theseus-wasm browser ABI and theseus-lab policy workbench
examples/   demo, sweep, and historical-vs-random comparisons
tests/      engine, historical-layout, and property-based suites
web/        static browser cabinet, library, documents, and committed WASM
docs/       architecture, apparatus, provenance, verification, and sources
config/     default maze, turn, and timeout settings
docker/     local build and serve image
scripts/    WASM build, document generation, voice rendering, local server
vendor/     pinned reference simulators and source material
```

## License

Licensed under either of [MIT](LICENSE-MIT) or
[Apache-2.0](LICENSE-APACHE), at your option.

-----

[![Mapped by AI-Atlas](https://getaiatlas.com/api/badge/jpeckenpaugh/theseus-livive-net)](https://getaiatlas.com/projects/jpeckenpaugh/theseus-livive-net)
