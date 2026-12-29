// The median across runs, with the lowest and highest run, for each action and version.
import { readFileSync, writeFileSync } from 'node:fs';
const all = {};
for (const file of process.argv.slice(2)) {
  const runs = readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse), names = [...new Set(runs.map((r) => r.name))], table = {};
  const put = (key, get) => { for (const n of names) { const xs = runs.filter((r) => r.name === n && !r.error).map(get).filter((x) => x !== undefined).sort((a, b) => a - b); if (xs.length) (table[key] ??= {})[n] = { median: xs[xs.length >> 1], low: xs[0], high: xs.at(-1) }; } };
  for (const k of ['pick', 'drag', 'open', 'cancel', 'comment', 'fold', 'unfold', 'scroll', 'jump']) { put(k, (r) => r.times[k]?.median); put(`${k} p95`, (r) => r.times[k]?.p95); }
  for (const k of ['pick', 'drag', 'open', 'comment', 'unfold']) put(`${k} components`, (r) => r.ran[k]);
  put('first', (r) => r.first); put('firstCold', (r) => r.firstCold); put('heapMB', (r) => r.heapMB); put('components', (r) => r.pieces); put('elements', (r) => r.elements.plain);
  all[file] = table;
  console.log(`\n${file}, ${runs.filter((r) => r.error).length} failed of ${runs.length}`);
  console.table(Object.fromEntries(Object.entries(table).map(([k, r]) => [k, Object.fromEntries(Object.entries(r).map(([n, v]) => [n, v.median >= 1000 ? v.median : `${v.median.toPrecision(3)} (${v.low.toPrecision(2)}-${v.high.toPrecision(2)})`]))])));
}
writeFileSync('results/summary.json', JSON.stringify(all, null, 1));
