// Presses the page the way a reader would, with the events a browser sends, and waits until the
// page shows the result. Used by the checks, the measurements and the demo page.
const fire = (el, type, more) => {
  const E = el.ownerDocument.defaultView;
  const init = { bubbles: true, cancelable: true, view: E, ...more };
  el.dispatchEvent(E.MouseEvent ? new E.MouseEvent(type, init) : { type, ...init });
};
export const lineAt = (row) => ({ row, num: row.children[0].querySelector('button'), code: row.children[1], plus: row.querySelector('.plus') });
export const isPicked = (row) => row.className.includes('picked');
// A change of height can push a row out of a page that keeps only the visible ones.
const gone = (row) => row.isConnected === false;
export const steps = {
  /** Mouse down and up on a line number. */
  pick(row) { const { num } = lineAt(row); fire(num, 'mousedown'); fire(num, 'mouseup'); return () => isPicked(row); },
  press(row) { fire(lineAt(row).num, 'mousedown'); return () => isPicked(row); },
  /** The pointer moves from one row's number to another's while pressed. */
  over(from, to) { const a = lineAt(from).num, b = lineAt(to).num; fire(a, 'mouseout', { relatedTarget: b }); fire(b, 'mouseover', { relatedTarget: a }); return () => isPicked(to); },
  release(row) { fire(lineAt(row).num, 'mouseup'); return () => true; },
  open(row) { fire(lineAt(row).plus, 'click'); return () => gone(row) || row.querySelector('.editor') !== null; },
  cancel(row) { fire(row.querySelector('.editor').children[1], 'click'); return () => gone(row) || row.querySelector('.editor') === null; },
  save(row, text) { row.querySelector('textarea').value = text; fire(row.querySelector('.save'), 'click'); return () => gone(row) || row.querySelector('.editor') === null && row.querySelector('.thread') !== null; },
  fold(head) { const was = head.className; fire(head.querySelector('button'), 'click'); return () => head.className !== was; },
};
/**
 * Waits for the page to show the result, and says how many tasks it had to wait for.
 * React finishes a click in a microtask, so those run first. Only work that a version really puts
 * off to a later task, like React's drag, has to wait, with `later` saying how.
 */
export async function until(check, later, tries = 100000) {
  for (let i = 0; i < 20; i++) { if (check()) return 0; await null; }
  let waits = 0;
  while (!check()) { if (++waits > tries) throw new Error('the page never showed the result'); await new Promise(later); }
  return waits;
}

/** For `until` in a real browser: goes on the moment something in `root` changes, before the browser
    can draw it. Waiting for one more task instead would charge a late version for its own drawing. */
export const onChange = (root) => (go) => {
  const watch = new MutationObserver(done), limit = setTimeout(done, 1000);
  function done() { watch.disconnect(); clearTimeout(limit); go(); }
  watch.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
};
