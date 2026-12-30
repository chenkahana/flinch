import { openApp, text, check, rng, run } from './harness.mjs';
const p = await openApp(process.argv[2]);
const m = { items: [['Buy milk', true], ['Walk the dog', false], ['Read a book', false]].map(([t, d]) => ({ t, d })), f: 'all' };
const shown = () => m.items.filter((i) => m.f === 'all' || (m.f === 'completed') === i.d);
const same = (what) => {
  check(p.errors, [], what + ': no errors in the console');
  const rows = p.$$('#list .todo');
  check(rows.map((r) => [text(p.$('.title', r)), p.$('.toggle', r)?.checked, r.classList.contains('is-done')]), shown().map((i) => [i.t, i.d, i.d]), what + ': the list [title, checkbox, is-done]');
  const n = m.items.filter((i) => !i.d).length;
  check(text(p.$('#left')), n === 1 ? '1 item left' : `${n} items left`, what + ': #left');
  check(!!p.$('#clear'), m.items.some((i) => i.d), what + ': #clear is on the page');
  check(['all', 'active', 'completed'].filter((f) => p.$('#' + f).classList.contains('on')), [m.f], what + ': the filter with class on');
};
const row = (i) => p.$$('#list .todo')[i];
await run(process.argv[2], [
  ['start', async () => same('at the start')],
  ['add with the button', async () => { await p.type('#new', '  Pay rent '); await p.click('#add'); m.items.push({ t: 'Pay rent', d: false }); same('after adding'); check(p.$('#new').value, '', 'the input is emptied'); }],
  ['add with Enter, twice the same way', async () => { for (const t of ['One', 'Two']) { await p.type('#new', t); await p.key('#new', 'Enter'); m.items.push({ t, d: false }); same('after Enter'); check(p.$('#new').value, '', 'the input is emptied'); } }],
  ['blank text adds nothing', async () => { await p.type('#new', '   '); await p.click('#add'); same('after a blank add'); await p.type('#new', ''); }],
  ['special characters are text', async () => { const t = '<b>"x" & ${y}</b> שלום'; await p.type('#new', t); await p.click('#add'); m.items.push({ t, d: false }); same('after adding'); check(p.$$('#list .title b').length, 0, 'no HTML from text'); }],
  ['toggle', async () => { await p.click('.toggle', row(1)); m.items[1].d = true; same('after toggling'); await p.click('.toggle', row(0)); m.items[0].d = false; same('after toggling back'); }],
  ['edit and save', async () => { await p.click('.edit', row(2)); check(p.$('.edit-box', row(2))?.value, m.items[2].t, 'the edit box holds the title'); check(!!p.$('.title', row(2)), false, '.title is gone while editing'); await p.type('.edit-box', ' Read two books ', row(2)); await p.key('.edit-box', 'Enter', row(2)); m.items[2].t = 'Read two books'; same('after saving'); check(p.$$('.edit-box').length, 0, 'the edit box is gone'); }],
  ['edit and cancel', async () => { await p.click('.edit', row(1)); await p.type('.edit-box', 'zzz', row(1)); await p.key('.edit-box', 'Escape', row(1)); same('after Escape'); await p.click('.edit', row(1)); check(p.$('.edit-box', row(1))?.value, m.items[1].t, 'editing again starts from the title'); await p.type('.edit-box', '  ', row(1)); await p.key('.edit-box', 'Enter', row(1)); same('after saving blank text'); }],
  ['one edit at a time', async () => { await p.click('.edit', row(0)); await p.click('.edit', row(2)); check(p.$$('.edit-box').length, 1, 'edit boxes'); check(p.$('.edit-box', row(2))?.value, m.items[2].t, 'the second edit box'); await p.key('.edit-box', 'Escape'); same('after both'); }],
  ['filters', async () => { for (const f of ['active', 'completed', 'all', 'completed']) { await p.click('#' + f); m.f = f; same('filter ' + f); } }],
  ['a todo leaves the filtered list', async () => { await p.click('.toggle', row(0)); shown()[0].d = false; same('after toggling in completed'); await p.click('#active'); m.f = 'active'; same('active'); await p.click('.remove', row(1)); m.items.splice(m.items.indexOf(shown()[1]), 1); same('after removing in active'); }],
  ['300 random actions', async () => {
    const r = rng(7);
    for (let i = 0; i < 300; i++) {
      const list = shown(), k = list.length ? r(list.length) : -1, a = r(7);
      if (a === 0) { const t = 'T' + i; await p.type('#new', t); if (r(2)) await p.click('#add'); else await p.key('#new', 'Enter'); m.items.push({ t, d: false }); }
      else if (a <= 2 && k >= 0) { await p.click('.toggle', row(k)); list[k].d = !list[k].d; }
      else if (a === 3 && k >= 0) { await p.click('.remove', row(k)); m.items.splice(m.items.indexOf(list[k]), 1); }
      else if (a === 4 && k >= 0) { await p.click('.edit', row(k)); await p.type('.edit-box', 'E' + i, row(k)); await p.key('.edit-box', r(3) ? 'Enter' : 'Escape', row(k)); if (!p.$('.edit-box')) { const now = text(p.$('.title', row(k))); if (now === 'E' + i) list[k].t = now; } }
      else if (a === 5) { m.f = ['all', 'active', 'completed'][r(3)]; await p.click('#' + m.f); }
      else if (a === 6 && r(4) === 0 && p.$('#clear')) { await p.click('#clear'); m.items = m.items.filter((x) => !x.d); }
      same('random action ' + i + ' (kind ' + a + ')');
    }
  }],
]);
