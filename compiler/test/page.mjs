// What `flinch build` writes and how the page is put together: the first page's HTML, pieces that are
// complete before they go on the page, lists that are emptied in one step, and events that the browser
// sends while the page is painted.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Window } from 'happy-dom';
import { build } from '../build.mjs';

const APP = `struct Row { id: u32, name: str }
state {
    rows: Vec<Row> = [Row { id: 1, name: "a & <b>" }, Row { id: 2, name: "two" }]
    next: u32 = 3
    size: str = "l"
    open: bool = true
    left: u32 = 0
}
fn add(mut state: State, n: u32) { for _ in 0..n { state.rows.push(Row { id: state.next, name: "row \${state.next}" }); state.next += 1 } }
component App() {
    <main title={"\\"quoted\\""}>
        <select value={state.size} onchange={state.size = event.value}>{for s in ["s", "m", "l"] { <Size key={s} name={s} /> }}</select>
        <ul>{for r in state.rows { <Line key={r.id} row={r} /> }}</ul>
        <ol><li>first</li>{for r in state.rows { <li key={r.id}>{r.name}</li> }}<li>last</li></ol>
        {if state.open { <input id="word" onblur={state.left += 1} /> }}
        <p>{state.left}</p>
        <button id="add" onclick={add(mut state, 3)}>add</button>
        <button id="clear" onclick={state.rows.clear()}>clear</button>
        <button id="close" onclick={state.open = false}>close</button>
        <button id="mix" onclick={
            state.rows.swap(0, 2)
            let _ = state.rows.try_remove(1)
            state.rows.insert(1, Row { id: 99, name: "between" }) catch { _ => {} }
            add(mut state, 2)
        }>mix</button>
    </main>
}
component Size(name: str) { <option value={name}>{name.upper()}</option> }
component Line(row: Row) { <li><b>{row.id}</b> {row.name}</li> }
style { ul > li { color: red } }
`;
const dir = mkdtempSync(path.join(tmpdir(), 'flinch-page-'));
mkdirSync(dir + '/src');
writeFileSync(dir + '/src/app.flinch', APP);
writeFileSync(dir + '/index.html', '<!doctype html><title>x</title><div id="app"><!--flinch--></div>');
const r = build(dir, { release: true });
if (!r.ok) { console.log(r.errors.join('\n\n')); process.exit(1); }

let bad = 0, n = 0;
const is = (what, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(`FAIL ${what}\n  expected ${JSON.stringify(want)}\n  but got  ${JSON.stringify(got)}`); } };
const window = new Window(), { document } = window;
document.write(readFileSync(dir + '/dist/index.html', 'utf8'));
const root = document.querySelector('#app'), $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)], texts = (s) => $$(s).map((e) => e.textContent);
const shape = (e) => [e.localName, e.getAttribute('title'), e.textContent, [...e.children].filter((c) => c.localName !== 'style').map(shape)];

const before = shape($('main'));
is('the first page is there without the app', texts('ul li'), ['1 a & <b>', '2 two']);
is('its styles too', $('style').textContent.trim(), 'ul > li { color: red }');
is('an attribute with quotes', $('main').title, '"quoted"');

const app = await (await import(dir + '/dist/app.js')).mount(root);
is('the app shows the same page', shape($('main')), before);
is('once', [$$('main').length, $$('style').length, document.head.querySelectorAll('style').length], [1, 0, 1]);
is('a select shows its value although its options are components', $('select').value, 'l');

// A new row has its texts before it's on the page.
const insert = window.Node.prototype.insertBefore, seen = [];
window.Node.prototype.insertBefore = function (c, next) { if (this.isConnected && this.localName === 'ul') seen.push(c.textContent); return insert.call(this, c, next); };
$('#add').click();
is('rows go on the page complete, from the first to the last', seen.filter(Boolean), ['3 row 3', '4 row 4', '5 row 5']);
window.Node.prototype.insertBefore = insert;
const same = (what) => is(what, texts('ol li').slice(1, -1), texts('ul li').map((t) => t.replace(/^\d+ /, '')));
same('both lists');
const third = $$('ul li')[2];
$('#mix').click();
is('swapped, one out, one in between, two at the end', texts('ul b'), ['3', '99', '1', '4', '5', '6', '7']);
is('a row that moved is the same element', $$('ul li')[0] === third, true);
same('both lists after that');
const removed = window.Element.prototype.remove; let one = 0;
window.Element.prototype.remove = function () { one++; return removed.call(this); };
$('#clear').click();
window.Element.prototype.remove = removed;
is('a list that is alone in its element is emptied in one step, one with neighbours row by row', [$$('ul li').length, texts('ol li'), one], [0, ['first', 'last'], 7]);
$('#add').click();
is('and filled again', [texts('ul b'), texts('ol li')], [['8', '9', '10'], ['first', 'row 8', 'row 9', 'row 10', 'last']]);

// Browsers send `blur` when a field that has the cursor goes, in the middle of painting.
window.Element.prototype.remove = function () { this.dispatchEvent(new window.Event('blur')); return removed.call(this); };
$('#close').click();
window.Element.prototype.remove = removed;
is('an event while the page is painted waits, and one from a field that is gone does nothing', [$('#word'), $('p').textContent], [null, '0']);
$('#add').click();
is('and the app goes on', $$('ul li').length, 6);
app.close();
is('closed', [root.innerHTML, document.head.querySelectorAll('style').length], ['', 0]);
console.log(bad ? `${bad} of ${n} failed` : `ok   ${n} checks on what a build writes and how the page is painted`);
process.exit(bad ? 1 : 0);
