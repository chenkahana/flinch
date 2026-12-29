// Fills the charts and tables in the documents from the raw results, and checks the numbers in the
// README's sentences against them.
// node scripts/fill.mjs          write them
// node scripts/fill.mjs --check  only check, and fail if anything differs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { NAME, pictures } from '../charts/draw.mjs';
import { prices, review2, length } from './numbers.mjs';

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

const tables = {
  'prices-cloud': priceTable(prices.cloud, ['one', 'hundred', 'thousand', 'scroll', 'first', 'memory']),
  'prices-safari-engine': priceTable(prices.cloudSafariEngine, ['one', 'hundred', 'thousand', 'scroll', 'first']),
  'prices-all-rows': priceTable(prices.cloudAllRows, ['one', 'hundred', 'thousand', 'first', 'memory']),
  'prices-phone': priceTable(prices.phone, ['one', 'hundred', 'thousand', 'scroll']),
  'prices-download': table(['', ...cols.map(([, n]) => n)], ['Download, compressed', ...cols.map(([c]) => kb(c))]),
  'review-cloud': table(three,
    ['Components', ...C.map((x) => plain(x.components))], ['Page elements, colour spans not counted', ...C.map((x) => plain(x.elements))], ['Memory, MB', ...C.map((x) => plain(x.memory))],
    ['Components re-run to select a line', ...C.map((x) => plain(x.pickRan))],
    ...STEPS.flatMap(([k, n]) => [[`${n}, ms`, ...C.map((x) => sig(x[k]))], ...(k === 'pick' ? [[`${n}, slowest 5%, ms`, ...C.map((x) => sig(x[`${k}Slow`]))]] : [])]),
    ['Open the review, ms', ...C.map((x) => plain(x.first))]),
  'review-visible': table(['', "GitHub's rewrite with TanStack Virtual (rebuilt)", NAME],
    ...[['pick', 'Select a line, ms'], ['drag', 'Drag the selection one row, ms'], ['open', 'Open a comment box, ms'], ['comment', 'Post a comment, ms'], ['scroll', 'Scroll by three rows, ms'], ['jump', 'Jump somewhere else, ms'], ['first', 'Open the review, ms'], ['memory', 'Memory, MB']].map(([k, n]) => [n, ...V.map((x) => sig(x[k]))])),
  'review-phone': table(three,
    ...[...STEPS, ['first', 'Open the review'], ['nothing', 'Nothing happens']].map(([k, n]) => [n, ...P.map((x) => `${x.shown[k]} / ${x.drawn[k]}`)]),
    ['Page elements', ...P.map((x) => plain(x.elements))]),
  'code-length': table(['', 'Lines'], [three[1], length.old], [three[2], length.rewrite], ['The same, only visible rows on the page: added lines', length.rewriteVisible], [`${NAME}, both modes and the data types, HTML not counted`, length.blood], [`${NAME}'s core, shared by every page`, length.core]),
};

const chart = (name, up) => `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="${up}charts/${name}-dark.svg">\n  <img src="${up}charts/${name}-light.svg" width="560" alt="${pictures[name].replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">\n</picture>`;
const docs = { 'README.md': '', 'docs/results.md': '../', 'docs/how-it-works.md': '../', 'docs/running.md': '../' };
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

// Sentences in the README that carry a number, with the number worked out again here.
const [old, neu, us] = P, [oldC, newC, usC] = C, less = (a, b) => Math.round(100 * (1 - a / b));
const facts = [
  `${us.drawn.first} ms, against ${neu.drawn.first} for GitHub's rewrite and ${old.drawn.first} for its old design`,
  `**${less(us.drawn.first, neu.drawn.first)}% sooner** than the rewrite and **${less(us.drawn.first, old.drawn.first)}% sooner** than the old design`,
  `slowest try, ${Math.max(...us.tries.first)} ms, still beat the rewrite's fastest, ${Math.min(...neu.tries.first)}`,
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
  `slowest 5% of clicks took ${sig(oldC.pickSlow)} ms or more`,
  `our old version has about ${plain(Math.round(oldC.components / 1000) * 1000)} pieces`,
  `the old design puts ${Math.round(100 * (old.elements / us.elements - 1))}% more elements on the page`,
];
const readme = readFileSync(new URL('README.md', root), 'utf8').replace(/\s+/g, ' ');
for (const f of facts) if (!readme.includes(f)) wrong.push(`README.md doesn't say: ${f}`);
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
console.log(`documents match the results: ${facts.length} sentences, ${Object.keys(tables).length} tables, ${Object.keys(pictures).length} pictures`);
