[![Livive](docs/assets/livive-banner.png)](https://www.livive.net/)

# Theseus (Mighty Mouse)

A deterministic, `no_std` Rust state machine and interactive browser simulation for **Theseus**, Claude Shannon's 1950 relay-based maze-solving mouse.

[![Theseus Live Demo](docs/assets/demos/latest/demo.gif)](https://theseus.livive.net/)

## Quickstart

```sh
cargo test                    # run workspace tests
cargo run --example demo      # five historical layouts, explore + learned run
cargo run --example sweep     # random solvable mazes from blank memory
cargo run --example compare   # historical vs. random baseline
```

### Browser Demo

`web/` is a static shell over `crates/theseus-wasm`, published to [theseus.livive.net](https://theseus.livive.net/).

```sh
./scripts/build-wasm.sh       # rebuild web/pkg (wasm-bindgen)
./scripts/serve.sh            # serve locally at http://localhost:8765
```

Or run with Docker:

```sh
docker compose -f docker/compose.yaml up --build
```

Default run settings live in [config/default.json](config/default.json).

## Workspace Structure

- `lib.rs` (`theseus-sm`): Deterministic, `no_std`, dependency-free 5x5 maze state machine (`autopilot_step` and `apply(Action)`).
- `crates/theseus-wasm`: WebAssembly bindings for the browser cabinet.
- `crates/theseus-lab`: Policy workbench, lockstep `Arena` with fault injection, and linear predictor.
- `web/`: Static game shell, Workshop, Pest Control arena, and 28-card archival Library.
- `docs/`: Detailed architecture, corpus notes, apparatus, faults, and verification docs (see [docs/README.md](docs/README.md)).

-----

[![Mapped by AI-Atlas](https://getaiatlas.com/api/badge/jpeckenpaugh/theseus-livive-net)](https://getaiatlas.com/projects/jpeckenpaugh/theseus-livive-net)
