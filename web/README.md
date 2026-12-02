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

Open the page and use:

- **Top / X-ray** — X-ray is the default: the floor fades to reveal the X–Y
  gantry, electromagnet carriage, reed-switch matrix, and memory-relay strip.
- **Explore** — restore memory-free exploration and auto-run.
- **Goal run** — follow the learned vector field from the start cell.
- **Step / Auto** — advance one decision or play continuously.
- **Historical / Random** — switch between the historical autopilot and a
  deterministic random baseline over open exits.
- **Reset memory** — set every relay back to East and restart exploration.

Click a cell to place the mouse there. Click a wall to toggle it. Right-click a
cell to place the goal. Click a relay-memory cell to cycle its remembered
direction; right-click cycles backwards. The **Cutaway** tab adds a side view
of the mouse/floor/carriage stack, with the relay bank, uniselector, and power
supply. The **Voice** tab plays the synthetic “Shannon reads Shannon”
reconstruction from the 1951 transcript.

Click a wall to toggle it. Right-click a cell to place the goal. The relay
memory panel shows the last-exit direction stored in each cell.
