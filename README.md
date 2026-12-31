<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" width="280" alt="Flinch">
  </picture>
</p>

<p align="center"><b>A UI framework without a virtual DOM.<br>Writing a value re-runs the components that read it. Their children stay put.</b></p>

<p align="center">
  <a href="https://github.com/chenkahana/flinch/actions/workflows/test.yml"><img src="https://github.com/chenkahana/flinch/actions/workflows/test.yml/badge.svg?branch=main" alt="tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ec4647" alt="MIT licence"></a>
  <a href="https://github.com/anomalyco/blood"><img src="https://img.shields.io/badge/blood-0.0.26-6a4ce2" alt="Blood 0.0.26"></a>
</p>

<p align="center">
  <a href="#how-it-works">How it works</a> ·
  <a href="#what-that-buys">What that buys</a> ·
  <a href="#next-to-react-and-blood-web">Next to React</a> ·
  <a href="#numbers">Numbers</a> ·
  <a href="#write-an-app">Write an app</a> ·
  <a href="#try-it">Try it</a>
</p>

> [!WARNING]
> Experimental, on a pre-alpha language. The API will change.

Flinch is written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly.

- **Reading is subscribing.** No dependency arrays, no `memo`, no selectors.
- **Updates follow the change, not the tree.** One value out of 1,000 changes, one row runs.
- **No virtual DOM.** Components write into slots of a cloned template, and only the slots that differ reach the browser.
- **Purity is a type rule.** A component that writes state while it draws doesn't compile.

## The idea

In React, setting state re-renders the component that owns it and, by default, everything below it. React then compares the new elements with the previous ones to find what to edit. The cost of that search follows the size of the tree, so you spend effort making the tree smaller: `memo`, stable callbacks, state moved down, selectors.

Flinch doesn't search. It keeps a graph of which component read which value, so a write already knows where to go.

<div align="center">

<!-- chart:graph -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="charts/graph-dark.svg">
  <img src="charts/graph-light.svg" width="560" alt="A graph in three columns: state, components and page. Prices 2 to 6 each link to one row component, and each row to one element. Price 4 is written, from 1250 to 1350, and only its link, row 4 and its element are highlighted. The other rows are untouched.">
</picture>
<!-- end -->

</div>

A list of prices, complete:

```rust
pub enum Piece { List, Row(u32) }                    // the components of the page

pub struct Shop { price: live.Column<i64> }          // state: a list that tracks each item

pub fn draw(s: Shop, piece: Piece, mut v: live.View<Piece>) {
    match piece {
        .List => v.list(0, s.price.len(), { i => .Row(i.to_u32()) })
        .Row(i) => v.text(0, "${s.price.at(i.to_u64(), mut v)}")
    }
}

pub fn reprice(mut s: Shop, i: u64, price: i64, mut g: live.Graph) {
    s.price.set(i, price, mut g)
}
```

[`examples/prices`](examples/prices/prices.blood) has the source, with [tests](examples/prices/prices_tests.blood) that count which components run.

## How it works

### 1. Reading is subscribing

`price.at(i, mut v)` returns the value and links it to the component that is running. This is the whole read path, with the type bounds left out:

```rust
pub fn Column.at(c: Column<T>, i: u64, mut v: View<K>) -> T {
    let x = c.items[i]
    v.graph.read(c.base + i.to_u32())    // link: item i -> the running component
    x
}
```

Every item of a `Column` is its own source. Row 4 subscribes to price 4, not to the list.

### 2. A write follows the links

```rust
pub fn Column.set(mut c: Column<T>, i: u64, x: T, mut g: Graph) {
    if c.items[i] == x { return }        // same value: nothing runs
    c.items[i] = x
    g.changed(c.base + i.to_u32())       // queue the readers of item i
    ...
}
```

`changed` walks one linked list: the readers of that item. The other 999 rows aren't visited, compared or skipped.

### 3. Links are rebuilt on every run

```rust
.Row(i) => v.text(0, if s.sold.at(i, mut v) { "sold" } else { "${s.price.at(i, mut v)}" })
```

Once a row is sold, it stops reading its price, so price changes stop running it. There is no cleanup to write and no dependency array to get wrong. A run that makes the same reads in the same order reuses its links and allocates nothing for them.

### 4. Parents run first, each component once

Writes only queue. After the event, the queue runs by depth, parents before children:

- Ten writes in one event still run a component once.
- If a parent removes a child, the child's pending run is dropped. It never sees state that is gone.
- Running a parent doesn't run its children. A child runs when something it read has changed, or when it's new.

### 5. Slots instead of a virtual DOM

Each component starts from an HTML template, cloned once. A run fills numbered slots. The core keeps a 64-bit fingerprint of what each slot shows and drops writes that change nothing. The rest crosses from WebAssembly to JavaScript in one batch per event:

