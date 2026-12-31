// Fills the charts and tables in the documents from the raw results, and checks the numbers in the
// README's sentences against them.
// node scripts/fill.mjs          write them
// node scripts/fill.mjs --check  only check, and fail if anything differs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { NAME, pictures } from '../charts/draw.mjs';
import { prices, review2, review3, length } from './numbers.mjs';
import { publicBenchmark, publicBenchmarkSvg, publicBenchmarkText } from './public-benchmark.mjs';

const root = new URL('../', import.meta.url), check = process.argv.includes('--check'), wrong = [];
const table = (head, ...rows) => [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
const sig = (v) => (v === undefined ? '' : v >= 100 ? Math.round(v).toLocaleString('en') : v >= 10 ? String(Math.round(v)) : String(+v.toPrecision(2)));
const plain = (v) => Math.round(v).toLocaleString('en');
const cols = [['blood', NAME], ['react-store', 'React, tuned by hand'], ['react-memo', 'React, the usual way'], ['react-compiler', 'React with its compiler'], ['signals', 'Plain JavaScript signals']];
const PRICE_ROWS = [['one', 'One visible row changes'], ['hundred', '100 random rows change'], ['thousand', '1,000 random rows change'], ['scroll', 'Scroll by one row'], ['first', 'First draw, warmed up'], ['memory', 'Memory, MB']];
const priceTable = (set, keys) => table(['', ...cols.map(([, n]) => n)], ...PRICE_ROWS.filter(([k]) => keys.includes(k)).map(([k, n]) => [n, ...cols.map(([c]) => sig(set[c][k]))]));
const { cloud, cloudVisible, phone } = review2, C = [cloud['react-old'], cloud['react-new'], cloud.blood], P = [phone.reactOld, phone.reactNew, phone.blood], V = [cloudVisible['react-new-virtual'], cloudVisible.blood];
const three = ['', "GitHub's old design (rebuilt)", "GitHub's rewrite (rebuilt)", NAME];
const STEPS = [['pick', 'Select a line'], ['drag', 'Drag the selection one row'], ['open', 'Open a comment box'], ['comment', 'Post a comment'], ['fold', 'Fold a file'], ['unfold', 'Unfold it']];
const kb = (k) => `${Math.round(prices.download[k].gzip / 1000)} KB`;

const FIVE = ['react-old', 'react-new', 'blood-web-view', 'blood-web-slots', 'blood'], R = FIVE.map((k) => review3.cloud[k]), RB = FIVE.map((k) => review3.cloudSafariEngine[k]);
const RV = ['react-new-virtual', 'blood-web-view', 'blood-web-slots', 'blood'].map((k) => review3.cloudVisible[k]);
const PHONES = ['reactOld', 'reactNew', 'bloodWebView', 'bloodWebSlots', 'blood'];
const kb3 = (k) => `${Math.round(review3.download[k] / 1000)} KB`;
function fivePhone(p) {
  const ids = PHONES;
  return table(['Page changed / next frame drawn, ms', three[1], three[2], 'blood-web', 'blood-web, updated by hand', NAME],
    ...[...STEPS, ['first', 'Open the review'], ['nothing', 'Nothing happens']].map(([k, n]) => [n, ...ids.map((id) => `${p[id].shown[k]} / ${p[id].drawn[k]}`)]),
    ['Page elements', ...ids.map((id) => plain(p[id].elements))]);
}

// The README uses GitHub-compatible theme-aware SVG tables, generated from the same raw data.
for (const mode of ['light', 'dark']) {
  const url = new URL(`charts/public-benchmark-${mode}.svg`, root);
  const expected = publicBenchmarkSvg(mode);
  if (!existsSync(url) || readFileSync(url, 'utf8') !== expected) {
    if (check) wrong.push(`charts/public-benchmark-${mode}.svg is out of date: run npm run docs`);
    else writeFileSync(url, expected);
  }
}

const tables = {
  'public-benchmark': publicBenchmark(),
  'public-benchmark-text': publicBenchmarkText(),
  'prices-cloud': priceTable(prices.cloud, ['one', 'hundred', 'thousand', 'scroll', 'first', 'memory']),
  'prices-safari-engine': priceTable(prices.cloudSafariEngine, ['one', 'hundred', 'thousand', 'scroll', 'first']),
  'prices-all-rows': priceTable(prices.cloudAllRows, ['one', 'hundred', 'thousand', 'first', 'memory']),
  'prices-phone': priceTable(prices.phone, ['one', 'hundred', 'thousand', 'scroll']),
  'prices-download': table(['', ...cols.map(([, n]) => n)], ['Download, compressed', ...cols.map(([c]) => kb(c))]),
  'review-cloud': table(three,
    ['Components', ...C.map((x) => plain(x.components))], ['Page elements, colour spans not counted', ...C.map((x) => plain(x.elements))], ['Memory, MB', ...C.map((x) => plain(x.memory))],
    ['Components re-run to select a line', ...C.map((x) => plain(x.pickRan))],
    ...STEPS.flatMap(([k, n]) => [[`${n}, ms`, ...C.map((x) => sig(x[k]))], ...(k === 'pick' ? [[`${n}, slowest of 12, ms`, ...C.map((x) => sig(x[`${k}Slow`]))]] : [])]),
    ['Open the review, ms', ...C.map((x) => plain(x.first))]),
  'review-visible': table(['', "GitHub's rewrite with TanStack Virtual (rebuilt)", NAME],
    ...[['pick', 'Select a line, ms'], ['drag', 'Drag the selection one row, ms'], ['open', 'Open a comment box, ms'], ['comment', 'Post a comment, ms'], ['scroll', 'Scroll by three rows, ms'], ['jump', 'Jump somewhere else, ms'], ['first', 'Open the review, ms'], ['memory', 'Memory, MB']].map(([k, n]) => [n, ...V.map((x) => sig(x[k]))])),
  'review-phone': table(three,
    ...[...STEPS, ['first', 'Open the review'], ['nothing', 'Nothing happens']].map(([k, n]) => [n, ...P.map((x) => `${x.shown[k]} / ${x.drawn[k]}`)]),
    ['Page elements', ...P.map((x) => plain(x.elements))]),
  'race3-phone': fivePhone(review3.phone),
  'race4-phone': fivePhone(review3.phoneAll),
  // The short version, for docs/compare.md.
  front: table(['', 'Open the page', 'Select a line, own work', 'Memory'],
    ...[['React, old design'], ['React, new design'], ['blood-web'], ['blood-web, `slots`'], [`**${NAME}**`]].map(([n], i) => [n, `${plain(review3.phoneAll[PHONES[i]].drawn.first)} ms`, `${sig(R[i].pick)} ms`, `${plain(R[i].memory)} MB`])),

  'race3-cloud': table(['', three[1], three[2], 'blood-web', 'blood-web, updated by hand', NAME],
    ...STEPS.flatMap(([k, n]) => [[`${n}, ms`, ...R.map((x) => sig(x[k]))], ...(k === 'pick' ? [[`${n}, slowest of 12, ms`, ...R.map((x) => sig(x.pickSlow))]] : [])]),
    ['Open the review the first time, ms', ...R.map((x) => plain(x.fresh))], ['Open it again, ms', ...R.map((x) => plain(x.first))], ['Memory, MB', ...R.map((x) => plain(x.memory))]),
  'race3-safari-engine': table(['', three[1], three[2], 'blood-web', 'blood-web, updated by hand', NAME],
    ...STEPS.map(([k, n]) => [`${n}, ms`, ...RB.map((x) => sig(x[k]))]), ['Open the review the first time, ms', ...RB.map((x) => plain(x.fresh))]),
  'race3-visible': table(['', "GitHub's rewrite with TanStack Virtual (rebuilt)", 'blood-web', 'blood-web, updated by hand', NAME],
    ...[['pick', 'Select a line, ms'], ['drag', 'Drag the selection one row, ms'], ['open', 'Open a comment box, ms'], ['comment', 'Post a comment, ms'], ['scroll', 'Scroll by three rows, ms'], ['jump', 'Jump somewhere else, ms'], ['fresh', 'Open the review the first time, ms'], ['memory', 'Memory, MB']].map(([k, n]) => [n, ...RV.map((x) => sig(x[k]))])),
  'race3-growth': table(['Rows on the page', three[2], 'blood-web', 'blood-web, updated by hand', NAME], ...review3.growth.map((g) => [plain(g.rows), ...['react-new', 'blood-web-view', 'blood-web-slots', 'blood'].map((k) => sig(g[k].pick))])),
  'race3-size': table(['', three[2], 'blood-web', 'blood-web, updated by hand', NAME],
    ['Download, compressed', `${kb3('react-new')} (${kb3('react-new-virtual')} with only the visible rows)`, kb3('blood-web-view'), kb3('blood-web-slots'), kb3('blood')],
    ['Lines of code', `${length.rewriteAll}, plus ${length.rewriteVisible} for only the visible rows`, length.view, length.hand, length.bloodAll]),
  'code-length': table(['', 'Lines'], [three[1], length.old], [three[2], length.rewrite], ['The same, only visible rows on the page: added lines', length.rewriteVisible], [`${NAME}, both modes and the data types, HTML not counted`, length.blood], [`${NAME}'s core, shared by every page`, length.core]),
};

const chart = (name, up) => `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="${up}charts/${name}-dark.svg">\n  <img src="${up}charts/${name}-light.svg" width="560" alt="${pictures[name].replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">\n</picture>`;
const docs = { 'README.md': '', 'docs/compare.md': '../', 'docs/in-plain-words.md': '../', 'docs/results.md': '../', 'docs/how-it-works.md': '../', 'docs/running.md': '../', 'demos/table/public-benchmark/README.md': '../../../' };
for (const [file, up] of Object.entries(docs)) {
  const was = readFileSync(new URL(file, root), 'utf8');
  const now = was.replace(/<!-- (chart|table):([\w-]+) -->\n[\s\S]*?<!-- end -->/g, (_, kind, name) => {
    const body = kind === 'chart' ? pictures[name] && chart(name, up) : tables[name];
    if (!body) { wrong.push(`${file}: no ${kind} called ${name}`); return _; }
    return `<!-- ${kind}:${name} -->\n${body}\n<!-- end -->`;
  });
  if (now !== was) { if (check) wrong.push(`${file} is out of date: run npm run docs`); else writeFileSync(new URL(file, root), now); }
  for (const [, link] of now.matchAll(/(?:\]\(|srcset="|src=")([^)"#\s]+)/g)) if (!/^https?:/.test(link) && !existsSync(new URL(link, new URL(file, root)))) wrong.push(`${file}: broken link ${link}`);
}

// Sentences that carry a number, with the number worked out again here.
const p2 = P, F = review3.phone, old = F.reactOld, neu = F.reactNew, web = F.bloodWebView, hand = F.bloodWebSlots, us = F.blood;
const gap = (a, b) => STEPS.map(([k]) => a.drawn[k] - b.drawn[k]), low = (xs) => Math.round(Math.min(...xs)), high = (xs) => Math.round(Math.max(...xs));
const [oldC, newC, webC, handC, usC] = R, less = (a, b) => Math.round(100 * (1 - a / b));
const A = review3.phoneAll;
const facts = { 'docs/compare.md': [
  `with ${plain(A.rows)} rows, selecting a line runs ${usC.pickRan} components`,
  `tuned by hand runs ${newC.pickRan}, and a straightforward one runs ${plain(oldC.pickRan)}`,
  `takes ${plain(usC.memory)} MB against ${plain(newC.memory)} for the tuned React version`,
], 'docs/results.md': [
  `${length.blood} lines for the page, against ${length.rewrite}`,
], 'docs/in-plain-words.md': [
  `still first, by less: ${plain(A.blood.drawn.first)} ms, against ${plain(A.reactNew.drawn.first)} for the rewrite and ${plain(A.reactOld.drawn.first)} for the old design`,
  `Flinch opened first by a little: ${plain(A.blood.drawn.first)} ms, against ${plain(A.bloodWebSlots.drawn.first)} for the hand-written version and ${plain(A.bloodWebView.drawn.first)} for`,
  `${us.drawn.first} ms, against ${neu.drawn.first} for GitHub's rewrite and ${old.drawn.first} for its old design`,
  `the run before it, on the same phone, gave the same picture: ${p2[2].drawn.first} ms in ${NAME}, ${p2[1].drawn.first} in the rewrite and ${p2[0].drawn.first} in the old design`,
  `${NAME} was ${low(gap(neu, us))} to ${high(gap(neu, us))} ms ahead of the rewrite in this run, and ${low(gap(p2[1], p2[2]))} to ${high(gap(p2[1], p2[2]))} in the one before`,
  `${less(us.drawn.first, hand.drawn.first)}% sooner than the hand-written version and ${less(us.drawn.first, web.drawn.first)}% sooner than blood-web's usual way`,
  `within ${high([...gap(web, us), ...gap(hand, us)].map(Math.abs))} ms of each other on every action`,
  `**${less(us.drawn.first, neu.drawn.first)}% sooner** than the rewrite and **${less(us.drawn.first, old.drawn.first)}% sooner** than the old design`,
  `Selecting a line took ${us.drawn.pick} ms in ${NAME} and ${neu.drawn.pick} in the rewrite`,
  `about ${plain(Math.round(us.elements / 1000) * 1000)} elements`,
  `${plain(oldC.pickRan)} pieces ran again in the old design, ${newC.pickRan} in the rewrite and ${usC.pickRan} in ${NAME}`,
  `${plain(usC.memory)} MB, against ${plain(newC.memory)} and ${plain(oldC.memory)}`,
  `${length.blood} lines, against ${length.rewrite} for the rewrite`,
  `${sig(usC.pick)} ms in ${NAME}, ${sig(newC.pick)} in the rewrite and ${sig(oldC.pick)} in the old design`,
  `about ${Math.round(prices.phone['react-memo'].one / prices.phone.blood.one)} times faster than everyday React`,
  `${prices.phone['react-memo'].one.toFixed(1)} ms, is already instant`,
  `${kb('signals')} to download, against ${kb('blood')} for ${NAME} and ${kb('react-store')} for React`,
  `${plain(review2.rows)} rows`,
  `the slowest of its 12 clicks took ${sig(oldC.pickSlow)} ms`,
  `took blood-web ${sig(webC.pick)} ms and ${NAME} ${sig(usC.pick)}. Written by hand, blood-web took ${sig(handC.pick)}`,
  `blood-web needed ${sig(review3.growth.at(-1)['blood-web-view'].pick)} ms`,
  `${length.view} lines, or ${length.hand} by hand, against ${length.bloodAll} for ${NAME}`,
  `our old version has about ${plain(Math.round(oldC.components / 1000) * 1000)} pieces`,
  `the old design puts ${Math.round(100 * (old.elements / us.elements - 1))}% more elements on the page`,
] };
for (const [file, list] of Object.entries(facts)) {
  const has = readFileSync(new URL(file, root), 'utf8').replace(/\s+/g, ' ');
  for (const f of list) if (!has.includes(f)) wrong.push(`${file} doesn't say: ${f}`);
}
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
console.log(`documents match the results: ${Object.values(facts).flat().length} sentences, ${Object.keys(tables).length} tables, ${Object.keys(pictures).length} pictures`);
