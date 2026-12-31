<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" width="280" alt="Flinch">
  </picture>
</p>

<p align="center"><b>A UI framework where a change runs only the components that read it.<br>No virtual DOM, no <code>memo</code>, no dependency arrays.</b></p>

<p align="center">
  <a href="https://github.com/chenkahana/flinch/actions/workflows/test.yml"><img src="https://github.com/chenkahana/flinch/actions/workflows/test.yml/badge.svg?branch=main" alt="tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ec4647" alt="MIT licence"></a>
  <a href="https://github.com/anomalyco/blood"><img src="https://img.shields.io/badge/blood-0.0.26-6a4ce2" alt="Blood 0.0.26"></a>
</p>

<p align="center">
  <a href="GUIDE.md">Guide</a> ·
  <a href="#benchmark">Benchmark</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="docs/how-it-works.md">How it works</a> ·
  <a href="examples">Examples</a>
</p>

Flinch is written in [Blood](https://github.com/anomalyco/blood) and compiles to WebAssembly. A whole app looks like this:

```rust
struct Todo { id: u32, title: str, done: bool }

state {
    todos: Vec<Todo> = []
    draft: str = ""
}

fn add() {
    state.todos.push(Todo { id: state.todos.len().to_u32(), title: state.draft, done: false })
    state.draft = ""
}

component App() {
    <main>
        <form onsubmit={add()}><input bind={state.draft} /></form>
        <ul>{for t in state.todos { <Item key={t.id} todo={t} /> }}</ul>
        <Left />
    </main>
}

component Item(todo: Todo) {
    <li class={if todo.done { "done" }}>
        <input type="checkbox" bind={todo.done} /> {todo.title}
    </li>
}

component Left() {
    <p>{state.todos.count { t => !t.done }} left</p>
}
```

Tick one todo out of 1,000 and two components run: that `Item` and `Left`. Flinch knows which component read which value, so it never looks at the other 999 rows.

> [!WARNING]
> Experimental, on a pre-alpha language. The API will change.

## Benchmark

[js-framework-benchmark](https://github.com/krausest/js-framework-benchmark) in Chrome, on six machines. Lower is better.

<!-- table:public-benchmark -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="charts/public-benchmark-dark.svg">
  <img src="charts/public-benchmark-light.svg" width="860" alt="js-framework-benchmark: Flinch, Solid, Svelte, Vue, React, blood-web, Vanilla JS. The winner of each row is green and the loser is red, with Vanilla JS for reference. Flinch wins 10 of 13 rows and loses none. The numbers as text are on the page linked below.">
</picture>
<!-- end -->

[How it's measured, the raw data, and the command to run it yourself](demos/table/public-benchmark/README.md)

## Getting started

You need Node 22 and [Blood](https://github.com/anomalyco/blood) 0.0.26, with `clang` and `wasm-ld`. Flinch isn't on npm yet, so it runs from a clone:

```sh
git clone https://github.com/chenkahana/flinch
cd flinch && npm ci
node compiler/cli.mjs new my-app
cd my-app && node ../compiler/cli.mjs dev   # http://localhost:5173
```

[The guide](GUIDE.md) is one page with everything you need to write an app. `flinch new` also puts it in your app as `AGENTS.md`, for your AI.

## How it works

<div align="center">

<!-- chart:graph -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="charts/graph-dark.svg">
  <img src="charts/graph-light.svg" width="560" alt="A graph in three columns: state, components and page. Prices 2 to 6 each link to one row component, and each row to one element. Price 4 is written, from 1250 to 1350, and only its link, row 4 and its element are highlighted. The other rows are untouched.">
</picture>
<!-- end -->

</div>

1. **Reading is subscribing.** While a component runs, every value it reads gets a link to it. The links are rebuilt on each run, so there is nothing to declare or clean up.
2. **A write follows the links.** It queues the components that read the value. Nothing walks the tree to find them.
3. **Only what differs reaches the page.** A component fills the slots of a cloned template, and all the edits of an event cross from WebAssembly to JavaScript in one batch.
4. **The compiler holds the rules.** Changing state while drawing isn't a lint warning. It doesn't compile.

[Read on](docs/how-it-works.md), or see it [next to React, Solid and blood-web](docs/compare.md).

## Status

| Works today | Not built yet |
|---|---|
| Components, shared state, and state of a component's own | Server rendering |
| Keyed lists, events, and `bind` for inputs | Routing |
| The first page as HTML, written by the build | Data loading |
| `flinch new`, `dev`, `check`, `test` and `build` | Animation |

## Docs

- [Guide](GUIDE.md): write an app
- [How it works](docs/how-it-works.md): the core, and what each choice costs
- [Next to other frameworks](docs/compare.md): React, Solid and blood-web
- [Results](docs/results.md): every measurement, and where Flinch loses
- [Writing it with an AI](docs/ai.md): how that was tested
- [Running it](docs/running.md): build, test, and a map of the folders

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) says what helps and what a change needs.

## License

[MIT](LICENSE). The test data and the bundled rivals keep [their own licences](THIRD-PARTY-NOTICES.md).