```text
reprice(4, 1350)   ->   numbers: [ TEXT | slot 996, length 4 ]   text: "1350"
```

That's the entire update for one price: two numbers and four letters. A small loop in JavaScript applies it with `nodeValue`.

Lists are the one place that compares, and only when the list itself changed. Items are matched by key, and the longest run already in order stays where it is. Swapping two rows of 1,000 moves two elements, and each keeps its focus and input.

### 6. The compiler holds the rules

Components receive state read-only. In React, a pure render is a rule you follow, with a linter and Strict Mode to help. Here, breaking it is a compile error:

```text
rejected cannot_mutate_immutable_borrow: this argument is a read borrow, so it cannot be passed `mut`
  --> examples/prices/prices.blood:16:13
16 |             s.price.set(i.to_u64(), 0, mut v.graph)
```

A component that reads the clock without declaring it is refused as well. [How it works](docs/how-it-works.md) covers the rest of the core, including two mistakes that the compiler doesn't catch yet.

## What that buys

**Update cost that doesn't grow with the page.** On GitHub's "Files changed" view with 14,894 rows, selecting a line runs 2 components: the line that lost the selection and the line that got it. A React version tuned by hand runs 7, and a straightforward one runs 12,716.

**No tuning to get there.** The React version that runs 7 needs `memo` in four places, handlers that never change identity, and data attributes in place of closures. The Flinch version has one decision: the selection is a `Span`, a type that notifies only the rows that enter or leave it.

**Less to build, less to keep.** There is no element tree in memory to compare with next time. On an iPhone, the same page opens a little sooner than in the other four versions. It takes 76 MB against 131 for the tuned React version.

Clicks on a phone take about the same time in every version, because redrawing the page takes most of it.

## Next to React and blood-web

