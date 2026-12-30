# The public benchmark's table

The first two demos are pages we chose. This one isn't: it is the table that [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark) asks every framework to build, raced against entries from that project.

**In short:** Flinch does less work of its own than Solid, Svelte, Vue and React here. Plain JavaScript does less than Flinch. These earlier stand-in-document numbers do not measure browser layout or paint. A later [real-browser comparison](public-benchmark/README.md) uses the compiler-based example in `examples/table`, rather than the frozen demo below.

## What this test found in Flinch

| | Before | After |
|---|---|---|
| Rows moved when two rows swap | 997 | 2 |
| Steps to clear or replace 1,000 rows | 1,000 removals | 1 |
| A list that grows, shrinks and changes order, with one item chosen | couldn't be written | `blood/live/items.blood` |
| A table row as a template | came out broken, because it was read inside a `<div>` | works |

React moves 997 rows on a swap too. The fixes are in the core, which this demo keeps its own copy of (`blood/live`), and in `src/host.js`.

## The framework's own work

Milliseconds, medians of five fresh processes, Node 22, on a stand-in document (`bench/dom.mjs`): no style, layout or painting. "Score" is the public test's weighted average over all nine actions, where 1.00 means best at everything. Lower is better.

| | Create 1,000 rows | Replace them | Create 10,000 | Clear 1,000 | Score, Node | Score, Bun |
|---|---|---|---|---|---|---|
| Plain JavaScript | 0.61 | 0.67 | 6.0 | 0.09 | 1.23 | 1.26 |
| **Flinch** | 0.88 | 1.00 | 9.5 | 0.16 | 1.42 | 1.24 |
| alien-signals, page updated by hand | 0.88 | 0.88 | 15.4 | 0.09 | 1.51 | 1.40 |
| Flinch before the fixes | 1.05 | 1.23 | 11.7 | 0.20 | 1.63 | 1.45 |
| Rust, page updated by hand | 2.22 | 2.26 | 28.8 | 0.13 | 2.18 | 1.53 |
| Inferno | 1.57 | 1.90 | 23.4 | 0.43 | 2.76 | 2.66 |
| Vue Vapor | 1.73 | 2.40 | 29.0 | 0.31 | 3.16 | 2.25 |
| Solid | 1.57 | 2.33 | 28.1 | 0.61 | 3.37 | 2.69 |
| Svelte | 1.85 | 2.53 | 29.4 | 0.73 | 4.10 | 2.66 |
| blockdom | 2.76 | 2.98 | 29.2 | 0.14 | 4.48 | 2.32 |
| React | 5.95 | 11.86 | 364 | 7.13 | 17.23 | 10.60 |

Bun runs Safari's JavaScript engine. All raw runs are in `results`.

**How far to trust it.** The order isn't the public one everywhere. In the published Chrome results blockdom beats Solid, and here it loses, so the stand-in document flatters some entries and hurts others. And in Chrome most of the time isn't the framework's: for 1,000 new rows, plain JavaScript spends 1.6 ms of 19.9 in script and Solid 2.6 of 21.1.

The public table's two top entries, `re` and `thane`, weren't run. There they finish within 0.01 of plain JavaScript.

## The code review page, with two more rivals

`review/plain.js` and `review/solid.jsx` build the page from `demos/review`. All 14,894 rows, same lab, five processes.

| | First opening, ms (range) | Opening again | Memory, MB |
|---|---|---|---|
| Plain JavaScript | 89 (83 to 92) | 63 | 55 |
| Flinch | 136 (135 to 137) | 98 | 76 |
| Solid | 182 (178 to 188) | 181 | 115 |
| React, GitHub's rewrite | 229 (226 to 230) | 203 | 131 |
| blood-web, by hand | 237 (236 to 242) | 189 | 82 |

## What favoured Flinch in the earlier races

- They never included plain JavaScript or Solid. Plain JavaScript opens the page sooner than Flinch does.
- It's one page, chosen because it is huge, with every row on it.
- The compiled module is loaded and compiled before the clock starts. So is every rival's script, but Flinch's download is bigger: 26 KB here, against 6 for Solid and 1.4 for plain JavaScript (Brotli).
- On the phone, opening was measured three times for each version, on one phone.

## Run it

    npm install && npm run setup && npm run build && npm test
    node bench/run-all.mjs /tmp/node.jsonl node 5 vanillajs solid flinch-fixed && node bench/summary.mjs /tmp/node.jsonl

`npm test` applies the public test's own checks for a valid keyed entry, in jsdom, plus random actions compared with a model.

For the real test, in Chrome: `node public-entry.mjs`, copy `dist/public/flinch` into `frameworks/keyed` of the benchmark, and follow its README. That command builds this frozen demo. The [real-browser run](public-benchmark/README.md) instead builds the current compiler-based example.
