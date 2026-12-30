import { openApp, text, check, rng, run } from './harness.mjs';
const p = await openApp(process.argv[2]);
const c = (id, a, t, s, k = []) => ({ id, a, t, s, v: 0, k, fold: false, gone: false });
const m = { top: [c(1, 'ana', 'First!', 2, [c(2, 'ben', 'Welcome', 1), c(3, 'cho', 'Hi both', 5, [c(4, 'ana', 'Hi cho', 0)])]), c(5, 'dev', 'Any news?', 3)], next: 6, sort: 'old', box: null };
const all = (l) => l.flatMap((x) => [x, ...all(x.k)]);
const order = (l) => (m.sort === 'old' ? l : [...l].sort((a, b) => b.s + b.v - a.s - a.v || a.id - b.id));
const want = (l) => order(l).map((x) => [x.id, x.a, x.t, String(x.s + x.v), x.v, x.k.length ? (x.fold ? '+' + all(x.k).length : '−') : null, m.box === x.id, !x.gone, x.k.length && !x.fold ? want(x.k) : null]);
const own = (el, s) => p.$$(s, el).find((e) => e.closest('.comment') === el) ?? null;
const seen = (box) => [...box.children].flatMap((e) => (e.classList.contains('comment') ? [e] : [...e.querySelectorAll('.comment')].filter((x) => { let q = x.parentElement; while (q !== e && !q.classList.contains('comment')) q = q.parentElement; return !q.classList.contains('comment'); }))).map((e) => { const r = own(e, '.replies'); return [+e.getAttribute('data-id'), text(own(e, '.author')), text(own(e, '.text')), text(own(e, '.score')), own(e, '.up').classList.contains('on') ? 1 : own(e, '.down').classList.contains('on') ? -1 : 0, own(e, '.fold') ? text(own(e, '.fold')) : null, !!own(e, '.reply-text'), !!own(e, '.delete') && !!own(e, '.reply'), r ? seen(r) : null]; });
const same = (what) => {
  check(p.errors, [], what + ': no errors in the console');
  check(seen(p.$('#thread')), want(m.top), what + ': the thread [id, author, text, score, my vote, fold button, reply box, can reply and delete, replies]');
  const n = all(m.top).filter((x) => !x.gone).length; check(text(p.$('#count')), n === 1 ? '1 comment' : `${n} comments`, what + ': #count');
  check(['old', 'top'].filter((s) => p.$('#sort-' + s).classList.contains('on')), [m.sort], what + ': the chosen order');
};
const el = (id) => p.$(`.comment[data-id="${id}"]`), find = (id) => all(m.top).find((x) => x.id === id);
const press = async (id, b) => p.click(own(el(id), b));
const vote = async (id, d) => { await press(id, d > 0 ? '.up' : '.down'); const x = find(id); x.v = x.v === d ? 0 : d; };
const open = async (id) => { await press(id, '.reply'); m.box = m.box === id ? null : id; if (m.box === id) check(own(el(id), '.reply-text').value, '', 'a new box is empty'); };
const send = async (id, t, enter) => { await p.type(own(el(id), '.reply-text'), t); if (enter) await p.key(own(el(id), '.reply-text'), 'Enter'); else await press(id, '.send'); if (t.trim()) { find(id).k.push(c(m.next++, 'me', t.trim(), 0)); m.box = null; } };
const fold = async (id) => { await press(id, '.fold'); find(id).fold = !find(id).fold; };
const del = async (id) => { await press(id, '.delete'); const x = find(id); if (m.box === id) m.box = null; if (x.k.length) { x.a = x.t = '[deleted]'; x.gone = true; } else { const cut = (l) => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); else l.forEach((y) => cut(y.k)); }; cut(m.top); } };
const sort = async (s) => { await p.click('#sort-' + s); m.sort = s; };
await run(process.argv[2], [
  ['start', async () => same('at the start')],
  ['votes', async () => { await vote(1, 1); same('up'); await vote(1, -1); same('switched'); await vote(1, -1); same('taken back'); await vote(4, 1); same('deep'); }],
  ['reply', async () => { await open(4); same('box open'); await send(4, '  Thanks ', false); same('sent'); await open(2); await open(5); same('one box'); await send(5, '  ', true); same('blank'); await send(5, 'Yes', true); same('sent with Enter'); await open(1); await open(1); same('closed again'); }],
  ['fold', async () => { await fold(3); same('folded'); await fold(1); same('folded above'); await open(1); await send(1, 'hidden', true); same('reply to a folded one'); await fold(1); same('shown again'); await fold(3); same('all shown'); }],
  ['order', async () => { await sort('top'); same('top'); await vote(2, 1); await vote(4, 1); same('votes while sorted'); await sort('old'); same('old'); }],
  ['delete', async () => { await del(5); same('with replies'); await del(6); same('without replies'); await del(4); same('again'); }],
  ['300 random actions', async () => {
    const r = rng(9), visible = (l) => l.flatMap((x) => [x, ...(x.fold ? [] : visible(x.k))]);
    for (let i = 0; i < 300; i++) {
      const v = visible(m.top); if (!v.length) break; const x = v[r(v.length)], a = r(9);
      if (a <= 1) await vote(x.id, r(2) ? 1 : -1); else if (a <= 4 && !x.gone) { if (m.box !== x.id) await open(x.id); if (r(5)) await send(x.id, r(6) ? 'R' + i : ' ', !!r(2)); }
      else if (a === 5 && x.k.length) await fold(x.id); else if (a === 6 && !x.gone) await del(x.id); else if (a === 7) await sort(r(2) ? 'old' : 'top');
      same('random action ' + i + ' (kind ' + a + ')');
    }
  }],
]);
