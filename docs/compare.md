# Next to other frameworks

What Flinch does differently from React, Solid and [blood-web](https://github.com/anomalyco/blood-web), the web framework from the makers of Blood. The [benchmark](../README.md#benchmark) has the times next to Solid, Svelte, Vue and React.

## Finding what to change

In React, setting state re-renders the component that owns it and, by default, everything below it. React then compares the new elements with the previous ones to find what to edit. The cost of that search follows the size of the tree, so you spend effort making the tree smaller: `memo`, stable callbacks, state moved down, selectors.

Flinch doesn't search. It keeps a graph of which component read which value, so a write already knows where to go. Here one price of 1,000 changes:

<div align="center">

<!-- chart:three-ways -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/three-ways-dark.svg">
  <img src="../charts/three-ways-light.svg" width="560" alt="Five strips of squares, one for each way. React: every row runs again. React with memo: every row is compared, one runs. blood-web with View.memo: every row's revision is checked, one is described again. blood-web with slots: your code updates one row, and no other row is looked at. Flinch: one row runs, found through the list of who read the price, and no other row is looked at.">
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

## What that buys

**Update cost that doesn't grow with the page.** On GitHub's "Files changed" view with 14,894 rows, selecting a line runs 2 components: the line that lost the selection and the line that got it. A React version tuned by hand runs 7, and a straightforward one runs 12,716.

**No tuning to get there.** The React version that runs 7 needs `memo` in four places, handlers that never change identity, and data attributes in place of closures. The Flinch version has one decision: the selection is a `Span`, a type that notifies only the rows that enter or leave it.

**Less to build, less to keep.** There is no element tree in memory to compare with next time. On an iPhone, the same page opens a little sooner than in the other four versions. It takes 76 MB against 131 for the tuned React version.

Clicks on a phone take about the same time in every version, because redrawing the page takes most of it.

## A page of 14,894 rows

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

<sub>Medians, lower is better. Opening: iPhone, Safari's engine, until the next frame is drawn, five times each in random order. The other two: Node 22, without layout and paint. [All results, raw data and limits](results.md).</sub>
