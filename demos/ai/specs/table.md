# App: table

One page with a live table. Elements must have exactly these ids and classes, because an automated test uses them. Extra elements are fine.

- 200 rows. For id 1 to 200: name is `Item ` followed by the id, price is `(id * 7919) % 1000`, a whole number.
- `#rows`: holds the rows, each an element with class `row` and attribute `data-id` with its id. Inside: `.name`, `.price` (the number alone) and `.plus`, a button that adds 1 to that row's price and does not change the selection.
- Clicking anywhere else in a row selects it, or unselects it if it was selected. Several can be selected. A selected row also has class `selected`. A row stays selected when it's sorted, or hidden by the search.
- `#picked`: text `K selected, sum S`, where S is the current sum of the selected rows' prices, hidden rows included.
- `#sort-name` and `#sort-price`: buttons. The first press sorts by it, smallest first; another press on the same one turns the order around. Their text is `Name` and `Price`, followed by ` ▲` (smallest first) or ` ▼` when it's the current sort. Names sort as text ("Item 10" before "Item 2"). Equal prices are ordered by id, smallest first, in both directions. At the start nothing is sorted: rows are in id order.
- `#search`: a text input. Only rows whose name contains the text, ignoring case, are shown. It filters while typing.
- `#total`: text `N rows, sum S` for the rows that are shown.
- `#tick`: a button. Each press is a market tick: tick number t (1, 2, 3 …) adds 5 to the price of every row where `id % 10 == t % 10`. `#ticks` shows how many ticks there have been.
- Every number and the sort order are always up to date with the prices.
