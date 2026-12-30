// Puts a phone run's steps back in the order they happened, and lists the ones that stand out from
// the same step on the same line in the other rounds and versions. node bench/slow-draws.mjs FILE
import { readFileSync } from 'node:fs';
const d = JSON.parse(readFileSync(process.argv[2], 'utf8')), R = d.raw, ids = Object.keys(R);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
let checked = 0, bad = 0;
for (const id of ids) for (const k of ['shown', 'drawn']) for (const [key, xs] of Object.entries(R[id][k])) {
  const s = d.results[id][k][key]; checked++;
  if (Math.abs(median(xs) - s.median) > 0.011 || Math.abs(xs.reduce((a, b) => a + b) / xs.length - s.average) > 0.011 || Math.abs(Math.max(...xs) - s.slowest) > 0.011) { bad++; console.log('differs', id, k, key); }
}
console.log(`${checked} summaries checked against the raw runs, ${bad} differ`);
const order = d.order ?? [0, 1, 2].map((r) => ids.map((_, k) => ids[(k + r) % ids.length]));
console.log('order:', order.map((o) => o.join(' ')).join(' | '));
const plan = [['pick', 1], ['drag', 3], ['open', 1], ['comment', 1], ['fold', 1], ['unfold', 1]];
const rounds = order.length, groups = R[ids[0]].drawn.pick.length / rounds, seen = [];
order.forEach((o, r) => o.forEach((id, place) => {
  for (let i = 0; i < groups; i++) {
    for (const [key, n] of plan) for (let j = 0; j < n; j++) {
      const at = (rr) => (rr * groups + i) * n + j, gap = R[id].drawn[key][at(r)] - R[id].shown[key][at(r)];
      // The usual time from "shown" to "drawn" for this step: this version, any round and line.
      const usual = median(R[id].drawn[key].map((x, q) => x - R[id].shown[key][q]));
      seen.push({ r, place, id, i, key, j, gap, usual, at: R[id].at?.[key]?.[at(r)], framed: R[id].framed && R[id].framed[key][at(r)] - R[id].shown[key][at(r)], shown: R[id].shown[key][at(r)], extra: gap - usual });
    }
    for (const key of ['leftover', 'own']) seen.push({ r, place, id, i, key, j: 0, gap: R[id][key][r * groups + i], usual: 0, shown: 0, extra: R[id][key][r * groups + i] });
    seen.push({ r, place, id, i, key: 'nothing', j: 0, gap: R[id].drawn.nothing[r * groups + i], usual: 17, shown: 0, extra: R[id].drawn.nothing[r * groups + i] - 17 });
  }
}));
const slow = seen.filter((s) => s.extra > 12 && s.key !== 'own');
console.log(`\n${slow.length} of ${seen.length} steps took over 12 ms longer than usual between shown and drawn:`);
for (const s of slow) console.log(`round ${s.r + 1} place ${s.place + 1} ${s.id.padEnd(13)} group ${s.i + 1} ${(s.key + (s.key === 'drag' ? s.j + 1 : '')).padEnd(9)} shown ${s.shown}  then ${s.gap} (usual ${s.usual})${s.at === undefined ? '' : `, ${(s.at / 1000).toFixed(1)} s into the race${s.framed === undefined ? '' : `, waited ${s.framed} for the frame`}`}`);
if (R[ids[0]].idle) console.log('\nlongest frame while the open page was idle, for each round:', JSON.stringify(Object.fromEntries(ids.map((id) => [id, R[id].idle]))));
console.log('\nown (an empty wait right after a change), over 12 ms:', JSON.stringify(Object.fromEntries(ids.map((id) => [id, (R[id].own ?? []).filter((x) => x > 12)]))));
const step = {}; for (const s of seen) if (!['leftover', 'own'].includes(s.key)) (step[s.id] ??= []).push(s.extra);
console.log('extra after "shown", all steps, median / worst:', Object.fromEntries(Object.entries(step).map(([k, xs]) => [k, `${median(xs)} / ${Math.max(...xs)}`])));
