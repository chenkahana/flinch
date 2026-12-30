#!/bin/sh
# Every version must show the same page after every action, both demo pages must run without
# errors, and the race's clock must be fair. Needs `npm run build` first.
set -u
cd "$(dirname "$0")/.."
logs=$(mktemp -d); bad=0
run() { name=$1; dir=$2; shift 2; ( cd "demos/$dir" && node "$@" > "$logs/$name" 2>&1; echo $? > "$logs/$name.exit" ) & }
run core-host ../core test/host.mjs
run market-same-page market test/same.mjs
run market-demo-page market test/page.mjs
run review-same-page review test/same.mjs
run review-demo-page review test/page.mjs
run review-cursor review test/focus.mjs
wait
# On its own, because a busy machine delays the simulated browser's frames and spoils the check.
run review-fair-clock review test/clock.mjs page/index.html page/versions.js
wait
for f in "$logs"/*.exit; do
  name=$(basename "$f" .exit)
  if [ "$(cat "$f")" = 0 ]; then echo "ok   $name"; else echo "FAIL $name"; tail -20 "$logs/$name"; bad=1; fi
done
grep -h 'comparisons)' "$logs"/*same-page
grep -h 'charged in total' "$logs"/*clock
if ! grep -q 'charged in total: 0$' "$logs/review-fair-clock"; then echo "FAIL the clock charged a version for a drawing"; bad=1; fi
exit $bad
