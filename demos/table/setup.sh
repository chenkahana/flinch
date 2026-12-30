#!/bin/sh
# Downloads the public js-framework-benchmark at the commit we measured. git ignores the folder.
set -eu
cd "$(dirname "$0")"
commit=b1b9f732a174c03f5bc9ecc8b1aeec89ff04b144
[ -d .benchmark/.git ] || { git init -q .benchmark; git -C .benchmark remote add origin https://github.com/krausest/js-framework-benchmark; }
git -C .benchmark cat-file -e "$commit" 2>/dev/null || git -C .benchmark fetch -q --depth 1 origin "$commit"
git -C .benchmark checkout -q "$commit"
