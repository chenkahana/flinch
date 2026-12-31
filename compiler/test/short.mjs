// The short ways of writing things: bind, `if` without `else`, changing an item where it's shown, and
// functions that get the state by themselves.
import { Window } from 'happy-dom';
import { build } from '../build.mjs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('./short', import.meta.url)), r = build(dir, { test: true });
if (!r.ok) { console.log(r.errors.join('\n\n')); process.exit(1); }
const window = new Window(), { document } = window, root = document.createElement('div');
document.body.appendChild(root);
const app = await (await import(dir + '/dist/app.js')).mount(root);
const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
let bad = 0, n = 0;
const is = (what, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(`FAIL ${what}\n  expected ${JSON.stringify(want)}\n  but got  ${JSON.stringify(got)}`); } };
const fire = (el, type) => el.dispatchEvent(new window.Event(type, { bubbles: true, cancelable: true }));
const ran = (f) => { Object.assign(app.count, { ran: 0, rows: 0 }); f(); return [app.count.ran, app.count.rows]; };

is('no class', $('main').getAttribute('class'), null);
is('functions read the state, and one another', $('h1').textContent, '3 of 3, 3, 3');
$('#on').click();
is('a checkbox', [$('main').className, $('#on').checked, $('#maybe').textContent], ['on', true, 'a']);
$('#on').click();
is('and back', [$('main').getAttribute('class'), $('#maybe').textContent], [null, '']);
$('#word').value = 'b'; fire($('#word'), 'input');
is('a text', [$('#maybe').textContent, $('#add').textContent], ['b', 'Add B']);
is('a select shows its field', $('#size').value, 'm');
$('#size').value = 'l'; fire($('#size'), 'change');
is('and changes it', [$('#size-is').textContent, $('#size').value], ['l', 'l']);
is('an `if` with a number and no `else`', $('#many').textContent, '');
$('#add').click();
is('a function changes the state through another', [$('h1').textContent, $$('ul li').length, $('#many').textContent], ['4 of 4, 4, 4', 4, '4']);
const line = (i) => $$('ul li')[i], says = (i) => line(i).querySelector('b').textContent;
line(1).querySelector('input').click();
is('bind on an item', [line(1).className, $('h1').textContent, $$('ol li').length], ['done', '3 of 4, 4, 4', 3]);
line(0).querySelector('b').click();
is('an item of a component', [says(0), says(1), $$('ol button')[0].textContent], ['row 1 1 0', 'row 2 0 0', '1']);
line(0).querySelector('b').click(); line(0).querySelector('b').click();
is('a change that looks at the one before it', says(0), 'row 1! 3 1');
$$('ol button')[0].click();
is('an item of a loop', says(0), 'row 1! 13 1');
{ const i = $$('ol .name')[0]; i.value = 'typed'; fire(i, 'input'); is('typing in an item', [says(0), i.value], ['typed 13 1', 'typed']); }
$$('main > div b')[0].click();
is('an item of a sorted copy', says(3), 'b 1 0');
is('one item runs its rows only', ran(() => $$('ol button')[0].click())[1], 2);
{
  const own = (i) => [line(i).querySelector('i').textContent, line(i).querySelector('i').getAttribute('class'), line(i).querySelector('.draft').value];
  is('a first value from a function that reads the state', own(1), ['hi2', null, 'hi2']);
  const d = line(1).querySelector('.draft'); d.value = 'new'; fire(d, 'input'); line(1).querySelector('.sure').click();
  is("bind on a component's own fields", [own(1), own(0)], [['new', 'sure', 'new'], ['hi1', null, 'hi1']]);
  line(1).querySelector('i').click();
  is('its field in a function that changes the state', [says(1), own(1)], ['new 0 0', ['', 'sure', '']]);
}
line(2).querySelector('button').click();
is('removing', $$('ul li').length, 3);
app.close();
console.log(bad ? `${bad} of ${n} failed` : `ok   ${n} checks on the short ways of writing`);
process.exit(bad ? 1 : 0);
