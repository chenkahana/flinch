import { openApp, text, check, rng, run } from './harness.mjs';
const p = await openApp(process.argv[2]);
let id = 0; const card = (t, v = 0) => ({ id: id++, t, v });
const m = { cols: [{ n: 'To do', l: 0, c: [card('Write the spec', 1), card('Call Dana')] }, { n: 'Doing', l: 2, c: [card('Fix the login', 3)] }, { n: 'Done', l: 0, c: [] }], hot: false, undo: null };
const vis = (c) => c.c.filter((x) => !m.hot || x.v >= 3);
const same = (what) => {
  check(p.errors, [], what + ': no errors in the console');
  check(p.$$('#board .column').map((e) => ({ name: text(p.$('.column-name', e)), count: text(p.$('.count', e)), over: e.classList.contains('over') || !!p.$('.over', e), cards: p.$$('.cards .card', e).map((c) => [text(p.$('.card-text', c)), text(p.$('.votes', c)), c.classList.contains('hot'), !!p.$('.left', c).disabled, !!p.$('.right', c).disabled]) })),
    m.cols.map((c, i) => ({ name: c.n, count: c.l ? `${c.c.length}/${c.l}` : String(c.c.length), over: !!c.l && c.c.length > c.l, cards: vis(c).map((x) => [x.t, String(x.v), x.v >= 3, i === 0, i === m.cols.length - 1]) })), what + ': the board (cards are [text, votes, hot, left disabled, right disabled])');
  const all = m.cols.flatMap((c) => c.c);
  check(text(p.$('#summary')), `${all.length} cards, ${all.reduce((s, c) => s + c.v, 0)} votes`, what + ': #summary');
  check(!!p.$('#undo').disabled, !m.undo, what + ': #undo is disabled');
};
const col = (i) => p.$$('#board .column')[i], el = (i, k) => p.$$('.card', col(i))[k];
const add = async (i, t, enter) => { await p.type('.new-card', t, col(i)); if (enter) await p.key('.new-card', 'Enter', col(i)); else await p.click('.add-card', col(i)); if (t.trim()) { m.cols[i].c.push(card(t.trim())); check(p.$('.new-card', col(i)).value, '', 'the input is emptied'); } };
const vote = async (i, k) => { const c = vis(m.cols[i])[k]; await p.click('.vote', el(i, k)); c.v++; };
const take = (i, c) => { const at = m.cols[i].c.indexOf(c); m.cols[i].c.splice(at, 1); return at; };
const move = async (i, k, d) => { const c = vis(m.cols[i])[k]; await p.click(d < 0 ? '.left' : '.right', el(i, k)); const at = take(i, c); m.cols[i + d].c.push(c); m.undo = { c, i, at }; };
const del = async (i, k) => { const c = vis(m.cols[i])[k]; await p.click('.delete', el(i, k)); m.undo = { c, i, at: take(i, c) }; };
const undo = async () => { await p.click('#undo'); const u = m.undo; m.undo = null; for (const c of m.cols) { const at = c.c.indexOf(u.c); if (at >= 0) c.c.splice(at, 1); } m.cols[u.i].c.splice(Math.min(u.at, m.cols[u.i].c.length), 0, u.c); };
await run(process.argv[2], [
  ['start', async () => same('at the start')],
  ['add cards', async () => { await add(2, ' Ship it ', false); same('added with the button'); await add(1, 'Second', true); same('added with Enter'); await add(1, 'Third', true); same('over the limit'); await add(0, '  ', false); same('blank'); }],
  ['adding empties only its own input', async () => { await p.type('.new-card', 'half', col(0)); await add(2, 'Other', true); check(p.$('.new-card', col(0)).value, 'half', "the first column's input"); same('after'); await p.type('.new-card', '', col(0)); }],
  ['vote', async () => { await vote(0, 0); await vote(0, 0); same('three votes'); await vote(2, 0); same('one vote'); }],
  ['move and undo', async () => { await move(0, 0, 1); same('moved right'); await undo(); same('undone'); await move(1, 1, -1); same('moved left'); await vote(0, 2); same('voted after moving'); await undo(); same('undone, votes kept'); }],
  ['delete and undo', async () => { await del(1, 0); same('deleted'); await add(1, 'New one', true); same('added after deleting'); await undo(); same('undone'); }],
  ['only hot cards', async () => { await p.click('#hot-only'); m.hot = true; same('hot only'); await move(0, 0, 1); same('moved while filtered'); await undo(); same('undone while filtered'); await p.click('#hot-only'); m.hot = false; same('all again'); }],
  ['300 random actions', async () => {
    const r = rng(5);
    for (let i = 0; i < 300; i++) {
      const a = r(9), c = r(3), n = vis(m.cols[c]).length;
      if (a <= 1) await add(c, ['A' + i, ' '][r(6) === 0 ? 1 : 0], !!r(2)); else if (a <= 3 && n) await vote(c, r(n));
      else if (a <= 5 && n) { const d = c === 0 ? 1 : c === 2 ? -1 : r(2) ? 1 : -1; await move(c, r(n), d); }
      else if (a === 6 && n) await del(c, r(n)); else if (a === 7 && m.undo) await undo(); else if (a === 8) { await p.click('#hot-only'); m.hot = !m.hot; }
      same('random action ' + i + ' (kind ' + a + ')');
    }
  }],
]);
