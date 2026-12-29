// Prints the median across runs, with the lowest and highest run, for each test and version.
import { readFileSync, writeFileSync } from 'node:fs';
const names = ['blood', 'signals', 'react-store', 'react-memo', 'react-compiler'];
const keys = ['oneShown', 'oneHidden', 'thousand', 'steady', 'scrollOne', 'jump', 'first', 'firstCold', 'load', 'heapMB'];
const all = {};
for (const file of process.argv.slice(2)) {
  const runs = readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);
  const table = {}, bad = runs.filter((r) => r.error);
  for (const k of keys) for (const n of names) {
    const xs = runs.filter((r) => r.name === n && r[k] !== undefined).map((r) => r[k].median ?? r[k]).sort((a, b) => a - b);
    if (!xs.length) continue;
    (table[k] ??= {})[n] = { median: xs[xs.length >> 1], low: xs[0], high: xs.at(-1), runs: xs.length };
  }
  all[file] = table;
  console.log(`\n${file}${bad.length ? `  (${bad.length} failed)` : ''}`);
  console.table(Object.fromEntries(Object.entries(table).map(([k, r]) => [k, Object.fromEntries(Object.entries(r).map(([n, v]) => [n, `${v.median < 1 ? v.median.toFixed(4) : v.median.toFixed(1)} (${v.low.toPrecision(2)}-${v.high.toPrecision(2)})`]))])));
}
writeFileSync('results/summary.json', JSON.stringify(all, null, 1));
