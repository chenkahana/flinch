# The public benchmark

The table in the README is the [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark), run in a real Chrome with its own driver, workload, CPU throttling and scoring, all unchanged. The app is [`examples/table`](../../../examples/table/src/app.flinch), on the current compiler and core. The other demo in the folder above, `demos/table`, measures without a browser.

## The numbers

Milliseconds, and lower is better. The lowest framework wins a row and the highest loses it.

<!-- table:public-benchmark-text -->
|  | Flinch | Solid | Svelte | Vue | React | blood-web | Vanilla JS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Create 1,000 rows | **47.7** (winner) | 47.8 (tied) | 49.3 | 53.8 | 55.7 (loser) | 53.2 | 44.9 |
| Replace 1,000 rows | **49.5** (winner) | 53.2 | 57.0 | 59.7 | 64.7 (loser) | 59.8 | 47.8 |
| Update every 10th row | 29.4 (tied) | **28.0** (winner) | 28.4 (tied) | 32.5 | 37.8 (loser) | 31.9 | 24.7 |
| Select a row | **6.2** (winner) | 7.5 | 10.4 | 8.1 | 11.8 (loser) | 7.8 | 6.0 |
| Swap two rows | **32.2** (winner) | 34.7 | 37.2 | 37.2 | 223.3 (loser) | 33.7 (tied) | 31.2 |
| Remove a row | **24.0** (winner) | 24.5 (tied) | 24.5 (tied) | 30.9 (loser) | 27.5 | 25.1 (tied) | 24.0 |
| Create 10,000 rows | **535.3** (winner) | 549.2 | 560.7 | 600.3 | 698.2 (loser) | 583.0 | 499.4 |
| Append 1,000 rows | **54.5** (winner) | 56.8 | 56.6 | 61.8 | 65.2 (loser) | 63.9 | 52.7 |
| Clear all rows | **19.1** (winner) | 21.8 | 22.5 | 28.5 | 36.5 (loser) | 25.1 | 17.8 |
| Overall score | **1.06** (winner) | 1.11 | 1.15 | 1.27 | 1.48 (loser) | 1.21 | 1.00 |
| First paint | **66.6** (winner) | 70.8 (tied) | 84.2 | 145.1 | 316.3 (loser) | 235.3 | 70.8 |
| Download, KB | 22.4 | **4.5** (winner) | 9.7 | 23.3 | 51.4 (loser) | 42.8 | 2.5 |
| Uncompressed, KB | 61.1 | **11.5** (winner) | 26.6 | 64.3 | 190.3 (loser) | 122.6 | 11.3 |
<!-- end -->

## What ran

| | Version |
|---|---|
| Benchmark | [b1b9f73](https://github.com/krausest/js-framework-benchmark/commit/b1b9f732a174c03f5bc9ecc8b1aeec89ff04b144), with its own keyed entries for Solid, Svelte, Vue, React Hooks and vanilla JS |
| blood-web | [7455e0e](https://github.com/anomalyco/blood-web/commit/7455e0ebf55a8fe4691380ed100dc1eef2054687), its `View` renderer with `View.memo` for the rows, in [`table.blood`](table.blood) |
| Blood | 0.0.26 |
| Browser | Chrome 159, headless, on six of GitHub's Linux machines |

Flinch passes the benchmark's own check that rows keep their elements.

## How to read it

- **Samples.** Every machine ran three rounds. In a round each framework ran three times per operation, more for selection, right after one another, and every other round went backwards. So a cell stands for at least 54 samples. It's the median on each machine, then the mean of the six.
- **Ties.** Machines and moments differ, so two frameworks are compared only within a round. They tie when the difference is smaller than two standard errors.
- **What the time is.** From the click until the next frame is drawn. On these pages most of it is the browser's styles and layout, which every framework waits for. The script is 4 to 15% of Flinch's time, except when it clears the table.
- **Overall score.** The nine operations with the benchmark's own weights, over the entries in the table; 1 would be the fastest in each. Don't compare it with a score from its website.
- **Sizes** leave out the shared style sheet. **First paint** is when anything shows, not when the app reacts. Flinch's build puts the first page into the HTML, and so does the vanilla JS entry by hand. The other entries draw it with their script.

[Raw data](../results/js-framework-benchmark-2026-12-31.json), with script and paint apart, and the Flinch from before these changes as `flinch-before`. `npm run docs` writes the table from it. An [earlier short run](../results/js-framework-benchmark-2026-12-30.json) on one machine is kept too.

## Reproduce

With Chrome, Node 22, git and Blood 0.0.26, from the repository root:

```sh
npm ci
node demos/table/public-benchmark/run.mjs
```

It clones the pinned benchmark and blood-web into `.benchmark` (git ignores it), builds Flinch, Solid, Svelte, Vue, React Hooks, blood-web and vanilla JS, and runs them with the official driver: its workload, its CPU throttling and its scoring, unchanged. Each round runs every entry once per operation, next to each other, and every other round goes backwards, so a machine that slows down slows them all.

```sh
# Two versions of Flinch next to each other, and only the rivals you name.
node demos/table/public-benchmark/run.mjs --before main --only solid,svelte --rounds 10
```

It prints the medians and writes every sample to `.benchmark/results.json`, or to the file you name with `--out`. The file also splits each time into style, layout, paint and garbage collection, read from the same traces, to show where a slow operation spends its time.

On GitHub, the [benchmark workflow](../../../.github/workflows/benchmark.yml) does the same on six machines: start it by hand, or put the label `benchmark` on a pull request to compare it with `main`. Compare frameworks within one machine, since the machines differ.
