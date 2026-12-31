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
  ['41_size-uncompressed', 'Uncompressed, KiB'],
  ['42_size-compressed', 'Compressed, KiB'],
  ['43_first-paint', 'First paint, ms'],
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
function compare(vals, digits, benchmark) {
  const own = vals.slice(0, -1), winner = Math.min(...own), first = own.indexOf(winner); // the last one is plain JavaScript, for reference
  return vals.map((value, i) => ({
    number: value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    best: i === first, tied: i < own.length && i !== first && !!benchmark && tied(entries[i][0], entries[first][0], benchmark),
  }));
}
const sections = () => [
  ['Operation (ms)', rows.map(([id, label]) => [label, compare(cells(id), 1, id)])],
  ['Summary', [
    ['Weighted CPU score', compare(scores, 3)],
    ...sizes.map(([id, label]) => [label, compare(cells(id), 1, id === '43_first-paint' && id)]),
  ]],
];

export function publicBenchmark() {
  const section = (heading, lines) => [
    [heading, ...entries.map(([, name]) => name)],
    ['---', ...entries.map(() => '---:')],
    ...lines.map(([label, values]) => [label, ...values.map(v => v.number + (v.best ? ' (best)' : v.tied ? ' (tied)' : ''))]),
  ].map(line => `| ${line.join(' | ')} |`).join('\n');
  return [
    '<picture>',
    '  <source media="(prefers-color-scheme: dark)" srcset="charts/public-benchmark-dark.svg">',
    '  <img src="charts/public-benchmark-light.svg" width="800" alt="JS Framework Benchmark. Green cells mark the fastest framework in each row, and those that tie with it. Vanilla JS is a reference. Accessible text table follows.">',
    '</picture>',
    '',
    '<details>',
    '<summary>Benchmark data (text table)</summary>',
    '',
    sections().map(([heading, lines]) => section(heading, lines)).join('\n\n'),
    '',
    '</details>',
  ].join('\n');
}

const themes = {
  light: { edge: '#d0d7de', header: '#f6f8fa', page: '#ffffff', alt: '#f6f8fa', text: '#24292f', muted: '#57606a', win: '#d8f2df', winText: '#116329' },
  dark: { edge: '#30363d', header: '#161b22', page: '#0d1117', alt: '#161b22', text: '#e6edf3', muted: '#adbac7', win: '#194b2c', winText: '#ccf3d5' },
};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function publicBenchmarkSvg(mode) {
  const c = themes[mode], W = 800, widths = [170, ...entries.map(() => 90)], H = 570, rowH = 36;
  if (!c) throw new Error('Unknown benchmark theme');
  const X = widths.map((_, i) => widths.slice(0, i).reduce((a,b) => a+b, 0));
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="title" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="15">\n<title id="title">JS Framework Benchmark, fastest frameworks shaded green</title>`];
  let y = 1;
  for (const [heading, lines] of sections()) {
    const tableH = (lines.length + 1) * rowH;
    out.push(`<rect x="0.5" y="${y-0.5}" width="${W-1}" height="${tableH}" rx="5" fill="${c.page}" stroke="${c.edge}"/>`);
    const labels = [heading, ...entries.map(([, n]) => n)];
    for (let i = 0; i < labels.length; i++) {
      out.push(`<rect x="${X[i]+1}" y="${y}" width="${widths[i]-2}" height="${rowH-1}" fill="${c.header}"/>`);
      out.push(`<text x="${i ? X[i]+widths[i]/2 : 16}" y="${y+23}" text-anchor="${i ? 'middle' : 'start'}" fill="${i === entries.length ? c.muted : c.text}" font-weight="600">${esc(labels[i])}</text>`);
    }
    y += rowH;
    for (const [row, [label, vals]] of lines.entries()) {
      const rowBg = row % 2 ? c.alt : c.page;
      out.push(`<rect x="1" y="${y}" width="${W-2}" height="${rowH-1}" fill="${rowBg}"/>`);
      out.push(`<text x="16" y="${y+23}" fill="${c.text}">${esc(label)}</text>`);
      vals.forEach((v, j) => {
        const i = j+1;
        if (v.best || v.tied) out.push(`<rect data-winner="true" x="${X[i]}" y="${y}" width="${widths[i]}" height="${rowH}" fill="${c.win}"/>`);
        out.push(`<text x="${X[i]+widths[i]-12}" y="${y+23}" text-anchor="end" fill="${v.best || v.tied ? c.winText : j === entries.length - 1 ? c.muted : c.text}" font-variant-numeric="tabular-nums">${esc(v.number)}</text>`);
      });
      out.push(`<path d="M1 ${y}H${W-1}" stroke="${c.edge}"/>`);
      y += rowH;
    }
    for (const x of X.slice(1)) out.push(`<path d="M${x} ${y-tableH}V${y}" stroke="${c.edge}"/>`);
    y += 20;
  }
  out.push('</svg>','');
  return out.join('\n');
}
