// The public test's own protocol for "create rows" and "replace all rows": a fresh page, five warm-up rounds, one timed click.
import { openWindow, click } from './dom.mjs';
import { load, start } from '../entry.mjs';
import { execFileSync } from 'node:child_process';
const [name, count, engine = 'node'] = process.argv.slice(2);
if (count) {
  const med = (xs) => [...xs].sort((a, b) => a - b)[xs.length >> 1], out = {};
  for (const n of name.split(',')) out[n] = { create: [], replace: [], ready: [] };
  for (let i = 0; i < +count; i++) for (const n in out) { const r = JSON.parse(execFileSync(engine, ['bench/cold.mjs', n], { encoding: 'utf8' })); for (const k in r) out[n][k].push(r[k]); }
  console.table(Object.fromEntries(Object.entries(out).map(([n, r]) => [n, Object.fromEntries(Object.entries(r).flatMap(([k, v]) => [[k, +med(v).toFixed(2)], [`${k} range`, `${Math.min(...v).toFixed(2)}-${Math.max(...v).toFixed(2)}`]]))])));
  console.log(JSON.stringify({ engine, out }));
} else {
  const say = console.log.bind(console), e = await load(name), wasm = e.module ? await (await import('node:fs/promises')).readFile(new URL(`../dist/${name}.wasm`, import.meta.url)) : null, doc = openWindow(e.html);
  const t0 = performance.now(); if (wasm) e.module = await WebAssembly.compile(wasm); await start(e, (code) => (0, eval)(code)); const ready = performance.now() - t0;
  const later = () => new Promise((r) => setTimeout(r, 5)); await later();
  const b = (id) => doc.getElementById(id), run = b('run'), clear = b('clear'), body = () => doc.querySelector('tbody');
  const last = () => { let c = body().lastChild; while (c && c.nodeType !== 1) c = c.previousSibling; return c; };
  const go = async (el, done) => { const t = performance.now(); click(el); for (let i = 0; i < 30 && !done(); i++) await null; while (!done()) await new Promise(setImmediate); const ms = performance.now() - t; await later(); return ms; };
  const made = (was) => () => { const l = last(); return l && l !== was && l.childNodes[1].textContent.length > 2; };
  for (let i = 0; i < 5; i++) { await go(run, made(last())); await go(clear, () => !last()); }
  const create = await go(run, made(null)); const replace = await go(run, made(last()));
  say(JSON.stringify({ create, replace, ready })); process.exit(0);
}
