#!/bin/sh
# Two mistakes that the compiler should refuse and doesn't yet. Each edit compiles, and then the row
# on the page goes stale: after a change only the header runs (1 piece), not the row as well (2).
# When a gap gets closed, this script fails, and the edit moves to refusals.sh.
set -u
B=${BLOOD:-$HOME/.blood/bin/blood}; SRC=$1; bad=0
base=$(mktemp -d)
try() { # name, sed script
  d=$base/$1; mkdir -p "$d"; cp -r "$SRC"/workspace.blood "$SRC"/live "$SRC"/market "$d"/
  sed -i "$2" "$d/market/market.blood"
  if cmp -s "$SRC/market/market.blood" "$d/market/market.blood"; then echo "EDIT DID NOT APPLY: $1"; bad=1; return; fi
  if ! (cd "$d" && "$B" check >/dev/null 2>&1); then echo "NOW REFUSED: $1"; bad=1; return; fi
  if (cd "$d" && "$B" test 'market_tests.poking one of 100,000 rows draws that row and the header' 2>&1) | grep -q '^ *1 != 2'
  then echo "known gap, still open: $1"; else echo "BEHAVES DIFFERENTLY NOW: $1"; bad=1; fi
}
try "drawing code that peeks" 's|let price = m.price.at(i, mut v)|let price = m.price.peek(i, v.graph)|'
try "an event that changes plain, untracked data" 's|m.price.set(i, m.price.peek(i, g) + 100, mut g)|m.open[i] = 1|'
exit $bad
