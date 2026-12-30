# App: thread

One page with a discussion: comments with replies, to any depth. Elements must have exactly these ids and classes, because an automated test uses them. Extra elements are fine.

- `#thread`: holds the top comments, in order. Each comment, at any depth, is an element with class `comment` and attribute `data-id`. Its own parts come before its replies:
  - `.author`, `.text`, and `.score` (a number).
  - `.up` and `.down`: buttons that vote. Pressing `.up` adds 1 to the score; pressing it again takes that vote back. The same for `.down`, with -1. Pressing the other one switches the vote, so the score moves by 2. The button of the vote that's in place has class `on`.
  - `.reply`: a button that opens a reply box under this comment, or closes it if it's open. At most one box is open on the page. The box has a text input `.reply-text` and a button `.send`. Pressing the button, or Enter in the input, adds a reply with the trimmed text by the author "me", score 0, after the comment's other replies, and closes the box. Blank text does nothing and the box stays open. A newly opened box is empty.
  - `.fold`: a button that hides or shows the replies, only on comments that have replies. Its text is `−` (a minus sign, U+2212) when they show, and `+N` when they're hidden, where N counts all hidden comments below it, at every depth. A reply to a folded comment is added and stays hidden.
  - `.replies`: holds the replies, only on the page when there are some and they aren't folded.
  - `.delete`: a button that deletes the comment. If it has replies, it stays, its text becomes `[deleted]`, its author `[deleted]`, and its `.reply` and `.delete` buttons go, along with its reply box if it was open. If it has none, it leaves the page.
- `#count`: text `1 comment` or `N comments`: all comments on the page or hidden, without the ones marked `[deleted]`.
- `#sort-old` and `#sort-top`: buttons, the chosen one has class `on`. `old` (at the start) shows comments in the order they were added. `top` shows the highest score first at every depth, and equal scores in the order they were added.
- New comments get the next free id, starting from 6.
- The start: comment 1 by "ana", "First!", score 2, with replies 2 by "ben", "Welcome", score 1, and 3 by "cho", "Hi both", score 5. Reply 3 has a reply 4 by "ana", "Hi cho", score 0. Then comment 5 by "dev", "Any news?", score 3.
