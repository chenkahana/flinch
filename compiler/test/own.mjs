// State that belongs to one component. First: what runs for one change, and what a copy starts with.
// Then: random changes to the list and to the rows' own state, each compared with a plain model.
import { Window } from 'happy-dom';
import { build } from '../build.mjs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('./own', import.meta.url));
const r = build(dir);
if (!r.ok) { console.log(r.errors.join('\n\n')); process.exit(1); }
const { mount } = await import(dir + '/dist/app.js');
const open = async () => {
  const window = new Window(), root = window.document.createElement('div'); window.document.body.appendChild(root);
  const app = await mount(root), $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const type = (el, text) => { el.value = text; el.dispatchEvent(new window.Event('input', { bubbles: true })); };
  return { app, send: app.send, $, $$, type, text: (s) => $(s).textContent, texts: (s) => $$(s).map((e) => e.textContent) };
};
let bad = 0, n = 0;
const is = (what, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(`FAIL ${what}\n  expected ${JSON.stringify(want)}\n  but got  ${JSON.stringify(got)}`); } };

// ---- What runs, as [components, rows, changes to the page]
{
  const { app, send, $, $$, type, text, texts } = await open();
  const runs = (f) => { Object.assign(app.count, { ran: 0, rows: 0, edits: 0 }); f(); return [app.count.ran, app.count.rows, app.count.edits]; };
  send('add', '1000');
  const row = (i) => $$('ul > li')[i], own = (i) => [...row(i).children].map((e) => e.value || e.textContent);
  is('one copy changes, out of 1,000 rows', runs(() => row(500).querySelector('button').click()), [1, 0, 1]);
  is('only that copy', [own(499)[0], own(500)[0], own(501)[0]], ['0', '1', '0']);
  is('typing in a row', runs(() => type(row(500).querySelector('input'), 'hello')), [1, 0, 1]);
  is('a field that nothing shows', runs(() => $('#unseen').click()), [0, 0, 0]);
  is('a field of App runs App, and nothing inside it', [runs(() => $('#open').click()), text('#open')], [[1, 0, 1], 'close']);
  is('a field that only a list shows runs the list, and not its component', runs(() => $('#mark').click()), [0, 1000, 1000]);
  is('two copies side by side', [runs(() => $$('.counter')[1].click()), texts('.counter')], [[2, 0, 2], ['a 0', 'b 1']]);
  is('an event can change the state too', text('#log'), 'b1');
  $('#grow').click(); $('#grow').click();
  is('a function that changes a field, and a loop over a field', [texts('#grown b'), text('#times')], [['0w', '1w'], '2']);
  type($('#word'), 'long'); is('a loop that shows another field', texts('#grown b'), ['0long', '1long']);
  type($('#word'), 'too long'); is('an input goes back when the event refuses', $('#word').value, 'long');
  $('#grow').click(); $('#grow').click(); $('#grow').click();
  is('an event that returns early keeps what it changed', [texts('#grown b'), text('#times')], [[], '4']);

  // ---- What a copy starts with, and when it starts again
  type(row(0).querySelector('input'), 'a new name'); row(0).querySelector('button').click();
  is('a field in a `let`', own(0), ['1', 'a new name', 'i1!', 'i1/']);
  send('bump', '1');
  is('a value that changes later doesn\'t reach a first value', own(0), ['1', 'a new name', 'i1+!', 'i1/']);
  row(0).querySelector('s').click();
  is('own state in a call that changes the state', own(0), ['2', 'saved', 'a new name', 'i1/']);
  send('fresh', '1');
  is('another item with the same key is the same copy', own(0), ['2', 'saved', 'new', 'i1/']);
  const first = row(0); send('turn');
  is('it moves with its key', [row(999) === first, own(999)], [true, ['2', 'saved', 'new', 'i1/']]);
  send('trade'); is('also when two items change places by hand', own(0), ['2', 'saved', 'new', 'i1/']);
  send('remove', '1'); send('first', '1');
  is('it starts again when it was away', own(0), ['0', 'f1', 'f1', 'f1/b1']);
  $('#who').click(); is('a component with one key', text('#who'), 'note 1!');
  send('who', '2'); is('another key, another copy', text('#who'), 'note 2');
  send('who', '1'); is('and the first one is gone', text('#who'), 'note 1');
  is('a tree', texts('.tree a'), ['1-', '2+', '4+']);
  $$('.tree a')[1].click(); $$('.tree a')[2].click();
  is('each branch opens by itself', texts('.tree a'), ['1-', '2-', '3-', '4+']);
  $$('.tree a')[0].click(); $$('.tree a')[0].click();
  is('and closes with the one around it', texts('.tree a'), ['1-', '2+', '4+']);
  app.close();
}

