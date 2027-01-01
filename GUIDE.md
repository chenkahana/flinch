# Writing a Flinch app

An app is `src/*.flinch`: one `state` that everything shares, components with their HTML inside and state of their own, and plain [Blood](https://github.com/anomalyco/blood) for the rest. All files see each other, so there are no imports. This page is all you need.

```flinch
struct Expense { id: u32, what: str, cents: i64, paid: bool }
enum Show { All, Unpaid }

state {
    expenses: Vec<Expense> = [Expense { id: 1, what: "Train", cents: 1250, paid: true }]
    what: str = ""
    cents: str = ""
    show: Show = .All
    next_id: u32 = 2
}

fn add() {
    let what = state.what.trim()
    let cents = std.num.parse_i64(state.cents) ?? 0
    if what.is_empty() || cents <= 0 { return }
    state.expenses.push(Expense { id: state.next_id, what, cents, paid: false })
    state.next_id += 1
    state.what = ""
    state.cents = ""
}

fn total() -> i64 { state.expenses.fold(0) { sum, e => sum + e.cents } }

fn money(cents: i64) -> str {
    let rest = cents % 100
    "${cents / 100}.${if rest < 10 { "0" } else { "" }}$rest"
}

component App() {
    let left = state.expenses.count { e => !e.paid }
    <main>
        <h1>Expenses</h1>
        <form onsubmit={add()}>
            <input placeholder="What" bind={state.what} />
            <input placeholder="Cents" bind={state.cents} />
            <button disabled={state.what.trim().is_empty()}>Add</button>
        </form>
        <button class={if state.show == .All { "tab on" } else { "tab" }} onclick={state.show = .All}>All</button>
        <button class={if state.show == .Unpaid { "tab on" } else { "tab" }} onclick={state.show = .Unpaid}>Unpaid</button>
        <ul>
            {for e in state.expenses {
                if state.show == .All || !e.paid { <Line key={e.id} expense={e} /> }
            }}
        </ul>
        {if left == 0 { <p>All paid.</p> } else { <p>{left} to pay, {money(total())} in all</p> }}
    </main>
}

component Line(expense: Expense) {
    own { sure: bool = false }
    <li class={if expense.paid { "paid" }}>
        <input type="checkbox" bind={expense.paid} />
        {expense.what}: {money(expense.cents)}
        {if own.sure {
            <button onclick={state.expenses.retain { e => e.id != expense.id }}>Really delete</button>
            <button onclick={own.sure = false}>Keep</button>
        } else {
            <button onclick={own.sure = true}>Delete</button>
        }}
    </li>
}

style {
    .paid { text-decoration: line-through }
}
```

## The rules

1. **What the app knows is in `state { name: Type = first value }`.** A first value can call a function, such as `= first_rows()`. Read it anywhere as `state.name`.
2. **What only one component needs is in its `own { name: Type = first value }`**, on the component's first line: whether it's open, what has been typed so far. Every copy of the component on the page has its own. Read `own.name`, and change it in an event.
   - A first value can use the component's values, as in `own { draft: str = task.name }`. It's worked out once, when the copy appears, and doesn't follow the value later.
   - It belongs to the copy's `key`: it moves with it, and starts again when the copy has been off the page or gets another `key`.
   - No other component can use it. Pass it to a child as a value. If a child has to change it, put it in `state`.
   - A function gets the fields it needs: `rename(task.id, own.draft)`, or `add_tag(mut own.tags)` to change one.
3. **Components only show. Events change.** After an event, the page follows by itself. There is nothing to subscribe, memoize or refresh.
4. **A component** is `component Name(value: Type) { let ... <one element>...</one element> }`. `App` is the whole page. Use one as `<Name value={...} />`, always with `/>` and all its values. It can use itself, for a tree; keep the tree's items in one flat list, each with its parent's id.
5. **`{...}` holds Blood code**, in text and in attributes: `{state.count}`, `class={"row ${kind}"}`. A plain `class="row"` is fixed text. An `if` without `else` shows nothing when it doesn't hold: `class={if row.on { "on" }}`.
6. **`if`, `for` and `match` go in `{...}`**, and their bodies hold elements, more `if`/`for`/`match`, `let` lines, or a value to show as text: `{match state.tab { .Home => <Home />, .Item(id) => <Item id={id} /> }}`.
7. **Everything repeated over a list needs `key={...}`** on its outer element: something unique that stays the same, such as an id. Over a range (`for i in 0..5`) it may be left out. Loop over the list in the state itself, with an `if` inside to leave some out: then a change to one item runs only that item's row. A sorted or filtered copy works too, but each of its rows is compared.
8. **An event is written directly, not as a function**: `onclick={state.open = !state.open}`. It runs only when the event happens, and can be several lines, with `if` and `let`. It can use everything around it, such as a loop's `e` or the component's values. **To change an item, change it where you have it**: `onclick={row.done = !row.done}` changes the item of `state.rows` with that key. To take one out, or to change one in a list inside an item, change `state` itself. Only `state`, `own` and such items can be changed.
9. **Only the closest element with code for the event runs it.** A button in a clickable row doesn't also click the row, so there's no stopPropagation. `onsubmit` never reloads the page.
10. **`event` has** `value`, `checked`, `key` (`"Enter"`, `"Escape"`), `shift`, `ctrl`, `alt` and `meta`, and for a pointer its place in the window, `x` and `y` (`f64`). Events are all lower case: `onclick`, `ondblclick`, `oninput` (typing), `onchange` (checkbox, radio, select), `onsubmit`, `onkeydown`, `onblur`, and so on.
11. **`bind={own.x}` ties an input to a text**, or a checkbox to a `bool`: it shows the field, and typing changes it. The same goes for `bind={state.x}`. A `select` and a `textarea` work the same way, and so does an item: `bind={row.name}`. For anything else, write both halves: `value={own.n} oninput={own.n = std.num.parse_u32(event.value) ?? 0}`. For Enter, put the input in a `<form onsubmit={...}>`, or write `onkeydown={if event.key == "Enter" { save() }}`.
12. **Any attribute takes a text, a number, or `true` and `false`**, which put it there or take it away: `data-id={row.id}`, `disabled={count == 0}`. `autofocus` puts the cursor in an element when it appears.
13. **A function uses `state` like everything else**: `fn add() { state.count += 1 }`, called as `add()`. Only an event can call one that changes the state. Pass it what it can't see, such as a row's id or `own.draft`. In a test, `state` starts from its first values.
14. **News from JavaScript** (a fetch, a timer, storage) arrives as text: write `on prices(text: str) { ... }`, and call `app.send("prices", text)` on what `mount` returns in `index.html`. `app.watch(f)` calls `f` after each change with the elements of the components that ran.
15. **To drag something**, write `onpointerdown`, `onpointermove`, `onpointerup` and `onpointercancel` on it, and give it `touch-action: none` in `style`. From `pointerdown` on it hears the pointer until it's let go, wherever that is.

## The Blood you need

- `let x = 1` can be changed later (`x += 1`); there is no `let mut`. `let rows: Vec<Row> = []` says a type. No `;` at line ends. Comments are `//`.
- Numbers don't mix: write `n.to_i64()`, `n.to_u32()`, `n.to_f64()`. Lengths and places in a list are `u64`. `u32` and `u64` can't go below 0. `0..n` stops before `n`, and `1..=n` includes it; both give `u64`, so write `i.to_u32()` for a `u32` id.
- Text: `"Hi $name, ${a.b + 1}"`, never `+`. `t.trim()`, `t.lower()`, `t.contains("x")`, `t.is_empty()`, `t.split(",")`, `t.push("more")`. 
- Your own types compare with `==`, and everything has `.clone()`. A plain `fn f(x: T)` only borrows `x`. If the compiler says something is moved or borrowed, `.clone()` it.
- `Option<T>`: `.Some(x)`, `.None`, `if o is .Some(x) { ... }`, `o ?? 0`, `o == .Some(3)`, `o == .None`.
- Lists: `v[i]`, `v.len()`, `v.is_empty()`, `v.push(x)`, `v.contains(x)`, `v.retain { x => x.id != 3 }`, `v.filter { x => x.on }`, `v.map { x => x.name.clone() }`, `v.any { x => x.on }`, `v.count { x => x.on }`, `v.fold(0) { sum, x => sum + x.n }`, `v.swap(i, j)`, `v.clear()`, `v.reverse()`. These give an Option: `v.find { x => x.id == 3 }`, `v.find_index { x => x.id == 3 }`, `v.try_remove(i)`, `v.try_pop()`.
- Sorting changes a list, so sort a copy: `let rows = state.rows.clone()`, then `rows.sort_by { a, b => a.name.cmp(b.name).then(a.id.cmp(b.id)) }`. For the other direction, `b.n.cmp(a.n)`.
- To change items: `for x in mut state.rows { if x.id == id { x.n += 1 } }`, or `state.rows[i].n += 1`. Lists in lists work the same way: `for card in mut column.cards { ... }`, `state.columns[i].cards.push(card)`. `let`, `find` and `is .Some(x)` give copies, so changing those changes nothing.
- What can fail says so: `std.num.parse_i64(text) ?? 0`, `v.insert(i, x) catch { _ => {} }`.
- `match` must cover every case; `_ =>` covers the rest. `if` and `match` give a value, and so does a function's last line.

## Commands

`flinch check` finds mistakes, and says where and how to fix each. `flinch dev` shows the app and follows your changes, `flinch test` runs `test "adds up" { add(); assert total() == 1250 }` blocks, and `flinch build` makes `dist/`.
