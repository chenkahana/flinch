# How it works

[Next to other frameworks](compare.md) sets it beside React, Solid and blood-web, and [Flinch in plain words](in-plain-words.md) explains the idea without jargon.

A component is a plain function that reads the data it shows. The core records every read, so a change re-runs only the components that read it. There is no copy of the page to compare.

<!-- chart:how-it-works -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/how-it-works-dark.svg">
  <img src="../charts/how-it-works-light.svg" width="560" alt="A flow with three steps. 1: a price changes, row 4 goes from 12.50 to 13.50. 2: Flinch looks up who read that price and finds two pieces, row 4 and the total at the top. 3: only those two run again, and 99,999 other rows are left alone.">
</picture>
<!-- end -->

## The parts

1. **Data that changes lives in the core's types.** `Value` is one value. `Column` is a list where each item is tracked by itself. `Span` is a run of neighbours, such as selected lines. The first demo also has `Numbers`, a list that knows its sum.
2. **A component reads and draws.** Each read links the running component to that one piece of data.
3. **A write queues the readers.** Writing the value that is already there queues nothing. Many writes before a redraw run a component once.
4. **Only text and classes that differ reach the page.** The core sends a short list of edits, and a small JavaScript file (`host.js`) applies them.

Lists of components are the one place that compares anything. When a list changes, the core matches old and new items by identity, so an open comment box keeps its element and what was typed in it.

The core is six files in [`core/live`](../core/live):

| File | What it does |
|---|---|
| `graph.blood` | Who read what, and what has to run |
| `values.blood` | `Value`, `Column` and `Span`, with private contents, so reading goes through the core |
| `items.blood` | `Items`, a list that can grow, shrink and change order, with one item chosen |
| `view.blood` | Runs components, compares lists, and collects the edits for the page |
| `page.blood` | The same for what the compiler writes from a `.flinch` file |
| `own.blood` | State that belongs to one component |

## One update, step by step

A list of prices, complete. This is the layer under a `.flinch` file: you can write it by hand, and the compiler writes calls like these for you.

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

[`examples/prices`](../examples/prices/prices.blood) has the source, with [tests](../examples/prices/prices_tests.blood) that count which components run.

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

