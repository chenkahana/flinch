// Lists of 1,000 rows, shown and changed in many ways. First: what runs for one change. Then: random
// changes, each time comparing the page with what the state says it should show.
import { Window } from 'happy-dom';
import { build } from '../build.mjs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('./lists', import.meta.url));
const r = build(dir);
if (!r.ok) { console.log(r.errors.join('\n\n')); process.exit(1); }
const { mount } = await import(dir + '/dist/app.js');
const open = async () => { const window = new Window(), root = window.document.createElement('div'); window.document.body.appendChild(root); const app = await mount(root); return { window, root, app, send: app.send }; };
let bad = 0, n = 0;
const is = (what, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(`FAIL ${what}\n  expected ${JSON.stringify(want)}\n  but got  ${JSON.stringify(got)}`); } };

// ---- What runs, as [components, rows, changes to the page]
const p = await open(), { root, app, send } = p, $ = (s) => root.querySelector(s);
const runs = (f) => { Object.assign(app.count, { ran: 0, rows: 0, edits: 0 }); f(); return [app.count.ran, app.count.rows, app.count.edits]; };
const did = (name, text) => runs(() => send(name, text));
send('add', '1000');
is('one item, in a loop', did('bump', '500'), [1, 1, 1]);
is('one item, by its place', did('place', '501'), [1, 1, 1]);
is('one item, in a function', did('rename', '500'), [1, 1, 1]);
is('one item, with a method of its own', did('flip', '500'), [1, 1, 1]);
is('one item, from an event in its row', runs(() => $('li:nth-child(400) button').click()), [1, 1, 1]);
is('an item that isn\'t there', did('bump', '9999'), [0, 0, 0]);
is('a new item for the same key', did('fresh', '500').slice(0, 2), [1, 1000]);
is('picking the first', did('pick', '20'), [1, 1, 1]);
is('picking another', did('pick', '700'), [2, 2, 2]);
is('picking none', did('pick', ''), [1, 1, 1]);
const typing = () => { $('#word').value += 'a'; $('#word').dispatchEvent(new p.window.Event('input', { bubbles: true })); };
is('something beside the list', runs(typing), [1, 0, 1]);
is('one more item', did('add', '1').slice(0, 2), [1, 1001]);
is('one item less', did('remove', '1001').slice(0, 2), [0, 1000]);
const way = (w) => { send('way', w); };
way('Filter');
is('a filter: an item that stays', did('bump', '500'), [1, 1, 1]);
send('hide');
is('a filter: an item that goes', did('flip', '500'), [0, 1, 1]);
is('a filter: an item that comes back', did('flip', '500').slice(0, 2), [1, 1]);
send('hide');
way('Around');
is('between other things, beside another list', did('flip', '501').slice(1), [2, 1]);
way('Inline');
is('a row without a component', did('rename', '500'), [0, 1, 1]);
is('a row without a component: picking', did('pick', '20'), [0, 1, 1]);
is('a row without a component: picking another', runs(() => $('li:nth-child(700) button').click()), [0, 2, 2]);
{ // What a row's input shows follows the row when the row moves.
  const input = $('li:nth-child(300) input'), was = input.value;
  send('turn');
  input.value = 'far too long for it'; input.dispatchEvent(new p.window.Event('input', { bubbles: true }));
  is('a moved row puts its input back to the state', [$('li:nth-child(701) input') === input, input.value], [true, was]);
  send('turn');
  const ends = [$('li:first-child'), $('li:last-child')];
  send('trade');
  is('rows that change places by hand keep their elements', [$('li:last-child') === ends[0], $('li:first-child') === ends[1]], [true, true]);
  send('trade');
}
way('Nested');
is('a list in an item', did('tag', '5000'), [1, 1, 1]);
way('Rows');
is('several elements for an item', did('flip', '500').slice(0, 2), [0, 1]);
way('Given');
is('with a value from the component', did('rename', '500'), [0, 1, 1]);
way('ById');
is('a component that looks its item up', did('bump', '500'), [1, 0, 1]);
send('pick', '30');
is('and asks whether it\'s the picked one', did('pick', '31'), [2, 0, 2]);
way('Sorted');
is('a sorted copy runs its component, compares each row, and runs one', did('rename', '500'), [2, 0, 1]);
way('Kept');
is('a filtered copy compares each row, and runs one', did('rename', '499'), [1, 0, 1]);
way('Grid');
is('a list of numbers', did('cell', '2'), [1, 0, 1]);
app.close();

