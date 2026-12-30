# App: todo

One page. Elements must have exactly these ids and classes, because an automated test uses them. Extra elements are fine.

- `#new`: a text input. `#add`: a button. Pressing the button, or Enter in the input, adds a todo with the trimmed text to the end of the list and empties the input. Empty or blank text adds nothing.
- `#list`: holds the todos, in order. Each is an element with class `todo`, plus class `is-done` when it's done. Inside it:
  - `.toggle`: a checkbox, checked when done. Clicking it flips done.
  - `.title`: the text.
  - `.edit`: a button that swaps `.title` for a text input `.edit-box` holding the current text. Enter saves the trimmed text (blank text keeps the old title) and goes back to `.title`. Escape goes back without saving. Only one todo is edited at a time.
  - `.remove`: a button that deletes the todo.
- `#all`, `#active`, `#completed`: filter buttons. The chosen one has class `on`. At the start it's `#all`. The filter decides which todos are in `#list`.
- `#left`: text `1 item left`, or `N items left` for any other number, counting todos that aren't done, whatever the filter.
- `#clear`: a button that deletes all done todos. It's only on the page while at least one todo is done.
- The page starts with three todos: "Buy milk" (done), "Walk the dog", "Read a book".
