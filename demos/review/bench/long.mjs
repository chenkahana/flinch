// Does a version leave garbage or grow its memory? Ten openings, then 20,000 drags in a row.
import { readFile } from 'node:fs/promises';
import { thinWindow } from './thin-dom.mjs';
import { steps as mouse } from '../src/drive.js';
const name = process.argv[2], window = thinWindow(), { document } = window; Object.assign(globalThis, { window, document });
const all = JSON.parse(await readFile('data/diff.json')), keep = all.files.filter((_, i) => i % 4 === 1), lines = [], files = [];
for (const f of keep) { const start = lines.length; for (let i = f.start; i < f.end; i++) lines.push(all.lines[i]); files.push({ ...f, start, end: lines.length }); }
const bytes = new TextEncoder().encode(JSON.stringify({ ...all, files, lines }));
const wasm = { blood: 'out/review.wasm', 'blood-web-view': 'out/review_view.wasm', 'blood-web-slots': 'out/review_slots.wasm' }[name];
const module = wasm && await WebAssembly.compile(await readFile(wasm)), { open } = await import(`../build/${name}.js`);
const mb = (n) => +(n / 1e6).toFixed(2), memory = [];
let box, app;
for (let i = 0; i < 10; i++) { app?.close(); box?.remove(); box = document.createElement('div'); document.body.appendChild(box); app = open(box, { bytes }, { virtual: false, tall: 520 }, module); memory.push(app.memory ? mb(app.memory()) : 0); await new Promise(setImmediate); }
const s = app.steps ?? mouse, row = [...box.querySelectorAll('.line')].slice(300, 340).filter((r, _, a) => r.parentNode === a[0].parentNode);
s.press(row[0]); await new Promise(setImmediate); gc(); gc();
const before = process.memoryUsage().heapUsed, times = [];
for (let i = 0; i < 20000; i++) {
  const k = i % (row.length - 1), from = performance.now();
  s.over(row[k], row[k + 1]); times.push(performance.now() - from);
  if (i % 50 === 0) await new Promise(setImmediate);
}
await new Promise(setImmediate); gc(); gc();
const t = [...times].sort((a, b) => a - b);
console.log(name.padEnd(15), 'module memory over 10 openings, MB:', memory[0], '->', memory.at(-1), '| after 20,000 drags:', app.memory ? mb(app.memory()) : 0, '| page memory kept by the drags, MB:', mb(process.memoryUsage().heapUsed - before), '| drag ms: median', t[10000].toFixed(3), 'slowest', t.at(-1).toFixed(2), '| over 5 ms:', times.filter((x) => x > 5).length);
process.exit(0);