// ---- The example, pressed through
{
  const example = fileURLToPath(new URL('../../examples/editing', import.meta.url)), r = build(example);
  is('the example builds', r.errors, []);
  const window = new Window(), root = window.document.createElement('div'); window.document.body.appendChild(root);
  const app = await (await import(example + '/dist/app.js')).mount(root), rows = () => [...root.querySelectorAll('li')], input = (i) => rows()[i].querySelector('input');
  const fire = (el, type, more) => el.dispatchEvent(new window[type === 'keydown' ? 'KeyboardEvent' : 'Event'](type, { bubbles: true, cancelable: true, ...more }));
  const type = (i, text) => { input(i).value = text; fire(input(i), 'input'); }, edit = (i) => rows()[i].querySelector('button').click();
  edit(0); edit(1); type(0, 'Buy bread'); type(1, 'Call Noa');
  root.querySelector('main > button').click();
  is('two rows being edited keep what was typed when the list turns around', rows().map((e) => e.querySelector('input')?.value), [undefined, 'Call Noa', 'Buy bread']);
  fire(rows()[2].querySelector('form'), 'submit'); fire(input(1), 'keydown', { key: 'Escape' });
  is('one is saved and one is given up', rows().map((e) => e.textContent), ['Book a tableEdit', 'Call DanaEdit', 'Buy breadEdit']);
  edit(1); is('and it starts from the name again', input(1).value, 'Call Dana');
  type(1, ' '); fire(rows()[1].querySelector('form'), 'submit'); is('an empty name isn\'t saved', input(1).value, ' ');
  app.close();
}

// ---- Nothing is left behind
{
  const { app, send, $$, type } = await open(), seen = [];
  for (let k = 0; k < 60; k++) {
    send('add', '100');
    for (const e of $$('li input').slice(0, 20)) type(e, 'x'.repeat(2000));
    if (k % 2) send('way', k % 4 === 1 ? 'Inside' : 'Plain');
    send('empty');
    if (k % 20 === 19) seen.push(app.memory());
  }
  is('6,000 rows that came and went leave no memory behind', seen[2], seen[0]);
  app.close();
}

