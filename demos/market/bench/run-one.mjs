// Measures one version in a fresh process. node|bun bench/run-one.mjs NAME DOM ROWS SLOTS
import { readFile } from 'node:fs/promises';
const [name, domName, rowsArg, slotsArg] = process.argv.slice(2);
const rows = +rowsArg, slots = +slotsArg, all = rows === slots;
let window, writes;
if (domName === 'thin') { const m = await import('./thin-dom.mjs'); window = m.thinWindow(); writes = m.writes; }
else if (domName === 'happy') { const { Window } = await import('happy-dom'); window = new Window(); }
else { const { JSDOM } = await import('jsdom'); window = new JSDOM('<!doctype html><body></body>').window; }
const document = window.document;
globalThis.window = window; globalThis.document = document;
const gc = globalThis.gc ?? globalThis.Bun?.gc.bind(null, true) ?? (() => {});
const now = () => performance.now();
const heap = () => { gc(); gc(); return process.memoryUsage().heapUsed; };
const stats = (xs) => { const s = [...xs].sort((a, b) => a - b), at = (q) => s[Math.min(s.length - 1, Math.floor(q * s.length))]; return { median: at(0.5), p25: at(0.25), p75: at(0.75), p95: at(0.95), n: s.length }; };

let t = now();
const { open } = await import(`../build/${name}.js`);
const module = name === 'blood' ? await WebAssembly.compile(await readFile(new URL('../out/market.wasm', import.meta.url))) : undefined;
const load = now() - t;
const options = { rows, slots, seed: 7 };
const start = () => { const box = document.createElement('div'); document.body.appendChild(box); const t = now(); const app = open(box, options, module); return { app, box, ms: now() - t }; };
const stop = ({ app, box }) => { app.close(); document.body.removeChild(box); };

const before = heap();
let page = start();
const out = { name, load, firstCold: page.ms };
out.heapMB = (heap() - before) / 1e6 + (page.app.memory ? page.app.memory() / 1e6 : 0);
const opens = [];
for (let i = 0; i < (all ? 4 : 12); i++) { stop(page); gc(); page = start(); opens.push(page.ms); }
out.first = stats(opens);

// Warms up, then takes samples for a fixed time. `per` repeats keep each sample well above the
// timer's resolution.
function measure(step, per) {
  let k = 0;
  for (const end = now() + 200; now() < end; ) for (let i = 0; i < per; i++) step(k++);
  const xs = [];
  for (const end = now() + 500; now() < end || xs.length < 15; ) { const t = now(); for (let i = 0; i < per; i++) step(k++); xs.push((now() - t) / per); }
  return stats(xs);
}
const app = page.app, per = all ? 1 : 20;
if (writes) writes.text = writes.attr = writes.tree = 0;
out.oneShown = measure((i) => app.poke((i * 7) % Math.min(slots, 30)), per);
out.ranOne = app.count.drawn;
if (!all) out.oneHidden = measure((i) => app.poke(50000 + ((i * 7) % 1000)), per);
if (writes) { writes.text = writes.attr = writes.tree = 0; app.tick(1000); out.writesThousand = { ...writes }; out.ranThousand = app.count.drawn; }
out.thousand = measure(() => app.tick(1000), 1);
out.steady = measure(() => app.tick(100), 1);
if (!all) {
  let top = 0;
  out.scrollOne = measure(() => app.scroll((top = (top + 1) % 90000)), 10);
  out.jump = measure((i) => app.scroll((i * 7919) % 90000), 1);
}
console.log(JSON.stringify(out));
process.exit(0);
