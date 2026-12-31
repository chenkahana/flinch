# Easy for an AI to write

Flinch has a second way to write a page, made so that an AI, or a person new to it, gets it right the first time. The HTML sits inside the component, everything has a name, and the compiler writes the tracking.

```flinch
component Line(expense: Expense) {
    <li class={if expense.paid { "paid" } else { "" }}>
        {expense.what}: {money(expense.cents)}
        <button onclick={state.expenses.retain { e => e.id != expense.id }}>Delete</button>
    </li>
}
```

[The guide](../GUIDE.md) is one page, and it's all an AI needs. `flinch new` puts it in every new app as `AGENTS.md`.

## The test

We gave fresh AIs the same small apps to build. Each AI had only its framework's material and one command, `./check`, that builds the app, runs a hidden test in a simulated browser and says what's wrong. The number of times they ran it is the score. Each test was written before any AI built that app, and ends with 150 to 300 random actions, each compared with what the page should show.

| App | Flinch, the first way | Flinch, the new way | React |
|---|---|---|---|
| Todo list with editing and filters | 1 try | 2 tries, then 1 | 1 try |
| Table of 200 rows: sort, search, select | 2 tries | 1 try, then 2 | 1 try |
| Board with columns, limits and undo | | 1 try | 1 try |
| Discussion with replies to any depth | | 1 try | 1 try |

Lines of code, without blank lines, comments and styles:

| App | Flinch, the first way | Flinch, the new way | React |
|---|---|---|---|
| Todo list | 173 | 85, 77 | 118 |
| Table | 208 | 81, 78 | 77 |
| Board | | 115 | 179 |
| Discussion | | 122 | 167 |

Every app passed its whole test in the end, and no old data was left on any page.

What the AIs had to read is the bigger difference. With the first way they read the core's source and the demos, and both had to change the framework's own browser file. With the new way they read the guide and nothing else.

**How far to trust it.** Not far, yet: 12 AI runs, one or two for each cell, all with the same strong model, on small apps. That model knows React very well and has hardly seen Blood, so a tie is a good result for Flinch, but it isn't a win. The guide was improved after the first round, using what those AIs were unsure about. The discussion app was new in the second round. In the first run of the test, two React apps failed because of a fault in our simulated typing. They passed unchanged once it was fixed, so they count as 1 try.

The apps are in [`demos/ai`](../demos/ai), as the AIs wrote them, with the instructions and the tests.

## Shorter ways to write it

We then wrote the todo app the way each framework's own users would. In Flinch, four things took more code than in Svelte, and all four have a short way now. The longer ways still work.

| | Before | Now |
|---|---|---|
| Tie an input to a field | `value={state.q} oninput={state.q = event.value}` | `bind={state.q}` |
| Change an item from its row | `for t in mut state.todos { if t.id == todo.id { t.done = !t.done } }` | `todo.done = !todo.done` |
| A class that's sometimes there | `class={if on { "on" } else { "" }}` | `class={if on { "on" }}` |
| A function that changes the state | `fn add(mut state: State) { ... }`, `add(mut state)` | `fn add() { ... }`, `add()` |

| The todo app | Lines |
|---|---|
| Flinch, as the AI wrote it | 77 |
| [Flinch, the short way](../demos/ai/flinch/todo-short/src/app.flinch) | 60 |
| [Svelte 5](../demos/ai/svelte/todo.svelte) | 54 |
| [React](../demos/ai/react/todo.tsx), as the AI wrote it | 119 |

All four pass the same test. The short Flinch and the Svelte app are written by hand for this comparison, not by a fresh AI, so they say how much there is to write and read, not how often an AI gets it right. Flinch's extra lines are the types: the state's fields and the todo's `struct` need them, and Svelte can guess most.

`todo.done = ...` finds the item in `state.todos` by the field that its `key` uses. It works for a list that stands in the state itself. For a list inside an item, the compiler still asks for a change through `state`.

[`short.mjs`](../compiler/short.mjs) turns the short ways into the longer ones before the rest of the compiler runs, so both do exactly the same work.

## What tripped them, and what we did

| What we saw | What happens now |
|---|---|
| Fields, classes and events were numbers, matched by hand in two files | They have names, in one place |
| No attributes, no `checked` or `value`, no Enter key | Any attribute, and all common events |
| The setup code was copied from a demo | The compiler writes it |
| `if list.any { x => x.on } { ... }` didn't build | It builds |
| "Expected `u32`, found `u64`" for a loop's number | The error already said how to fix it. The guide now says it too |

## Mistakes that can't be silent any more

The first way has two mistakes that compile and leave old data on the page. Neither can be written in the new way:

- **Reading without being tracked.** The compiler writes every read of the state itself. There is no untracked read.
- **Changing data that isn't tracked.** Everything in `state` is tracked, and the compiler notes every change, in events and in functions.

A third one turned up on the way: `row.done = true` in an event changed a copy, and nothing happened. It now changes the item in the state, and where the compiler can't tell which item is meant, it's refused with the line to write instead. [`mistakes.mjs`](../compiler/test/mistakes.mjs) makes 61 common mistakes, many of them habits from React, Svelte and Vue, and checks that each one is refused at the right line.

    src/app.flinch:10:17: there is no onClick
            <button onClick={add(mut state)}>Add</button>
                    ^
      fix: write onclick=

