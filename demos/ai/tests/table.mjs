import { openApp, text, check, rng, run } from './harness.mjs';
const p = await openApp(process.argv[2]);
const m = { rows: Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: 'Item ' + (i + 1), price: ((i + 1) * 7919) % 1000 })), sel: new Set(), sort: null, dir: 1, q: '', ticks: 0 };
const shown = () => {
  const l = m.rows.filter((r) => r.name.toLowerCase().includes(m.q.toLowerCase()));
  if (m.sort) l.sort((a, b) => (a[m.sort] < b[m.sort] ? -1 : a[m.sort] > b[m.sort] ? 1 : 0) * m.dir || a.id - b.id);
  return l;
};
const sum = (l) => l.reduce((s, r) => s + r.price, 0);
const same = (what) => {
  check(p.errors, [], what + ': no errors in the console');
  const l = shown();
  check(p.$$('#rows .row').map((r) => [+r.getAttribute('data-id'), text(p.$('.name', r)), text(p.$('.price', r)), r.classList.contains('selected')]), l.map((r) => [r.id, r.name, String(r.price), m.sel.has(r.id)]), what + ': rows [id, name, price, selected]');
  const s = m.rows.filter((r) => m.sel.has(r.id));
  check(text(p.$('#picked')), `${s.length} selected, sum ${sum(s)}`, what + ': #picked');
  check(text(p.$('#total')), `${l.length} rows, sum ${sum(l)}`, what + ': #total');
  check(text(p.$('#ticks')), String(m.ticks), what + ': #ticks');
  for (const [k, n] of [['name', 'Name'], ['price', 'Price']]) check(text(p.$('#sort-' + k)), n + (m.sort === k ? (m.dir > 0 ? ' ▲' : ' ▼') : ''), what + ': #sort-' + k);
};
const row = (i) => p.$$('#rows .row')[i];
const pick = async (i) => { const id = shown()[i].id; await p.click('.name', row(i)); m.sel.has(id) ? m.sel.delete(id) : m.sel.add(id); };
const plus = async (i) => { const r = shown()[i]; await p.click('.plus', row(i)); r.price++; };
const tick = async () => { await p.click('#tick'); m.ticks++; for (const r of m.rows) if (r.id % 10 === m.ticks % 10) r.price += 5; };
const sort = async (k) => { await p.click('#sort-' + k); if (m.sort === k) m.dir = -m.dir; else { m.sort = k; m.dir = 1; } };
const find = async (q) => { await p.type('#search', q); m.q = q; };
await run(process.argv[2], [
  ['start', async () => same('at the start')],
  ['select and unselect', async () => { await pick(3); same('one selected'); await pick(7); same('two selected'); await pick(3); same('one unselected'); }],
  ['plus changes the price, not the selection', async () => { await plus(7); same('plus on a selected row'); await plus(0); same('plus on another'); }],
  ['tick', async () => { for (let i = 0; i < 9; i++) await tick(); same('nine ticks'); }],
  ['sort', async () => { await sort('price'); same('price up'); await sort('price'); same('price down'); await sort('name'); same('name up'); await sort('name'); same('name down'); await sort('price'); same('price again'); }],
  ['prices move sorted rows', async () => { await tick(); same('tick while sorted'); await plus(50); same('plus while sorted'); }],
  ['a row keeps its element when it moves', async () => { const id = shown()[60].id, el = p.$(`#rows [data-id="${id}"]`); await sort('name'); check(el === p.$(`#rows [data-id="${id}"]`), true, 'the same element shows row ' + id); same('sorted'); }],
  ['search', async () => { await find('item 1'); same('search item 1'); await pick(5); same('select while searching'); await find('zzz'); same('nothing found'); await find(''); same('search cleared'); }],
  ['150 random actions', async () => {
    const r = rng(11);
    for (let i = 0; i < 150; i++) {
      const n = shown().length, a = r(7);
      if (a <= 1 && n) await pick(r(n)); else if (a === 2 && n) await plus(r(n)); else if (a === 3) await tick();
      else if (a === 4) await sort(r(2) ? 'name' : 'price'); else if (a === 5) await find(['', '1', 'ITEM 2', '99', 'm 3'][r(5)]);
      same('random action ' + i + ' (kind ' + a + ')');
    }
  }],
]);