// ---- Always the same as a model
let seed = +(process.argv[2] ?? 1), steps = 0;
const rnd = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; };
for (const way of ['Plain', 'Filter', 'Sorted', 'Kept', 'Inside', 'Two']) {
  const { app, send, $$, type } = await open();
  const s = { items: [], next: 1, hide: false, way: 'Plain', log: '' };
  let copies = new Map();
  const start = { Row: (x) => ({ n: 0, draft: x.name, from: `${x.name}/${s.log}` }), Other: (x) => ({ on: false, tags: [`t${x.id}`], best: x.id }) };
  /** The components that should be on the page, in order. */
  const rows = {
    Plain: () => s.items.map((x) => ['Row', x]),
    Filter: () => s.items.filter((x) => !s.hide || !x.done).map((x) => ['Row', x]),
    Sorted: () => [...s.items].sort((a, b) => a.n - b.n || a.id - b.id).map((x) => ['Row', x]),
    Kept: () => s.items.filter((x) => !x.done).map((x) => ['Row', x]),
    Inside: () => s.items.flatMap((x) => [['Other', x], ['Row', x]]),
    Two: () => s.items.map((x) => [x.done ? 'Other' : 'Row', x]),
  };
  const shown = () => rows[s.way]();
  const settle = () => { const now = new Map(); for (const [c, x] of shown()) now.set(c + x.id, copies.get(c + x.id) ?? start[c](x)); copies = now; };
  const want = () => shown().map(([c, x]) => { const o = copies.get(c + x.id); return c === 'Row' ? [String(o.n), o.draft, x.name + (o.draft.length > 8 ? '!' : ''), o.from] : [o.on ? 'on' : 'off', `${o.tags.join(',')} ${o.best ?? 0}`]; });
  const onPage = () => $$('ul li').filter((e) => e.firstElementChild.localName === 'button');
  const got = () => onPage().map((e) => [...e.children].map((c) => c.value || c.textContent));
  const at = (id) => s.items.find((x) => x.id === id), some = () => (s.items.length ? s.items[rnd(s.items.length)].id : 1);
  const add = (k) => { for (; k; k--, s.next++) s.items.push({ id: s.next, name: `i${s.next}`, n: s.next * 7 % 10, done: s.next % 3 === 0 }); };
  const acts = {
    add: () => { const k = rnd(4); add(k); return String(k); },
    first: () => { const id = 5000 + rnd(3); if (at(id)) return null; s.items.unshift({ id, name: `f${id}`, n: 3, done: false }); return String(id); },
    remove: () => { const id = some(); s.items = s.items.filter((x) => x.id !== id); return String(id); },
    flip: () => { const id = some(), x = at(id); if (x) x.done = !x.done; return String(id); },
    bump: () => { const id = some(), x = at(id); if (x) { x.n += 3; x.name += '+'; } return String(id); },
    fresh: () => { const id = some(), x = at(id); if (x) Object.assign(x, { name: 'new', n: 0, done: false }); return String(id); },
    turn: () => { s.items.reverse(); return ''; },
    trade: () => { const l = s.items; if (l.length > 1) [l[0], l[l.length - 1]] = [l[l.length - 1], l[0]]; return ''; },
    swap: () => { const l = s.items; if (l.length > 2) [l[0], l[2]] = [l[2], l[0]]; return ''; },
    hide: () => { s.hide = !s.hide; return ''; },
    empty: () => { if (rnd(8)) return null; s.items = []; return ''; },
  };
  const names = Object.keys(acts), past = [];
  s.way = way; send('way', way); add(8); send('add', '8'); settle();
  for (let k = 0; k < 700; k++) {
    if (rnd(2) && copies.size) {
      // Something in one copy.
      const list = shown(), i = rnd(list.length), [c, x] = list[i], o = copies.get(c + x.id), el = onPage()[i], q = rnd(3);
      past.push([c, x.id, q]);
      if (c === 'Other') { o.on = !o.on; o.tags.push('x'); o.best = null; el.querySelector('button').click(); }
      else if (q === 0) { o.n++; el.querySelector('button').click(); }
      else if (q === 1) { o.draft += 'z'; type(el.querySelector('input'), o.draft); }
      else { x.name = o.draft; o.draft = 'saved'; o.n *= 2; el.querySelector('s').click(); }
    } else {
      const name = names[rnd(names.length)], arg = acts[name]();
      if (arg === null) continue;
      past.push([name, arg]); send(name, arg);
    }
    steps++; settle();
    const a = JSON.stringify(want()), b = JSON.stringify(got());
    if (a !== b) { is(`${way}, step ${k}, after ${JSON.stringify(past.slice(-6))}`, JSON.parse(b), JSON.parse(a)); break; }
  }
  n++;
  app.close();
}
console.log(bad ? `${bad} of ${n} failed` : `ok   ${n} checks on components' own state, with ${steps} random changes`);
process.exit(bad ? 1 : 0);
