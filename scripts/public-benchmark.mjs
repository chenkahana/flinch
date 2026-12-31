// Data and weights from the public js-framework-benchmark, as `demos/table/public-benchmark/run.mjs` runs it.
import { readFileSync } from 'node:fs';
export const entries = [
  ['flinch', 'Flinch'],
  ['solid', 'Solid'],
  ['svelte', 'Svelte'],
  ['vue', 'Vue'],
  ['react-hooks', 'React'],
  ['blood-web', 'blood-web'],
  ['vanillajs', 'Vanilla JS'],
];
const rows = [
  ['01_run1k', 'Create 1,000 rows'],
  ['02_replace1k', 'Replace 1,000 rows'],
  ['03_update10th1k_x16', 'Update every 10th row'],
  ['04_select1k', 'Select a row'],
  ['05_swap1k', 'Swap two rows'],
  ['06_remove-one-1k', 'Remove a row'],
  ['07_create10k', 'Create 10,000 rows'],
  ['08_create1k-after1k_x2', 'Append 1,000 rows'],
  ['09_clear1k_x8', 'Clear all rows'],
];
const weights = [
  .64280248137063, .5607178150466176, .5643800750716564, .1925635870170522,
  .13200612879341714, .5277091212292658, .5644449600965534, .5508359820582848,
  .4225836631419211,
];
const sizes = [
  ['43_first-paint', 'First paint'],
  ['42_size-compressed', 'Download, KB'],
  ['41_size-uncompressed', 'Uncompressed, KB'],
];
const { machines, rounds } = JSON.parse(readFileSync(new URL('../demos/table/results/js-framework-benchmark-2026-12-31.json', import.meta.url), 'utf8'));
const median = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (l) => l.reduce((a, x) => a + x, 0) / l.length;
const samples = (machine, framework, benchmark) => {
  const found = machine.results[benchmark]?.[framework], l = found?.total ?? found;
  if (!l || l.length % rounds || l.some((x) => !Number.isFinite(x) || x <= 0)) throw new Error(`Missing or invalid samples: ${framework} ${benchmark}`);
  return l;
};
// Each machine's median, then their geometric mean, so that no machine counts more because it's slower.
const value = (framework, benchmark) => Math.exp(mean(machines.map((m) => Math.log(median(samples(m, framework, benchmark))))));
// Two frameworks tie when their difference is within two standard errors. It's taken within each round of
// each machine, where they ran next to each other.
const tied = (a, b, benchmark) => {
  const d = machines.flatMap((m) => Array.from({ length: rounds }, (_, r) => {
    const [x, y] = [a, b].map((f) => { const l = samples(m, f, benchmark), n = l.length / rounds; return median(l.slice(r * n, r * n + n)); });
    return Math.log(x / y);
  })), m = mean(d);
  return Math.abs(m) <= 2 * Math.sqrt(mean(d.map((x) => (x - m) ** 2)) / (d.length - 1));
};
const cells = (id) => entries.map(([key]) => value(key, id));
const best = rows.map(([id]) => Math.min(...cells(id)));
const sum = weights.reduce((a,b) => a+b);
const scores = entries.map(([key]) => Math.exp(rows.reduce((s,[id],i) => s + weights[i]*Math.log(value(key,id)/best[i]),0)/sum));
/** The lowest of the frameworks wins a row and the highest loses it. Vanilla JS, the last one, is for reference. */
function compare(vals, digits, benchmark) {
  const own = vals.slice(0, -1), first = own.indexOf(Math.min(...own)), last = own.indexOf(Math.max(...own));
  return vals.map((value, i) => ({
    number: value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    best: i === first, worst: i === last, tied: i < own.length && i !== first && !!benchmark && tied(entries[i][0], entries[first][0], benchmark),
  }));
}
const lines = () => [
  ...rows.map(([id, label]) => [label, compare(cells(id), 1, id)]),
  ['Overall score', compare(scores, 2)],
  ...sizes.map(([id, label]) => [label, compare(cells(id), 1, id === '43_first-paint' && id)]),
];

