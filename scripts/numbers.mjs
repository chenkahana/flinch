// Every number that the charts, the tables and the README use, worked out from the raw results.
import { readFileSync } from 'node:fs';
const root = new URL('../demos/', import.meta.url);
const text = (f) => readFileSync(new URL(f, root), 'utf8');
const lines = (f) => text(f).trim().split('\n').map(JSON.parse);
export const median = (xs) => { const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

/** One entry per version, each value the median of its runs. */
function runs(file, pick) {
  const all = lines(file), out = {};
  if (all.some((r) => r.error)) throw new Error(`${file} has failed runs`);
  for (const name of new Set(all.map((r) => r.name))) {
    const mine = all.filter((r) => r.name === name).map(pick);
    out[name] = Object.fromEntries(Object.keys(mine[0]).map((k) => [k, median(mine.map((r) => r[k]))]));
    out[name].runs = mine.length;
  }
  return out;
}

const market = (r) => ({ one: r.oneShown.median, thousand: r.thousand.median, hundred: r.steady.median, ...(r.scrollOne && { scroll: r.scrollOne.median }), first: r.first.median, memory: r.heapMB });
const review = (r) => ({
  ...Object.fromEntries(Object.entries(r.times).flatMap(([k, t]) => [[k, t.median], [`${k}Slow`, t.p95]])),
  ...Object.fromEntries(Object.entries(r.ran).map(([k, n]) => [`${k}Ran`, n])),
  first: r.first, memory: r.heapMB, components: r.pieces, elements: r.elements.plain,
});

/** Round 1: 100,000 live prices. Times in milliseconds. */
export const prices = {
  cloud: runs('market/results/node-thin.jsonl', market),
  cloudSafariEngine: runs('market/results/bun-thin.jsonl', market),
  cloudAllRows: runs('market/results/node-all-100k.jsonl', market),
  phone: Object.fromEntries(Object.entries(JSON.parse(text('market/results/iphone-2026-12-29.json')).raw).map(([id, r]) => [
    { blood: 'blood', signals: 'signals', reactStore: 'react-store', reactMemo: 'react-memo', reactCompiler: 'react-compiler' }[id],
    { one: median(r.oneShown), thousand: median(r.thousand), hundred: median(r.steady), scroll: median(r.scrollOne) }])),
  download: JSON.parse(text('market/results/sizes.json')),
};

const race = JSON.parse(text('review/results/iphone-2026-12-29-race2.json'));
if (race.race !== 2) throw new Error('only race 2 is fair');
const middle = (t) => Object.fromEntries(Object.entries(t).map(([k, xs]) => [k, median(xs)]));

/** Round 2: a huge code review. Times in milliseconds. */
export const review2 = {
  cloud: runs('review/results/node-all.jsonl', review),
  cloudVisible: runs('review/results/node-virtual.jsonl', review),
  /** `shown` is until the page has changed and is laid out, `drawn` until the next frame is drawn too. */
  phone: Object.fromEntries(['reactOld', 'reactNew', 'blood'].map((id) => [id, {
    shown: middle(race.raw[id].shown), drawn: middle(race.raw[id].drawn), tries: race.raw[id].drawn,
    elements: race.raw[id].elements, components: race.raw[id].components }])),
  rows: race.rows,
};

/** Code lines without blank ones and comments. */
function code(...files) {
  return files.reduce((n, f) => n + text(f).replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => l.trim() && !/^\s*\/\//.test(l)).length, 0);
}
export const length = {
  old: code('review/src/react-old.jsx'), rewrite: code('review/src/react-new.jsx'), rewriteVisible: code('review/src/react-new-virtual.jsx'),
  blood: code('review/blood/review/review.blood'), core: code('../core/live/graph.blood', '../core/live/values.blood', '../core/live/view.blood'),
};
