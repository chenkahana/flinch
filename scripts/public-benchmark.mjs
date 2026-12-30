// Data and weights from the pinned official js-framework-benchmark run.
import { readFileSync } from 'node:fs';
export const entries = [
  ['flinch-v0.0.0-keyed', 'Flinch'],
  ['react-hooks-v19.2.0-keyed', 'React'],
  ['blood-web-v7455e0e-keyed', 'blood-web'],
  ['vanillajs-keyed', 'Vanilla JS'],
];
const rows = [
  ['01_run1k', 'Create 1,000 rows'],
  ['02_replace1k', 'Replace 1,000 rows'],
  ['03_update10th1k_x16', 'Partial update'],
  ['04_select1k', 'Select row'],
  ['05_swap1k', 'Swap rows'],
  ['06_remove-one-1k', 'Remove row'],
  ['07_create10k', 'Create 10,000 rows'],
  ['08_create1k-after1k_x2', 'Append rows'],
  ['09_clear1k_x8', 'Clear rows'],
];
const weights = [
  .64280248137063, .5607178150466176, .5643800750716564, .1925635870170522,
  .13200612879341714, .5277091212292658, .5644449600965534, .5508359820582848,
  .4225836631419211,
];
const sizes = [
  ['41_size-uncompressed', 'Uncompressed size, KiB'],
  ['42_size-compressed', 'Brotli download, KiB'],
  ['43_first-paint', 'First paint, ms'],
];
const raw = JSON.parse(readFileSync(new URL('../demos/table/results/js-framework-benchmark-2026-12-30.json', import.meta.url), 'utf8'));
const value = (framework, benchmark) => {
  const found = raw.results.filter(r => r.framework === framework && r.benchmark === benchmark);
  if (found.length !== 1 || !found[0].keyed) throw new Error(`Missing, duplicate or non-keyed result: ${framework} ${benchmark}`);
  const series = found[0].values[benchmark.startsWith('4') ? 'DEFAULT' : 'total'];
  const n = benchmark.startsWith('4') ? 1 : benchmark.startsWith('04') ? 13 : 3;
  if (series.values.length !== n || series.values.some(x => !Number.isFinite(x) || x <= 0)) throw new Error(`Invalid samples: ${framework} ${benchmark}`);
  const sorted = [...series.values].sort((a, b) => a-b);
  return sorted[(n-1)/2];
};
const cells = (id) => entries.map(([key]) => value(key, id));
const best = rows.map(([id]) => Math.min(...cells(id)));
const sum = weights.reduce((a,b) => a+b);
const scores = entries.map(([key]) => Math.exp(rows.reduce((s,[id],i) => s + weights[i]*Math.log(value(key,id)/best[i]),0)/sum));
function compare(vals, digits) {
  const winner = Math.min(...vals.slice(0, 3));
  return vals.map((value, i) => {
    const number = value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return i < 3 && value === winner ? `**${number}**` : number;
  });
}

export function publicBenchmark() {
  const section = (heading, lines) => [
    [heading, ...entries.map(([, name]) => name)],
    ['---', ...entries.map(() => '---:')],
    ...lines,
  ].map(line => `| ${line.join(' | ')} |`).join('\n');
  return [
    section('Operation (ms)', rows.map(([id, label]) => [label, ...compare(cells(id), 1)])),
    section('Summary', [
      ['Weighted CPU score', ...compare(scores, 3)],
      ...sizes.map(([id, label]) => [label, ...compare(cells(id), 1)]),
    ]),
  ].join('\n\n');
}