// ---- Never old data
const ways = ['Plain', 'Filter', 'Around', 'Inline', 'Nested', 'Rows', 'Given', 'ById', 'Sorted', 'Kept', 'Grid'];
let seed = +(process.argv[2] ?? 1);
const rnd = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; };
/** What each way should show, worked out from the state alone. */
const line = (x, on) => `${on ? 'on' : ''}[${x.name} ${x.n}${x.done ? ' done' : ''}+]`;
const expected = {
  Plain: (s) => s.items.map((x) => line(x, s.picked === x.id)),
  Filter: (s) => s.items.filter((x) => !s.hide || !x.done).map((x) => line(x)),
  Around: (s) => (s.items.length ? [`[${s.items.length} items]`, ...s.items.filter((x) => x.done || s.hide).map((x) => line(x)), '[and]', ...s.items.filter((x) => x.n > 5).map((x) => `[${x.name}]`), '[end]'] : ['[nothing]']),
  Inline: (s) => s.items.map((x) => `${s.picked === x.id ? 'on' : ''}[${x.n}pick]${x.name}${x.n > 5 ? 'B' : 'I'}`),
  Nested: (s) => s.items.map((x) => `[${x.name}${x.tags.map((t) => t[0]).join('')}]${x.tags.map((t) => t[1])}`),
  Rows: (s) => s.items.flatMap((x) => [`[${x.name}]`, ...(x.done ? [`[${x.n}]`, '[done]'] : [])]),
  Given: (s) => s.items.map((x) => `${s.mark}[${x.name}${s.hide ? '' : '.'}]`),
  ById: (s) => s.items.map((x) => `${s.picked === x.id ? 'on' : ''}[${x.name} ${x.n}]`),
  Sorted: (s) => [...s.items].sort((a, b) => a.n - b.n || a.id - b.id).map((x) => line(x, s.picked === x.id)),
  Kept: (s) => s.items.filter((x) => !x.done).map((x) => line(x)),
  Grid: (s) => s.cells.map((c) => `[${c}]`),
};
const shows = (root, way) => [...root.querySelector('ul, dl').children].map((e) => `${e.className}[${e.textContent}]` + (way === 'Inline' ? e.querySelector('input').value + e.querySelector('b, i').tagName : way === 'Nested' ? [...e.children].map((b) => b.className === 'on') : ''));
let steps = 0;
for (const w of ways) {
  const { root, app, send, window } = await open();
  send('add', '12'); send('way', w);
  const seen = () => {
    send('show');
    const [items, picked, hide, mark, cells] = root.querySelector('pre').textContent.split('|');
    send('show');
    return { items: items ? items.split(';').map((t) => { const [id, name, k, done, tags] = t.split(','); return { id: +id, name, n: +k, done: done === 'true', tags: tags ? tags.split('/').map((g) => { const [i, on] = g.split(':'); return [i, on === 'true']; }) : [] }; }) : [], picked: +picked, hide: hide === 'true', mark, cells: cells.split(',').map(Number) };
  };
  let state = seen();
  for (let round = 0; round < 250; round++) {
    // Most rounds change items only, so that rows go on for long without their list.
    const past = [], calm = rnd(4) > 0;
    for (let k = 1 + rnd(5); k; k--) {
      const some = () => String((state.items[rnd(state.items.length || 1)] ?? { id: 1 }).id);
      const one = ['bump', 'place', 'rename', 'flip', 'untag', 'fresh', 'insert', 'remove', 'pick'], bare = ['turn', 'trade', 'hide', 'mark'];
      const q = calm ? [0, 1, 2, 3, 3, 3, 4, 8, 16, 20, 22][rnd(11)] : rnd(24);
      let a;
      if (q < 9) a = [one[q], some()]; else if (q < 13) a = [bare[q - 9]]; else if (q < 16) a = ['add', String(rnd(3))];
      else if (q < 18) a = ['tag', `${some()}${rnd(2)}`]; else if (q === 18) a = ['cell', String(rnd(9))]; else if (q === 19 && !rnd(6)) a = ['empty']; else if (q === 20) a = ['pick', ''];
      else if (q === 21) a = ['whole', some()];
      else { const all = [...root.querySelectorAll('button, li input')], b = all[rnd(all.length || 1)]; if (!b) continue; past.push(['press', b.outerHTML]); if (b.tagName === 'BUTTON') b.click(); else { b.value += 'z'; b.dispatchEvent(new window.Event('input', { bubbles: true })); } steps++; continue; }
      if (a[0] === 'whole' && state.items.some((x) => x.id > 4000)) continue;
      past.push(a); send(...a); steps++;
    }
    state = seen();
    const want = expected[w](state), got = shows(root, w);
    if (JSON.stringify(want) !== JSON.stringify(got)) { is(`${w}, round ${round}, after ${JSON.stringify(past)}`, got, want); break; }
  }
  n++;
  send('empty'); send('add', '3'); send('empty');
  is(`${w}: nothing is left behind`, app.count.components <= 8, true);
  app.close();
}
console.log(bad ? `${bad} of ${n} failed` : `ok   ${n} checks on lists, with ${steps} random changes`);
process.exit(bad ? 1 : 0);
