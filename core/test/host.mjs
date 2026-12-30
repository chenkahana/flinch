// The host without a module: instructions written by hand, on a page made ahead and on an empty one.
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { makePainter } from '../host.js';
const NONE = 0xffffffff, op = (kind, target) => kind * 2 ** 28 + target;
const page = { templates: ['<div class="a" data-f="1 2"><p data-f="3"></p></div>', '<i data-f="1"></i>'], classes: ['a', 'b'], names: ['opacity', 'href', 'hidden'] };
const first = [op(6, 0), 0, NONE, NONE, op(10, 1), 3, 0, op(11, 2), 2, 1, op(1, 3), 5], words = '0.5/xhello';
const body = () => new Window().document.body;

const made = body(), draw = makePainter(made.ownerDocument, made, page, { mark: true });
draw(first, words);
assert.equal(made.innerHTML, '<div class="a" data-f="0 1 2" style="opacity: 0.5;" href="/x"><p data-f="3">hello</p></div>');

// The browser gets that HTML. Taking it over changes nothing, and later edits find their elements.
const served = body();
served.innerHTML = made.innerHTML;
const before = served.firstChild, take = makePainter(served.ownerDocument, served, { ...page, templates: undefined }, { adopt: true });
take(first, words);
assert.equal(served.innerHTML, made.innerHTML);
assert.equal(before.piece, 0);
take([op(10, 1), 0, 0, op(12, 2), 0, 1, op(11, 2), 0, 2, op(1, 3), 2], 'hi');
assert.equal(served.firstChild, before);
assert.equal(before.style.opacity, '');
assert.equal(before.getAttribute('href'), null);
assert.equal(before.getAttribute('hidden'), '');
assert.equal(before.textContent, 'hi');

// A page that doesn't fit the module is refused, not half taken over.
const wrong = body();
wrong.innerHTML = '<p></p>';
assert.throws(() => makePainter(wrong.ownerDocument, wrong, page, { adopt: true })(first, words), /no piece 0/);
console.log('ok: the host draws, marks and adopts');
