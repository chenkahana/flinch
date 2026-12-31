#!/bin/sh
# Needs the Blood compiler 0.0.26. Runs the core's tests, checks that the compiler refuses the
# three bad edits, shows the two known gaps, tests the newer way of writing a page, and rebuilds the two WebAssembly modules that the pages load.
set -eu
cd "$(dirname "$0")/.."
B=${BLOOD:-$HOME/.blood/bin/blood}
wasm() { "$B" build "$1" --emit cdylib --target wasm32-unknown-unknown -o "$2"; }
"$B" test
for t in guide features lists own mistakes page short; do BLOOD="$B" node --no-warnings "compiler/test/$t.mjs"; done
BLOOD="$B" sh demos/ai/check.sh
cd demos/review/blood
wasm review.root ../out/review.wasm
cd ../../market/blood
"$B" test
BLOOD="$B" sh refusals.sh .
BLOOD="$B" sh gaps.sh .
wasm market.root ../out/market.wasm