A component that reads the clock without declaring it is refused as well. [Two mistakes](#what-it-doesnt-refuse-yet) still get through.

## A component

This is the row of the price list, complete, from [`market.blood`](../demos/market/blood/market/market.blood):

```rust
fn row(m: Market, slot: u32, mut v: live.View) {
    let r = m.shown.at(slot.to_u64(), mut v)
    let i = r.to_u64()
    let price = m.price.at(i, mut v)
    let open = m.open[i]
    v.move_to(r * ROW_HEIGHT)
    v.text(ID, "$r")
    v.text(NAME, m.name[i])
    v.text(PRICE, money(price))
    v.text(CHANGE, percent(price, open))
    v.class(CHANGE, if price > open { UP } else if price < open { DOWN } else { FLAT })
}
```

It reads two tracked things: which row this slot shows, and that row's price. Nothing lists those dependencies. When a price changes, this row and the header with the total run, and no other row does, out of 100,000. A test in `market_tests.blood` holds it to that.

An event writes to the data and does nothing else. `peek` reads without making a link, which is what an event handler wants:

```rust
m.price.set(i, m.price.peek(i, g) + 100, mut g)
```

## The right type matters

If the selected lines were one plain value, every line would read it and every line would re-run. `Span` links each line to its own answer to "am I selected?", so moving a selection runs only the lines that enter or leave it. In the code review:

```rust
v.class(0, LINE + look + (if r.picked.has(at, mut v) { 4 } else { 0 }))   // in a line
r.picked.set(i.to_u64(), i.to_u64() + 1, mut g)                           // when a line is pressed
```

This is the one speed decision that Flinch leaves to you. React needs more of them. The rewrite uses `memo` in four places, handlers that stay the same between renders, data attributes on lines, and a key that changes to force a new layout.

## What stays by hand, side by side

| | What the developer keeps right |
|---|---|
| Flinch | Choose the right data type for shared state (`Span`, not a plain value) |
| React, like GitHub's rewrite | `memo`, handlers that don't change, data attributes, a layout key |
| blood-web's `View` | A unique key for every row, and a revision number that covers everything the row shows. If the number misses something, the row goes stale |
| blood-web's `slots` | Every update to the page, which rows are on it, and releasing each row's event handlers |

blood-web's `View` runs the page's function twice for each event: once to find the handler and once to draw. `View.memo` skips the inside of a row whose revision is unchanged, but the walk still visits every row. That's why its clicks cost more as the page grows, and Flinch's don't. The two rival pages are in [`demos/review/rival`](../demos/review/rival).

## From a `.flinch` file to the page

`flinch build` writes `app.js`, `app.wasm` and `index.html`. The app runs as WebAssembly, and `app.js` applies what it sends. Most of an operation's time on a big table is the browser's own work, so the order of the instructions matters as much as their number:

- **New pieces are finished before they go on the page.** Their texts, attributes and inner pieces come first, and the piece goes in last. Each change to a row that is already there makes the browser mark what's around it for another look.
- **New neighbours go in together, from the first to the last.**
- **A list that is alone in its element is emptied in one step.** One that has neighbours, such as a heading in the same element, goes row by row.
- **An empty class isn't written.** `class={if picked { "danger" } else { "" }}` costs nothing on the 999 rows that aren't picked.
- **The first page is HTML.** The build runs the app once and puts what it shows into `index.html`, where `<!--flinch-->` stands. The browser paints it while the app is still loading, and the app then takes over. Clicks count from that moment. The WebAssembly loads after the styles, because the page needs the styles to paint and doesn't need the app. Leave the mark out if the first page depends on who is looking.

[`compiler/test/page.mjs`](../compiler/test/page.mjs) checks each of these.

## What it costs

- **Changing data has to live in the core's types.** An ordinary field or list isn't followed.
- **The graph takes memory**, and it's built while the page opens.
- **The type decides who runs.** If 1,000 rows read one plain `Value`, all 1,000 run when it changes.
- **The unit of update is a component.** It re-runs as a whole, and the slots that come out the same are dropped.

## What the compiler refuses

Recording reads isn't new. What Blood adds is a compiler that turns some mistakes into errors. [`refusals.sh`](../demos/market/blood/refusals.sh) makes each edit below and checks that it's refused:

| The edit | Why it's refused | Blood's error |
|---|---|---|
| A component writes to the data while drawing | Components get the data read-only | `cannot_mutate_immutable_borrow` |
| A component reaches inside a `Numbers` list and skips the recorded read | The contents are private to the core | `sealed_field_read` |
| A component looks at the clock | It never declared that it uses the clock | `service_wiring` |

## What it doesn't refuse yet

[`gaps.sh`](../demos/market/blood/gaps.sh) shows two mistakes that compile and leave an old value on the page. It fails on the day that one of them is closed.

- **Plain data that changes.** Row names, opening prices and the diff itself are plain fields. That's fine while they never change. If an event changes one, no component runs.
- **`peek` while drawing.** `peek` asks for the graph, and a component can reach the graph through its view. A read made that way isn't recorded. The graph should be hidden from components.

A third gap comes from reading the code, and nobody has tested it: **permissions cover a page, not a component**. Every component runs through one `draw` function, so that function would have to declare whatever any of them uses.

## Rough edges

- The HTML lives in a separate JavaScript file, and fields are numbers (`v.text(3, ...)`).
- `View.html` puts HTML on the page as it is. It's meant for HTML that the app made itself.
- With only the visible rows on the page, the app works out by itself which rows to show. The core doesn't help with that yet.
- `host.js` starts a Blood module once and uses it again for every page opened from it.
- Each demo keeps its own copy of the core, because its numbers were measured on it. The price list has the first, simpler one. The code review has the next, which added lists, nesting and removal. `core/live` is the current one, the same as in `demos/table`: swapping two rows moves two rows, and clearing a list is one step.
- `host.js` isn't part of the core yet. A page on the current core needs the one from `demos/table/src`, because the code review's doesn't know the step that clears a list.
