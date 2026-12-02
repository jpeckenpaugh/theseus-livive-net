# Theseus (Mighty Mouse)

A research workspace and simulation project for **Theseus**, Claude Shannon's
1950 relay-based maze-solving mouse — later nicknamed "Mighty Mouse."

## Layout

```
docs/
  references.md          Survey of codebases, demos, replicas, primary sources
  sources/               Mirrored papers, film, articles, and scans
    SOURCES.md           Provenance, original URLs, checksums
vendor/
  TheseusSimProcessing/  Processing/Java 2D simulator (raigl) — best algorithm base
  TheseusSoftware/       HNF museum replica firmware (raigl) — behavioral reference
  mines-sm/              Single-file no_std Rust state machine — closest code template
  cc-livive-net/         Rust no_std state-machine + WASM reference architecture
```

## Submodules

```sh
git submodule update --init --recursive
```

| Path | Upstream |
|---|---|
| `vendor/TheseusSimProcessing` | https://github.com/raigl/TheseusSimProcessing |
| `vendor/TheseusSoftware` | https://github.com/raigl/TheseusSoftware |
| `vendor/mines-sm` | git@github.com:jpeckenpaugh/mines-sm.git |
| `vendor/cc-livive-net` | git@github.com:jpeckenpaugh/cc-livive-net.git |

`vendor/mines-sm` (crate `mine-sm`) is the closest template for our core: a
388-line, dependency-free `#![no_std]` state machine with a `u64` bitboard,
`[f32; 64]` observation/action-mask ABI, deterministic SplitMix64, and golden /
exhaustive test fixtures.

`vendor/cc-livive-net` is an unrelated project (a deterministic 3x3 cube state
machine) included as an architectural reference for scaling the same pattern to
a Cargo workspace with a WASM front end. See `docs/corpus-notes.md`.

## Plan

1. Model the 5x5 reconfigurable maze and per-cell exit-direction memory.
2. Implement the explore / goal state machine from Shannon's 1951 paper and the
   HNF firmware.
3. Expose deterministic stepping (observation, action mask, reset) for RL and
   for a browser demo.
4. Validate against the historical maze layouts in
   `vendor/TheseusSimProcessing/Theseus/*.maze`.

See `docs/references.md` for the simulation specification and source ranking.
