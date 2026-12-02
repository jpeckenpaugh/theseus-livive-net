# Theseus browser demo

Static renderer over `crates/theseus-wasm`, which wraps the `no_std` core in
`lib.rs`. The rules live in Rust; `app.js` only draws and dispatches events.

## Build

Requirements: `wasm32-unknown-unknown` target and `wasm-bindgen-cli` 0.2.129.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.129   # if not already installed
./scripts/build-wasm.sh
```

The generated files land in `web/pkg/` and are committed so the demo works
without a Rust toolchain.

## Run

```sh
./scripts/serve.sh          # http://localhost:8765
```

Open the page and use:

- **Explore** — restore memory-free exploration and auto-run.
- **Goal run** — follow the learned vector field from the start cell.
- **Step / Auto** — advance one decision or play continuously.
- **Policy** — switch between the historical autopilot and a deterministic
  random baseline over open exits.
- **Reset memory** — set every relay back to East and restart exploration.
- **View → X-ray** — fade the floor and reveal the under-table machinery: the
  X–Y gantry, electromagnet carriage, reed-switch matrix, and memory-relay
  strip. The “Under the table” panel adds a side cutaway of the
  mouse/floor/carriage stack, with the relay bank, uniselector, and power
  supply.

Click a wall to toggle it. Right-click a cell to place the goal. The relay
memory panel shows the last-exit direction stored in each cell.
