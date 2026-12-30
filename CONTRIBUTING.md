# Contributing

Flinch is an experiment, so small and focused changes are the easiest to take in. For anything bigger, open an issue first.

## Set up

You need Node 22, and Blood 0.0.26 with `clang` and `wasm-ld` if you touch `.blood` files. [Running it](docs/running.md) has a map of the folders.

```sh
npm ci
npm run build
npm test          # every version of each demo shows the same page
npm run blood     # the core's tests, the compiler's refusals, and the compiled modules
npm run check     # the documents match the raw results
```

## What a change needs

- **Core (`core/live`):** a test in `live_tests.blood` that fails without the change.
- **A number in the documents:** it has to come from a raw file in `demos/*/results`. Run `npm run docs` and the tables and charts follow.
- **A demo:** its measured version stays as it is. Each demo keeps its own copy of the core, so that its results can be repeated.

Every pull request runs the tests and needs a review from the code owner.

## Good places to start

- The two mistakes that [the compiler doesn't catch yet](docs/how-it-works.md#what-it-doesnt-refuse-yet).
- A run of [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark) in a real browser, with the entry in `demos/table`.
