#!/bin/sh
# Builds the apps that AIs wrote in Flinch and puts each through its test. Needs Blood and `npm ci`.
set -eu
cd "$(dirname "$0")"
for app in todo table board thread; do
  (cd "flinch/$app" && node ../../../../compiler/cli.mjs build >/dev/null)
  printf '%s: ' "$app"; node --no-warnings "tests/$app.mjs" "$(pwd)/flinch/$app" | tail -1
done
