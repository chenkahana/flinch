# Flinch

**A small UI framework where a change goes straight to the parts of the page that show it.** Flinch is written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly.

You write a function for each part of the page. While a function runs, Flinch writes down which values it reads. When a value changes later, Flinch runs the functions that read it, and nothing else. There's no copy of the page to compare, and nothing to mark as "unchanged".

> [!WARNING]
> This is an early experiment on a pre-alpha language. It works well enough to measure and learn from. Don't build a product on it.

**On this page:** [example](#a-small-example) · [how it compares with React and blood-web](#one-value-changes-what-happens-next) · [the numbers](#the-numbers) · [where Flinch loses](#where-flinch-loses) · [what's missing](#what-it-cant-do-yet) · [try it](#try-it)

New to all this? [Flinch in plain words](docs/in-plain-words.md) explains the idea without assuming that you program.

## A small example

A list of prices, from [`examples/prices`](examples/prices/prices.blood):

```rust
pub enum Piece { List, Row(u32) }

pub struct Shop { price: live.Column<i64> }          // a list that tracks every item by itself

pub fn draw(s: Shop, piece: Piece, mut v: live.View<Piece>) {
    match piece {
        .List => v.list(0, s.price.len(), { i => .Row(i.to_u32()) })
        .Row(i) => v.text(0, "${s.price.at(i.to_u64(), mut v)}")     // reading it is all it takes
    }
}

pub fn reprice(mut s: Shop, i: u64, price: i64, mut g: live.Graph) {
    s.price.set(i, price, mut g)                     // an event only writes data
}
```

With 1,000 prices on the page, `reprice` for one of them runs one row. Setting the price it already has runs nothing. [A test](examples/prices/prices_tests.blood) holds it to both.

## One value changes. What happens next?

Take that same list of 1,000 prices, and change one. Every framework here ends with the same single edit to the page. They differ in how they find it.

<!-- chart:three-ways -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="charts/three-ways-dark.svg">
  <img src="charts/three-ways-light.svg" width="560" alt="Five strips of squares, one for each way. React: every row runs again. React with memo: every row is compared, one runs. blood-web with View.memo: every row's revision is checked, one is described again. blood-web with slots: your code updates one row, and no other row is looked at. Flinch: one row runs, found through the list of who read the price, and no other row is looked at.">
</picture>
<!-- end -->

### React: run it again and compare

```jsx
const Row = memo(function Row({ price }) {
  return <li>{price}</li>;
});

function List() {
  const [prices, setPrices] = useState(start);
  return <ul>{prices.map((price, i) => <Row key={i} price={price} />)}</ul>;
}
```

1. `setPrices` marks `List`, because the state lives there.
2. `List` runs again and describes all 1,000 rows.
3. By default, [React runs every row again too](https://react.dev/reference/react/memo). With `memo`, it first compares each row's new props with the old ones, and skips the 999 that match.
4. The changed row runs. React compares its result with the last one and edits the page.

**What you get:** plain JavaScript values, a very mature tool, and the largest ecosystem of the three.

**What it costs:** the work grows with the list, unless you shape the code to avoid it. You can keep a price in its row's own state, or let each row subscribe to a store. Then React runs only that row as well. [React Compiler](https://react.dev/learn/react-compiler/introduction), an optional build step, adds the skipping for you, so you rarely write `memo` by hand. In a list like this one, our small test found that each row's function still runs, finds its earlier result and stops there.

### blood-web: describe it again and skip what you've marked

[blood-web](https://github.com/anomalyco/blood-web) is by Anomaly, the makers of Blood. In its main way, `View`:

```rust
fn draw(s: Shop, mut v: web.View<Msg>) {
    v.ul { v =>
        for i in 0..s.price.len() {
            v.memo(i + 1, s.price[i]) { v => v.li { v => v.text("${s.price[i]}") } }
        }
    }
}
```

1. An event changes the state, and `draw` runs again from the top.
2. It passes all 1,000 rows. Each `memo` has a key and a revision number, and a row whose revision hasn't changed is skipped.
3. The changed row is described again, compared with its last description, and edited on the page.

**What you get:** ordinary data in ordinary structs, a check per row that is very cheap, and far more features than Flinch has: server rendering, routes, data loading, animation and hot reload.

**What it costs:** the walk grows with the list, and the revision is yours to keep right. If a row shows something that its revision leaves out, the row goes stale.

**Its second way, `slots`,** drops the walk. You write each update to the page by hand. Nothing is searched or compared, so it does as little work as Flinch. In return, you keep track of what each event has to touch.

### Flinch: ask who read it

1. `set` stores the new price. If it's the same as before, everything stops here.
2. Flinch looks up who read that price. It finds one row.
3. That row runs, and its new text goes to the page.

**What you get:** the work follows the size of the change, not the size of the page. There is no `memo`, no revision and no hand-written update.

**What it costs:**

- **Your changing data has to live in Flinch's own types**, such as `Value` and `Column`. An ordinary field or list isn't followed.
- **The list of readers takes memory**, and it has to be built while the page opens.
- **The right type still matters.** If 1,000 rows all read one plain value, all 1,000 run when it changes. For a run of selected rows there's a type, `Span`, that avoids this.
- **Two mistakes still leave old data on the page.** One is changing an ordinary field that the page shows. The other is reading a followed value with `peek`, which leaves no trace, while drawing. [Both compile today](docs/how-it-works.md#what-it-doesnt-refuse-yet), and closing them is the most important thing left to do.

Recording reads isn't a new idea. Solid, Vue, Svelte and the signals libraries do it in JavaScript. What Blood adds is a compiler that refuses some mistakes outright, such as [changing data while drawing](docs/how-it-works.md#what-the-compiler-refuses).

### Side by side

| | React | blood-web, `View` | blood-web, `slots` | Flinch |
|---|---|---|---|---|
| Finds the change by | running and comparing | walking and checking revisions | your code saying so | a list of who read it |
| Work grows with | the part of the page under the state | the rows on the page | the change | the change |
| You keep right | `memo` and stable props, or the compiler | a key and a revision for each row | every update | which type holds the data |
| If you get it wrong | it's slower, or stale if a hand-written comparison misses something | that row goes stale | that part goes stale | that part goes stale |
| Your data | any JavaScript value | any Blood value | any Blood value | must be in Flinch's types |

## The numbers

We built one demanding page five times: the "Files changed" view of [a React pull request](https://github.com/facebook/react/pull/38368), with 14,894 rows. **The two React versions are our rebuilds** of the designs in [GitHub's article](https://github.blog/engineering/architecture-optimization/the-uphill-climb-of-making-diff-lines-performant/), not GitHub's code. All values are medians, and lower is better.

<!-- table:front -->
|  | React, old design | React, rewrite | blood-web, `View` | blood-web, `slots` | Flinch |
| --- | --- | --- | --- | --- | --- |
| Open 3,854 rows, iPhone | 356 ms | 320 ms | 288 ms | 274 ms | **217 ms** |
| Open all 14,894 rows, iPhone | 1,144 ms | 965 ms | 979 ms | 943 ms | **907 ms** |
| Select a line, 3,854 rows, iPhone | 91 ms | 78 ms | 74 ms | 75 ms | 75 ms |
| Own work to select a line, lab | 13 ms | 0.85 ms | 1.4 ms | 0.031 ms | 0.04 ms |
| Memory, lab | 236 MB | 131 MB | 174 MB | 82 MB | 76 MB |
<!-- end -->

- **Opening:** Flinch was first both times. With a quarter of the rows it had a clear lead. With every row it was a small one, and the tries of the different versions overlap.
- **Clicking:** it's a tie. After a click, the phone spends nearly all of the time redrawing the page, whichever framework asked for it. With every row on the page, Flinch's median for selecting a line was the slowest of the five, but [compared line by line](docs/results.md#on-an-iphone-race-4-every-row-in-a-fair-order) it had no steady winner against `slots`.
- **Own work:** here the different ways of finding a change do show. All of these are too short to feel on this page.

**How it was measured.** The phone is one iPhone. Each time runs until the next picture is drawn. The run with a quarter of the rows had three tries for each version, and Flinch never went first or second. The run with every row had five, in a fair random order. The lab is a cloud computer without a browser, so its times leave out layout and drawing. [All the results](docs/results.md) has every table, the raw files and the doubts.

## Where Flinch loses

- **Plain JavaScript is faster.** Hand-written code with no framework opened this page in 89 ms in the lab, against 136 for Flinch and 182 for Solid ([pull request 2](https://github.com/chenkahana/flinch/pull/2)).
- **It's a bigger download than small JavaScript frameworks.** In that pull request's table demo, Flinch is 26 KB compressed, against 6 KB for Solid.
- **No real browser has run the public benchmark on it yet.** In [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark)'s table, Flinch has only been timed without a browser. How it ranks on a screen isn't known.
- **blood-web's `slots` posts a comment with less work**, and ties with Flinch on most other clicks.
- **It takes more code than React here:** 206 lines for the page, against 107.

## What it can't do yet

- Render on a server, move between pages, load data or animate.
- Keep only the visible rows of a long list on the page by itself. The demos do that in their own code.
- Write HTML inside a component. The templates sit in a small JavaScript file, and components fill in numbered fields.
- Promise that today's code works tomorrow. Neither Flinch nor Blood is stable.

## Try it

You need Node 22. The compiled modules are in the repo, so you don't need Blood:

    git clone https://github.com/chenkahana/flinch && cd flinch
    npm ci
    npm run build
    python3 -m http.server -d demos/review/page

Open http://localhost:8000 to click through the page and race all five versions in your own browser.

To change the Blood code, install Blood 0.0.26 and run `npm run blood`. [Running it](docs/running.md) has the details, the tests and a map of the folders.

## Read more

- [Flinch in plain words](docs/in-plain-words.md): the idea, the races and what they mean, for anyone
- [How it works](docs/how-it-works.md): the core, what the compiler refuses, and the rough edges
- [All the results](docs/results.md): every table and how far to trust it

## Licence

Flinch's own code is under the [MIT licence](LICENSE).

Some parts of this repo were made by others and keep their own licences and notices. The test data is React's code, some demo files bundle React and TanStack Virtual, and the blood-web pages run on Anomaly's code. [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) lists them all.