## What it costs

Blood has no way to add syntax, so a `.flinch` file goes through a small translator that writes Blood, and then through Blood's own compiler. Blood still checks every type, and its errors are shown at their place in the `.flinch` file.

The usual public table, in milliseconds, the middle of three processes, each the middle of nine rounds (three for 10,000 rows) after a warm-up, on Node 22, without a browser's own drawing. The React page is our own, with `memo` on the rows.

| | Flinch, the first way | Flinch, the new way | React |
|---|---|---|---|
| Create 1,000 rows | 0.80 | 1.23 | 5.51 |
| Create 10,000 rows | 8.22 | 11.70 | 341.36 |
| Select a row | 0.08 | 0.09 | 0.53 |
| Swap two rows | 0.16 | 0.31 | 2.26 |
| Update every 10th row | 0.11 | 0.19 | 0.90 |

Each row costs a little more to make than the first way's, because it notes what it read.

## What runs when a list changes

`for e in state.expenses { <Line key={e.id} expense={e} /> }` is all an app writes. The compiler makes each turn of that loop a piece of its own, which reads one item. It also writes a note wherever code changes the state, in functions too: `state.rows[i].done = true` notes item `i`, and `for x in mut state.rows { if x.id == id { x.n += 1 } }` notes the turns that got to the change.

With 1,000 rows on the page:

| What changes | What runs |
|---|---|
| One item | Its row, and the component in it. Not the list, and not the component around it |
| One item, and an `if` in the loop now leaves it out | Its row, which goes |
| `chosen`, where each row asks `state.chosen == .Some(e.id)` | The row that was chosen and the one that is. With over 4,000 rows, sometimes a few that have nothing to change |
| Something beside the list, such as the text in an input | The component that reads it. Not the list |
| An item is added, removed or moved | Each row is compared, and only those that differ run their component |

Some lists can't tell which row a change belongs to, so they compare each row. They show the right thing, with more work:

- a loop over a copy: `sorted(state)`, `state.rows.filter { ... }`, or a list in a `let`
- a list inside an item: only that item's part is compared, not the whole page
- rows that use a value from an outer loop or a pattern, or from a `let` that calls a function or a closure. A `let` such as `let quiet = state.hide` is fine
- a change that names no single item: `state.rows.push(x)`, `sort_by`, `mut state.rows` given to a function

[`lists.mjs`](../compiler/test/lists.mjs) counts what runs in each of these, then makes thousands of random changes to 11 kinds of list and compares each page with what the state says it should show.

## State that belongs to one component

```flinch
component Row(task: Task) {
    own { editing: bool = false, draft: str = task.name }
    <li>
        {if own.editing {
            <input value={own.draft} oninput={own.draft = event.value} />
        } else {
            <button onclick={own.editing = true}>{task.name}</button>
        }}
    </li>
}
```

This is Flinch's `useState`. `own` has the same grammar as `state`, and the compiler treats it the same way: it writes down each read and each change. The whole example is in [`examples/editing`](../examples/editing/src/app.flinch).

**Which copy is it?** A component on the page is a node that the core finds by its place in the code and its `key`. Its own state hangs on that node. So it moves when the list is sorted, and it's gone when a filter takes the row away. It's the rule that React has.

**What runs?** Every field of every copy is a source of its own in the graph. Typing in one row of 1,000 runs that row's component. A field that only a list inside the component shows runs the list, and not the component. A field that nothing shows runs nothing. In React, `setState` runs the component and, without `memo`, everything inside it.

**When does it start and end?** The first values are worked out right before the component's first run. When the component leaves the page its values are dropped, and its place is used for the next one.

**What it costs.** An app that doesn't use `own` gets no code for it: the public table is 70,086 bytes, and it was 70,085. Times are the same, within what one run differs from the next. Here is that table with one more number in each row, kept in `own` or in the row's item. Milliseconds, the middle of nine processes, on Node 22, without a browser's own drawing ([`table.mjs`](../compiler/bench/table.mjs)):

| | In `own` | In the item |
|---|---|---|
| Create 1,000 rows | 1.99 | 1.94 |
| Create 10,000 rows | 27.8 | 27.3 |
| Change it in one row | 0.13 | 0.15 |
| The app, compressed | 30.6 KB | 29.4 KB |

**What it doesn't do.** If 1,000 rows of a list read the same field of `own`, such as `own.chosen == row.id`, all of them run when it changes. The same field in `state` runs two. And a child can't change what its parent has in `own`.

[`own.mjs`](../compiler/test/own.mjs) counts what runs, checks that 6,000 rows that came and went leave no memory behind, and compares almost 4,000 random changes, in six kinds of list, with a plain model.

## What's missing

In order of how soon an app will want it:

1. Elements passed into a component, as in `<Card>...</Card>`
2. A child that tells the component around it that something happened, as `onSave` does in React
3. Loading data without a line of JavaScript
4. Tests that press buttons, and not only tests of functions
5. Moving between pages, with addresses
6. Colours and help for `.flinch` files in editors
7. Keeping only the visible rows of a long list on the page
