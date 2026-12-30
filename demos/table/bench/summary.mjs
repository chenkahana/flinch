// Medians and ranges over the fresh processes, plus the public test's weighted score. node bench/summary.mjs FILE...
import { readFileSync, writeFileSync } from 'node:fs';
const KEYS = ['create 1,000', 'replace 1,000', 'update every 10th', 'select', 'swap', 'remove', 'create 10,000', 'append 1,000', 'clear 1,000'];
const W = [0.64280248137063, 0.5607178150466176, 0.5643800750716564, 0.1925635870170522, 0.13200612879341714, 0.5277091212292658, 0.5644449600965534, 0.5508359820582848, 0.4225836631419211];
const med = (xs) => { const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const all = {};
for (const f of process.argv.slice(2)) {
  const runs = readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse), ok = runs.filter((r) => r.times), names = [...new Set(ok.map((r) => r.name))];
  const t = {}, table = {};
  for (const n of names) { const mine = ok.filter((r) => r.name === n); t[n] = Object.fromEntries(KEYS.map((k) => { const xs = mine.map((r) => r.times[k].median); return [k, { median: med(xs), low: Math.min(...xs), high: Math.max(...xs), runs: xs.length }]; })); }
  const best = KEYS.map((k) => Math.min(...names.map((n) => t[n][k].median)));
  for (const n of names) { table[n] = Object.fromEntries(KEYS.map((k) => [k, +t[n][k].median.toFixed(3)])); table[n].score = +Math.exp(KEYS.reduce((s, k, i) => s + W[i] * Math.log(t[n][k].median / best[i]), 0) / W.reduce((a, b) => a + b, 0)).toFixed(2); t[n].score = table[n].score; }
  console.log(f, 'failed:', runs.length - ok.length); console.table(table); all[f.split('/').pop().replace('.jsonl', '')] = t;
  console.log('ranges of create 1,000:', names.map((n) => `${n} ${t[n]['create 1,000'].low.toFixed(2)}-${t[n]['create 1,000'].high.toFixed(2)}`).join(', '));
}
writeFileSync('results/summary.json', JSON.stringify(all, null, 1));
