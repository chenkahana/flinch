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

AMD EPYC 9V74 x86-64 shared cloud environment, Chromium 158.0.8127.0 (headless, Sparticuz build), Node 24.24.0, 1280×800 viewport. All entries were run in the same environment with the official Puppeteer driver, default warmups and per-operation CPU throttling. Three measured samples per CPU test, except selection (13), and one size/first-paint sample per entry. The first five displayed entries (other than blood-web) were measured in an earlier session on the same workspace and setup; blood-web was measured in a subsequent session. This was not an interleaved or dedicated-hardware run. The browser launcher required `--no-sandbox --no-zygote --disable-dev-shm-usage` and Puppeteer pipe transport for the execution environment, applied consistently to all entries; no changes to the workload or trace scoring.

Flinch and blood-web both passed the upstream keyed-identity detector for creating, removing and swapping rows. The CPU suite also checks operation outcomes. Download sizes are from the official size test, excluding shared CSS and HTTP headers. First paint is not time to interactive. The memory API was unavailable in this browser build, so no official memory result is presented. Lighthouse startup was not measured.

Scores use the official viewer's nine CPU weights and each operation's fastest median time among the six displayed entries. They are not comparable to a published score normalized across hundreds of frameworks. Red/green marks the direction of the Flinch median versus React Hooks, not statistical significance. Solid is omitted from the new table; earlier historical measurements are unchanged. Rankings are preliminary. For a publication-quality result use the default 15 CPU samples (plus the extra selection samples), repeat startup, and run a dedicated machine with desktop Chrome.

[Raw per-run data](../results/js-framework-benchmark-2026-12-30.json) contains the official JSON values, including script and paint breakdowns. The repository's `npm run docs` generates the table and `npm run check` verifies it.

## Reproduce

From the repository root, with Blood 0.0.26, Clang 19 and wasm-ld installed, and clean checkouts of the pinned benchmark and blood-web revisions:

```sh
FLINCH="$(pwd)"
BENCH=/absolute/path/to/js-framework-benchmark
BLOOD_WEB=/absolute/path/to/blood-web
ADAPTER="$FLINCH/demos/table/public-benchmark"

# Build the current compiler example. Copy its output and the mounting shell.
(cd examples/table && node ../../compiler/cli.mjs build)
mkdir -p "$BENCH/frameworks/keyed/flinch"
cp examples/table/dist/{app.js,app.wasm,flinch.js} "$BENCH/frameworks/keyed/flinch/"
cp "$ADAPTER/flinch.html" "$BENCH/frameworks/keyed/flinch/index.html"

# Add the benchmark adapter to the pinned blood-web workspace.
mkdir -p "$BLOOD_WEB/examples/js-framework-benchmark"
cp "$ADAPTER/"{table.blood,package.blood} "$BLOOD_WEB/examples/js-framework-benchmark/"
# Add "examples/js-framework-benchmark" to the members list in blood-web/workspace.blood.
mkdir -p "$BENCH/frameworks/keyed/blood-web"
(cd "$BLOOD_WEB" && blood build table_bench.bw_call --emit cdylib --target wasm32-unknown-unknown --opt z --lto full -o "$BENCH/frameworks/keyed/blood-web/table.wasm")
cp "$BLOOD_WEB/js/blood-boot.min.js" "$BENCH/frameworks/keyed/blood-web/"
cp "$ADAPTER/blood-web.html" "$BENCH/frameworks/keyed/blood-web/index.html"
```

Add each entry's `package.json` and lockfile to the respective benchmark folder; the archived package files in this directory are named with the framework prefix. Install the upstream server/driver and build the other keyed entries per its README, then start the upstream server on port 8080. Run from `webdriver-ts`:

```sh
npm run isKeyed -- --headless --chromeBinary /path/to/chromium --framework keyed/flinch keyed/blood-web
npm run bench -- --headless --chromeBinary /path/to/chromium --framework keyed/flinch keyed/blood-web keyed/vanillajs keyed/react-hooks keyed/svelte keyed/vue --benchmark 01_ 02_ 03_ 04_ 05_ 06_ 07_ 08_ 09_ --count 3
npm run bench -- --headless --chromeBinary /path/to/chromium --framework keyed/flinch keyed/blood-web keyed/vanillajs keyed/react-hooks keyed/svelte keyed/vue --benchmark 40_ --count 1
```

Use an ordinary supported Chrome install on an unrestricted dedicated test machine for new publication-quality runs; do not change the upstream scoring logic.
