#!/bin/sh
# Rebuilds the two rival pages against Anomaly's blood-web, at the exact commit we raced.
# Needs the Blood compiler 0.0.26 and git. Downloads blood-web into .blood-web, which git ignores.
# sh scripts/blood-web.sh          checks and builds the modules that the race uses
# sh scripts/blood-web.sh sizes    also builds the smallest version of all three, for the download table
set -eu
cd "$(dirname "$0")/.."
B=${BLOOD:-$HOME/.blood/bin/blood}; commit=84b98590412bd3a321cf437b4eb7f6838eec04ff
root=$(pwd); src=$root/.blood-web/source; work=$root/.blood-web/work; out=$root/demos/review/out
if [ ! -d "$src/.git" ]; then git init -q "$src"; git -C "$src" remote add origin https://github.com/anomalyco/blood-web; fi
git -C "$src" cat-file -e "$commit" 2>/dev/null || git -C "$src" fetch -q --depth 1 origin "$commit"
git -C "$src" checkout -q "$commit"
mkdir -p "$work"
cp -R "$src/pkg" "$work/"
cp -R demos/review/rival/. "$work/"
for f in core motion net; do cmp "$src/js/blood-$f.js" "demos/review/blood-web/blood-$f.js"; done
wasm() { "$B" build "$1" --emit cdylib --target wasm32-unknown-unknown -o "$2" ${3:-}; }
cd "$work"
"$B" test -k remembered -k "shape of the props"
wasm review_view.bw_call "$out/review_view.wasm"
wasm review_slots.bw_call "$out/review_slots.wasm"
if [ "${1:-}" = sizes ]; then
  small="--opt z --lto full"
  "$B" build review_view.bw_call --emit cdylib --target wasm32-unknown-unknown $small -o "$root/.blood-web/review_view-small.wasm"
  "$B" build review_slots.bw_call --emit cdylib --target wasm32-unknown-unknown $small -o "$root/.blood-web/review_slots-small.wasm"
  cd "$root/demos/review/blood"
  "$B" build review.root --emit cdylib --target wasm32-unknown-unknown $small -o "$root/.blood-web/review-small.wasm"
  cd "$root"
  node scripts/download.mjs   # needs `npm run build` first
fi