/** The README's table: a picture, because Markdown can't colour a cell. */
export function publicBenchmark() {
  const won = lines().filter(([, v]) => v[0].best).length, lost = lines().filter(([, v]) => v[0].worst).length;
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="charts/public-benchmark-dark.svg">
  <img src="charts/public-benchmark-light.svg" width="860" alt="js-framework-benchmark: ${entries.map(([, n]) => n).join(', ')}. The winner of each row is green and the loser is red, with Vanilla JS for reference. Flinch wins ${won} of ${lines().length} rows and loses ${lost || 'none'}. The numbers as text are on the page linked below.">
</picture>`;
}

/** The same as text, for the page about the method. */
export function publicBenchmarkText() {
  return [
    ['', ...entries.map(([, name]) => name)],
    ['---', ...entries.map(() => '---:')],
    ...lines().map(([label, values]) => [label, ...values.map((v) => (v.best ? `**${v.number}** (winner)` : v.worst ? `${v.number} (loser)` : v.tied ? `${v.number} (tied)` : v.number))]),
  ].map((line) => `| ${line.join(' | ')} |`).join('\n');
}

const themes = {
  light: { edge: '#d0d7de', header: '#f6f8fa', page: '#ffffff', text: '#1f2328', muted: '#656d76', win: '#2da44e', winText: '#ffffff', lose: '#ffd8d3', loseText: '#a40e26' },
  dark: { edge: '#30363d', header: '#161b22', page: '#0d1117', text: '#e6edf3', muted: '#8d96a0', win: '#238636', winText: '#ffffff', lose: '#5a1e20', loseText: '#ffc1ba' },
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function publicBenchmarkSvg(mode) {
  const c = themes[mode], all = lines(), rowH = 38, headH = 44, first = 196, W = 860, w = (W - first) / entries.length, last = entries.length - 1;
  if (!c) throw new Error('Unknown benchmark theme');
  const foot = 40, H = headH + all.length * rowH + foot, mid = (i) => first + w * (i + 0.5);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="title" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="15">\n<title id="title">js-framework-benchmark, with the winner and the loser of each row marked</title>`];
  out.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="${H - foot - 1}" rx="6" fill="${c.page}" stroke="${c.edge}"/>`);
  out.push(`<path d="M1 ${headH}V7a6 6 0 0 1 6-6H${W - 7}a6 6 0 0 1 6 6V${headH}Z" fill="${c.header}"/>`);
  entries.forEach(([, name], i) => out.push(`<text x="${mid(i)}" y="28" text-anchor="middle" font-weight="${i ? 600 : 800}" fill="${i === last ? c.muted : c.text}">${esc(name)}</text>`));
  all.forEach(([label, vals], r) => {
    const y = headH + r * rowH;
    out.push(`<path d="M1 ${y}H${W - 1}" stroke="${c.edge}"${r === rows.length ? ' stroke-width="2"' : ''}/>`);
    out.push(`<text x="16" y="${y + 24}" fill="${c.text}">${esc(label)}</text>`);
    vals.forEach((v, i) => {
      if (v.best || v.worst) out.push(`<rect data-mark="${v.best ? 'winner' : 'loser'}" x="${first + w * i + 6}" y="${y + 6}" width="${w - 12}" height="${rowH - 12}" rx="5" fill="${v.best ? c.win : c.lose}"/>`);
      out.push(`<text x="${mid(i)}" y="${y + 24}" text-anchor="middle" fill="${v.best ? c.winText : v.worst ? c.loseText : i === last ? c.muted : c.text}"${v.best ? ' font-weight="700"' : ''} font-variant-numeric="tabular-nums">${v.tied ? '≈ ' : ''}${esc(v.number)}</text>`);
    });
  });
  const y = H - 14, key = (x, fill, text) => out.push(`<rect x="${x}" y="${y - 12}" width="22" height="16" rx="4" fill="${fill}"/><text x="${x + 30}" y="${y + 1}" font-size="13" fill="${c.muted}">${text}</text>`);
  key(16, c.win, 'winner'); key(104, c.lose, 'loser');
  out.push(`<text x="180" y="${y + 1}" font-size="13" fill="${c.muted}">≈ too close to the winner to call</text>`);
  out.push(`<text x="${W - 16}" y="${y + 1}" font-size="13" text-anchor="end" fill="${c.muted}">Times in milliseconds. Vanilla JS is for reference.</text>`);
  out.push('</svg>', '');
  return out.join('\n');
}
