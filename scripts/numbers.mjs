// Every number that the charts, the tables and the README use, worked out from the raw results.
import { existsSync, readFileSync } from 'node:fs';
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
  ...Object.fromEntries(Object.entries(r.ran).filter(([, n]) => n !== undefined && n !== null).map(([k, n]) => [`${k}Ran`, n])),
  first: r.first, fresh: r.firstCold, memory: r.heapMB, ...(r.pieces && { components: r.pieces }), elements: r.elements.plain,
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

const middle = (t) => Object.fromEntries(Object.entries(t).map(([k, xs]) => [k, median(xs)]));
/** A phone run. `shown` is until the page has changed and is laid out, `drawn` until the next frame is drawn too. */
function phoneRun(file, version) {
  const race = JSON.parse(text(file));
  if (race.race !== version) throw new Error(`${file} is not from race ${version}`);
  return { rows: race.rows, ...Object.fromEntries(Object.entries(race.raw).map(([id, r]) => [id, {
    shown: middle(r.shown), drawn: middle(r.drawn), tries: r.drawn, elements: r.elements, components: r.components }])) };
}
const phone2 = phoneRun('review/results/iphone-2026-12-29-race2.json', 2);

/** Round 2: a huge code review. Times in milliseconds. */
export const review2 = {
  cloud: runs('review/results/race-2-cloud/node-all.jsonl', review),
  cloudVisible: runs('review/results/race-2-cloud/node-virtual.jsonl', review),
  phone: phone2,
  rows: phone2.rows,
};

/** Round 3: the same page against blood-web. Its opening times can't be compared with round 2's. */
const PHONE4 = 'review/results/iphone-race4.json';
export const review3 = {
  cloud: runs('review/results/race-3-cloud/node-all.jsonl', review),
  cloudVisible: runs('review/results/race-3-cloud/node-virtual.jsonl', review),
  cloudSafariEngine: runs('review/results/race-3-cloud/bun-all.jsonl', review),
  /** Selecting a line, by how many rows the page has. */
  growth: [[2862, 'size-quarter'], [6711, 'size-half'], [14894, 'node-all'], [59576, 'size-four']].map(([rows, f]) => ({ rows, ...runs(`review/results/race-3-cloud/${f}.jsonl`, review) })),
  download: JSON.parse(text('review/results/race-3-cloud/download.json')),
  phone: phoneRun('review/results/iphone-2026-12-30-race3.json', 3),
  /** Race 4 is race 3 in a fair, random order. Filled in as soon as a phone run is saved under this name. */
  phoneFairOrder: existsSync(new URL(PHONE4, root)) ? phoneRun(PHONE4, 4) : null,
};

/** Code lines without blank ones and comments. */
function code(...files) {
  return files.reduce((n, f) => n + text(f).replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => l.trim() && !/^\s*\/\//.test(l)).length, 0);
}
export const length = {
  view: code('review/rival/review_view/review.blood', 'review/rival/pr/pr.blood'), hand: code('review/rival/review_slots/review.blood', 'review/rival/pr/pr.blood'),
  bloodAll: code('review/blood/review/review.blood', 'review/blood/review/exports.blood', 'review/src/blood-entry.js'), rewriteAll: code('review/src/react-new.jsx', 'review/src/shared.js'),
  old: code('review/src/react-old.jsx'), rewrite: code('review/src/react-new.jsx'), rewriteVisible: code('review/src/react-new-virtual.jsx'),
  blood: code('review/blood/review/review.blood'), core: code('../core/live/graph.blood', '../core/live/values.blood', '../core/live/view.blood'),
};
