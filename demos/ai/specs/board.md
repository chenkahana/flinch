# App: board

One page with a board of columns and cards. Elements must have exactly these ids and classes, because an automated test uses them. Extra elements are fine.

- `#board`: holds the columns, in order. Each is an element with class `column`. Inside it:
  - `.column-name`: its name. `.count`: how many cards it has, or `N/L` when the column has a limit L.
  - `.cards`: holds its cards, in order. A column with more cards than its limit also has class `over`.
  - `.new-card`: a text input, and `.add-card`: a button. Pressing the button, or Enter in the input, adds a card with the trimmed text to the end of that column and empties that input only. Blank text adds nothing.
- Each card is an element with class `card`. Inside: `.card-text`, `.votes` (a number, 0 for a new card), and buttons `.vote` (adds 1), `.left`, `.right` and `.delete`.
  - `.left` and `.right` move the card to the end of the neighbouring column. In the first column `.left` is disabled, and in the last column `.right` is disabled.
  - A card with 3 votes or more also has class `hot`.
- `#hot-only`: a checkbox. While it's checked, only hot cards are shown. `.count` still counts all of them.
- `#summary`: text `C cards, V votes`, over the whole board.
- `#undo`: a button that takes back the last move or delete (one step only). It's disabled when there's nothing to take back. Adding a card or voting doesn't change what it takes back. A card comes back to its old column at its old place, with its current votes. If that place no longer exists, it goes to the end.
- The start: "To do" (no limit) with "Write the spec" (1 vote) and "Call Dana" (0), "Doing" (limit 2) with "Fix the login" (3), and "Done" (no limit) with no cards.