One price of 1,000 changes. [blood-web](https://github.com/anomalyco/blood-web) is the web framework from the makers of Blood.

<div align="center">

<!-- chart:three-ways -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="charts/three-ways-dark.svg">
  <img src="charts/three-ways-light.svg" width="560" alt="Five strips of squares, one for each way. React: every row runs again. React with memo: every row is compared, one runs. blood-web with View.memo: every row's revision is checked, one is described again. blood-web with slots: your code updates one row, and no other row is looked at. Flinch: one row runs, found through the list of who read the price, and no other row is looked at.">
</picture>
<!-- end -->

</div>

| | How it finds the row | What you maintain |
|---|---|---|
| **React** | Runs the list, creates 1,000 elements, compares each | `memo`, stable props |
| **blood-web** | Runs the view, checks a key and a revision per row | A revision that covers all the row shows |
| **Flinch** | Follows one link | Which type holds the state |

- **React Compiler** writes the memoization for you. The list still runs, and every row is still visited.
- **React with a store** and a selector per row, or state inside each row, also runs one row. That's the pattern Flinch makes the default.
- **blood-web's `slots`** skips the walk too: you write each DOM update by hand.
- **Solid and other signal libraries** share Flinch's model. They update a single binding where Flinch re-runs a small component. Flinch adds a graph that lives in WebAssembly and a compiler that checks the rules.

<details>
<summary><b>The same list in React and in blood-web</b></summary>

```jsx
const Row = memo(function Row({ price }) {
  return <li>{price}</li>;
});

function List() {
  const [prices, setPrices] = useState(start);
  return <ul>{prices.map((price, i) => <Row key={i} price={price} />)}</ul>;
}
```

```rust
fn draw(s: Shop, mut v: web.View<Msg>) {
    v.ul { v =>
        for i in 0..s.price.len() {
            v.memo(i + 1, s.price[i]) { v => v.li { v => v.text("${s.price[i]}") } }
        }
    }
}
```

</details>

## Numbers

The "Files changed" view of [a React pull request](https://github.com/facebook/react/pull/38368), all 14,894 rows on the page. The React versions are rebuilt from [GitHub's article](https://github.blog/engineering/architecture-optimization/the-uphill-climb-of-making-diff-lines-performant/) about its old and new design.

<!-- table:front -->
|  | Open the page | Select a line, own work | Memory |
| --- | --- | --- | --- |
| React, old design | 1,144 ms | 13 ms | 236 MB |
| React, new design | 965 ms | 0.85 ms | 131 MB |
| blood-web | 979 ms | 1.4 ms | 174 MB |
| blood-web, `slots` | 943 ms | 0.031 ms | 82 MB |
| **Flinch** | 907 ms | 0.04 ms | 76 MB |
<!-- end -->

<sub>Medians, lower is better. Opening: iPhone, Safari's engine, until the next frame is drawn, five times each in random order. The other two: Node 22, without layout and paint. [All results, raw data and limits](docs/results.md).</sub>

### JS Framework Benchmark

The public benchmark that most frameworks report, in Chrome on six machines. Green marks the fastest framework in each row, and those that tie with it.

<!-- table:public-benchmark -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="charts/public-benchmark-dark.svg">
  <img src="charts/public-benchmark-light.svg" width="800" alt="JS Framework Benchmark. Green cells mark the fastest framework in each row, and those that tie with it. Vanilla JS is a reference. Accessible text table follows.">
</picture>

<details>
<summary>Benchmark data (text table)</summary>

| Operation (ms) | Flinch | Solid | Svelte | Vue | React | blood-web | Vanilla JS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Create 1,000 rows | 47.7 (best) | 47.8 (tied) | 49.3 | 53.8 | 55.7 | 53.2 | 44.9 |
| Replace 1,000 rows | 49.5 (best) | 53.2 | 57.0 | 59.7 | 64.7 | 59.8 | 47.8 |
| Partial update | 29.4 (tied) | 28.0 (best) | 28.4 (tied) | 32.5 | 37.8 | 31.9 | 24.7 |
| Select row | 6.2 (best) | 7.5 | 10.4 | 8.1 | 11.8 | 7.8 | 6.0 |
| Swap rows | 32.2 (best) | 34.7 | 37.2 | 37.2 | 223.3 | 33.7 (tied) | 31.2 |
| Remove row | 24.0 (best) | 24.5 (tied) | 24.5 (tied) | 30.9 | 27.5 | 25.1 (tied) | 24.0 |
| Create 10,000 rows | 535.3 (best) | 549.2 | 560.7 | 600.3 | 698.2 | 583.0 | 499.4 |
| Append rows | 54.5 (best) | 56.8 | 56.6 | 61.8 | 65.2 | 63.9 | 52.7 |
| Clear rows | 19.1 (best) | 21.8 | 22.5 | 28.5 | 36.5 | 25.1 | 17.8 |

| Summary | Flinch | Solid | Svelte | Vue | React | blood-web | Vanilla JS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Weighted CPU score | 1.062 (best) | 1.105 | 1.150 | 1.272 | 1.477 | 1.212 | 1.000 |
| Uncompressed, KiB | 61.1 | 11.5 (best) | 26.6 | 64.3 | 190.3 | 122.6 | 11.3 |
| Compressed, KiB | 22.4 | 4.5 (best) | 9.7 | 23.3 | 51.4 | 42.8 | 2.5 |
| First paint, ms | 66.6 (best) | 70.8 (tied) | 84.2 | 145.1 | 316.3 | 235.3 | 70.8 |

</details>
<!-- end -->

Flinch isn't slower than any of the frameworks in any of the nine operations. Plain JavaScript is 6% faster by the benchmark's own score. The app is a bigger download than Solid's or Svelte's, because it brings Blood's runtime as WebAssembly. [How it's measured, and the raw data](demos/table/public-benchmark/README.md)

## Write an app

The list above fills numbered slots of a template by hand. In a `.flinch` file the markup sits inside the component, and a small translator writes the slots, the reads and the writes. In a loop over a list in the state, such as `for e in state.expenses`, each row notes its own reads, so a change to one item runs that row and not the list:

```rust
component Line(expense: Expense) {
    <li class={if expense.paid { "paid" } else { "" }}>
        {expense.what}
        <button onclick={state.expenses.retain { e => e.id != expense.id }}>Delete</button>
    </li>
}
```

State that only one component needs goes in the component: `own { open: bool = false }` on its first line, then `own.open`. It's `useState`, except that a change runs only what read that field.

It's made for an AI to get right early, and for you to read. AIs with nothing but [the one-page guide](GUIDE.md) got four of six small apps right on the first try, and the other two on the second. With React it was four of four on the first. [How that was tested, and what's missing](docs/ai.md).

With Blood 0.0.26 installed:

```sh
node compiler/cli.mjs new my-app
cd my-app && node ../compiler/cli.mjs dev
```

## Try it

You need Node 22. The compiled modules are in the repo.

```sh
git clone https://github.com/chenkahana/flinch && cd flinch
npm ci && npm run build
python3 -m http.server -d demos/review/page
```

Open http://localhost:8000 and race all five versions in your own browser. To work on the core, install Blood 0.0.26 and run `npm run blood`.

**Not built yet:** server rendering, routing, data loading, and animation.

## Docs

| | |
|---|---|
| [How it works](docs/how-it-works.md) | The core, file by file, and what each choice costs |
| [Guide](GUIDE.md) | Everything you need to write an app, on one page, for you or your AI |
| [Easy for an AI to write](docs/ai.md) | The test next to React, what it costs, and what's missing |
| [Results](docs/results.md) | Every table, where Flinch loses, and how it was measured |
| [Running it](docs/running.md) | Build, test, race, and a map of the folders |
| [Contributing](CONTRIBUTING.md) | What helps, and what a change needs |

## License

[MIT](LICENSE) for Flinch's own code. The test data, the bundled React and TanStack Virtual, and the blood-web pages keep their own licences, listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
