# Real-browser JS Framework Benchmark

The README table comes from the [official benchmark](https://github.com/krausest/js-framework-benchmark), not the stand-in DOM test in the parent directory. It uses the current `examples/table/src/app.flinch` compiler example, not the frozen `demos/table` runtime.

## Revisions

- Flinch: [2c47cbe](https://github.com/chenkahana/flinch/commit/2c47cbead79fe5f98aee2dc62225e87477fd532b)
- JS Framework Benchmark: [b1b9f73](https://github.com/krausest/js-framework-benchmark/commit/b1b9f732a174c03f5bc9ecc8b1aeec89ff04b144)
- blood-web: [7455e0e](https://github.com/anomalyco/blood-web/commit/7455e0ebf55a8fe4691380ed100dc1eef2054687), standard `View` renderer using `View.memo` for keyed rows, with the revision tracking label updates and selection.
- Blood compiler: 0.0.26, Clang/LLD 19.1.7.
- React Hooks 19.2.0, Svelte 5.42.1, Vue 3.5.39 and the vanilla JS entry from the pinned official benchmark.

Anomaly's [Blood repository](https://github.com/anomalyco/blood) includes a native GPU UI framework and its canvas-backed `ui.web` browser adapter. Those do not render the DOM table that this test requires. Its separate [blood-web](https://github.com/anomalyco/blood-web) framework does. This result is for its conventional memoized DOM renderer, not its lower-level `web.slots` API.

## Method

AMD EPYC 9V74 x86-64 shared cloud environment, Chromium 158.0.8127.0 (headless, Sparticuz build), Node 24.24.0, 1280×800 viewport. All entries were run in the same environment with the official Puppeteer driver, default warmups and per-operation CPU throttling. Three measured samples per CPU test, except selection (13), and one size/first-paint sample per entry. Flinch, React Hooks and vanilla JS were measured in an earlier session on the same workspace and setup; blood-web was measured in a subsequent session. This was not an interleaved or dedicated-hardware run. The browser launcher required `--no-sandbox --no-zygote --disable-dev-shm-usage` and Puppeteer pipe transport for the execution environment, applied consistently to all entries; no changes to the workload or trace scoring.

Flinch and blood-web both passed the upstream keyed-identity detector for creating, removing and swapping rows. The CPU suite also checks operation outcomes. Download sizes are from the official size test, excluding shared CSS and HTTP headers. First paint is not time to interactive. The memory API was unavailable in this browser build, so no official memory result is presented. Lighthouse startup was not measured.

Scores use the official viewer's nine CPU weights and each operation's fastest median time among the displayed entries. They are not comparable to a published score normalized across hundreds of frameworks. Green cell backgrounds mark the lowest value among the frameworks. Vanilla JS contributes to score normalization but is excluded from highlighting. Solid is not in this run; the command below includes it. Rankings are preliminary. For a publication-quality result use the default 15 CPU samples (plus the extra selection samples), repeat startup, and run a dedicated machine with desktop Chrome.

[Raw per-run data](../results/js-framework-benchmark-2026-12-30.json) contains the official JSON values, including script and paint breakdowns. The repository's `npm run docs` generates the table and `npm run check` verifies it.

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
