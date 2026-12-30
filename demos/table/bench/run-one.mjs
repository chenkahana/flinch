// Times one entry in a fresh process, with the public benchmark's nine actions. node bench/run-one.mjs NAME [ROUNDS]
import { calls, zero, openWindow, click } from './dom.mjs';
import { load, start } from '../entry.mjs';
const [name, rounds = '12'] = process.argv.slice(2), say = console.log.bind(console);
const e = await load(name), doc = openWindow(e.html);
await start(e, (code) => (0, eval)(code));
const later = () => new Promise((r) => setImmediate(r)), tidy = async () => { for (let i = 0; i < 3; i++) await later(); };
await tidy();
const $ = (id) => doc.getElementById(id), table = doc.querySelector('table'), body = () => { let c = table.firstChild; while (c && c.nodeName !== 'TBODY') c = c.nextSibling; return c ?? table; }, rows = () => body().children;
/** From the event until the work it started is over. Work that is put off to a microtask or a later task counts too. */
async function time(act, done) { zero(); const t = performance.now(); act(); for (let i = 0; i < 30 && !done(); i++) await null; let n = 0; while (!done()) { if (++n > 1000) throw new Error(`${name} never finished`); await later(); } const ms = performance.now() - t; await tidy(); return ms; }
const buttons = Object.fromEntries(['run', 'runlots', 'add', 'update', 'clear', 'swaprows'].map((b) => [b, $(b)]));
const press = (id) => () => click(buttons[id]);
const count = () => { let n = 0; for (let c = body().firstChild; c; c = c.nextSibling) if (c.nodeType === 1) n++; return n; };
const id = (r) => +r.firstChild.textContent, last = () => { let c = body().lastChild; while (c && c.nodeType !== 1) c = c.previousSibling; return c; }, first = () => { let c = body().firstChild; while (c && c.nodeType !== 1) c = c.nextSibling; return c; };
const go = async (act, done) => { await time(act, done); };
const empty = async () => { if (count()) await go(press('clear'), () => count() === 0); };
const fill = async (which, n) => { const was = last(); await go(press(which), () => last() !== was && last() !== null && last().firstChild.textContent !== '' && count() === n); };
const out = {}, seen = {}, gc = globalThis.gc ?? (() => {});
const keep = (k, ms, r) => { (out[k] ??= []).push(ms); if (r === 1) seen[k] = { ...calls0 }; };
let calls0;
const timed = async (k, r, act, done) => { gc(); await tidy(); zero(); const from = performance.now(); act(); for (let i = 0; i < 30 && !done(); i++) await null; let n = 0; while (!done()) { if (++n > 1000) throw new Error(`${name} ${k} never finished`); await later(); } const ms = performance.now() - from; await later(); calls0 = { ...calls }; keep(k, ms, r); await tidy(); };
const newLast = (n) => { const was = last(); return () => { const l = last(); return l !== was && l !== null && l.lastChild.previousSibling.previousSibling.textContent.length > 2; }; };
for (let r = 0; r < +rounds; r++) {
  await empty();
  await timed('create 1,000', r, press('run'), newLast(1000));
  await timed('replace 1,000', r, press('run'), newLast(1000));
  { const a = rows()[990].childNodes[1], was = a.textContent; await timed('update every 10th', r, press('update'), () => a.textContent !== was); }
  { const list = rows(), x = list[5 + r], y = list[500 + r]; await go(() => click(x.childNodes[1].firstChild), () => x.className === 'danger'); await timed('select', r, () => click(y.childNodes[1].firstChild), () => y.className === 'danger' && x.className !== 'danger'); }
  { const list = rows(), a = id(list[1]), b = id(list[998]); await timed('swap', r, press('swaprows'), () => { let c = first().nextSibling; while (c.nodeType !== 1) c = c.nextSibling; return id(c) === b; }); void a; }
  { const x = rows()[4 + r]; await timed('remove', r, () => click(x.childNodes[2].firstChild.firstChild), () => x.parentNode === null); }
  await fill('run', 1000);
  await timed('append 1,000', r, press('add'), newLast(2000));
  await fill('run', 1000);
  await timed('clear 1,000', r, press('clear'), () => count() === 0);
  if (r < 6) { await timed('create 10,000', r, press('runlots'), newLast(10000)); await empty(); }
}
const half = (xs) => xs.slice(Math.min(3, xs.length >> 1));           // the first rounds only warm up
const stats = (xs) => { const s = [...half(xs)].sort((a, b) => a - b); return { median: s[s.length >> 1], low: s[0], high: s.at(-1), n: s.length }; };
say(JSON.stringify({ name, times: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, stats(v)])), calls: seen }));
process.exit(0);
