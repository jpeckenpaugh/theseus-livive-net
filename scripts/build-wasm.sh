#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

cargo build --release -p theseus-wasm --target wasm32-unknown-unknown
mkdir -p web/pkg
wasm-bindgen \
  --target web \
  --out-dir web/pkg \
  target/wasm32-unknown-unknown/release/theseus_wasm.wasm

echo "built web/pkg"
