# The public benchmark

The table in the README is the [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark), run in a real Chrome with its own driver, workload, CPU throttling and scoring, all unchanged. The app is [`examples/table`](../../../examples/table/src/app.flinch), on the current compiler and core. The other demo in the folder above, `demos/table`, measures without a browser.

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
- **Score.** The benchmark's own weights, over the entries in the table. Don't compare it with a score from its website.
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
