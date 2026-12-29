#!/bin/sh
# Three edits that break the rules. Each must be refused by the compiler.
set -u
B=${BLOOD:-$HOME/.blood/bin/blood}; SRC=$1; ok=0
base=$(mktemp -d)
try() { # name, expected code, sed script
  d=$base/$1; mkdir -p "$d"; cp -r "$SRC"/workspace.blood "$SRC"/live "$SRC"/market "$d"/
  sed -i "$3" "$d/market/market.blood"
  out=$(cd "$d" && "$B" check 2>&1)
  if printf '%s' "$out" | grep -q "rejected $2"; then echo "refused as expected: $1 ($2)"; else echo "NOT REFUSED: $1"; printf '%s\n' "$out" | head -5; ok=1; fi
}
H='^fn row(m: Market, slot: u32, mut v: live.View) {'
try "drawing code that writes data" cannot_mutate_immutable_borrow "s|$H|&\n    m.price.set(0, 1, mut v.graph)|"
try "a read that skips tracking" sealed_field_read "s|let price = m.price.at(i, mut v)|let price = m.price.column.items[i]|"
try "a row that looks at the clock" service_wiring "s|$H|&\n    let now = std.sys.Clock.now()|"
exit $ok
