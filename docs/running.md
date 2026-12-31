# Running it

## What's where

| Folder | What's in it |
|---|---|
| `core/live` | The framework: the current core, and its tests |
| `examples/prices` | The example from the README, with its test |
| `examples/table` | The usual public table, written the newer way |
| `examples/editing` | A list with rows that are edited in place, each with state of its own |
| `compiler` | The newer way: the translator from `.flinch` to Blood, the `flinch` command, the browser side and the tests |
| `demos/ai` | The apps that AIs wrote, their instructions and their tests |
| `demos/market` | Round 1, the price list. `blood` has the page and the first version of the core, `src` has the rivals |
| `demos/review` | Round 2, the code review. `blood` has the page and its version of the core, `src` has the rivals, `data/diff.json` is the pull request |
| `demos/review/rival`, `demos/review/blood-web` | The two pages built on blood-web, and Anomaly's browser code that they run on |
| `demos/*/page` | The demo page that races the versions in your own browser |
| `demos/*/results` | Every raw result |
| `demos/*/out` | The compiled Blood modules, so you can run everything without the Blood compiler |
| `charts` | The pictures, and the script that draws them |
| `scripts` | Building, testing, and filling the documents from the results |

## Without Blood

You need Node 22.

    npm ci
    npm run build     # bundles every version and both demo pages
    npm test          # about three and a half minutes

`npm test` checks that every version shows the same page after random clicks, that both demo pages run without errors, that the cursor lands in the comment box, and that the race's clock is fair.

## With Blood

You need Blood 0.0.26, from [its installer](https://github.com/anomalyco/blood/blob/main/tools/install/install.sh), plus `clang` and `wasm-ld`.

    npm run blood

This runs the core's tests, checks that the compiler refuses the three bad edits, shows the two known gaps, tests the newer way with everything it has, and compiles both modules again. If your compiler isn't in `~/.blood/bin`, set `BLOOD=/path/to/blood`.

## The blood-web pages

    sh scripts/blood-web.sh

This downloads blood-web at the commit we raced, runs the tests of our page, and compiles both rival modules again. Add `sizes` to measure the download sizes too, after `npm run build`.

## Race it in your browser

After `npm run build`:

    python3 -m http.server -d demos/review/page     # or demos/market/page

Open http://localhost:8000 and press **Run the race**, then leave the page open until it's done.

## The public benchmark

    node demos/table/public-benchmark/run.mjs

This runs js-framework-benchmark in your Chrome, with Solid, Svelte, Vue, React, blood-web and plain JavaScript next to Flinch. [What it does](../demos/table/public-benchmark/README.md).

## Measure it again

Each command writes a new file, so the published results stay as they are. Close other programs first.

    cd demos/market && node bench/run-all.mjs /tmp/market.jsonl node thin 100000 30 5
    cd demos/review && node bench/run-all.mjs /tmp/review.jsonl node all 5 react-old react-new blood blood-web-view blood-web-slots

For the growth table, `node bench/sizes.mjs FOLDER` makes the smaller and larger reviews, and `node bench/run-one.mjs NAME all FILE` measures one of them.

## Add a phone run

Open `demos/review/page` on the phone, press **Run the race**, then **Copy results**. Save what it copied in `demos/review/results`, name that file in `scripts/numbers.mjs` in place of the last run, and run `npm run docs`. The tables fill themselves. The race on the page starts with a quarter of the review, and takes about three minutes.

If some steps look oddly slow, `cd demos/review` first:

    node bench/slow-draws.mjs FILE              # the run's steps in the order they happened, and which were slow
    node test/after-shown.mjs                   # what each version leaves to run after a change
    node --expose-gc bench/long.mjs blood       # 20,000 drags in a row: speed and memory
    node bench/pairs.mjs FILE                   # the versions on the same line in the same round
    node test/race-order.mjs                    # what each version changes, in the race's own order

## Charts and documents

    npm run docs      # draws the charts and fills the tables from the raw results
    npm run check     # fails if a table, a chart's text or a README number differs from the results

To change the name, edit `NAME` in `charts/draw.mjs`, run `npm run docs`, and replace it in the documents' text.
