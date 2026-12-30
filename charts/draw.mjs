// Draws every chart from the raw results, once for light pages and once for dark ones.
// node charts/draw.mjs
import { writeFileSync } from 'node:fs';
import { prices, review2, review3, length } from '../scripts/numbers.mjs';

export const NAME = 'Flinch';
const W = 480, PAD = 20, FONT = `system-ui, -apple-system, 'Segoe UI', Inter, sans-serif`;
// The colours pass the usual checks for colour-blind readers in both modes, and every bar is also named in words.
const THEMES = {
  light: { page: '#ffffff', edge: '#e0e0e0', ink: '#191919', soft: '#666666', grid: '#e7e7e7', axis: '#c2c2c2', rest: '#c9ccd1', flinch: '#ec4647', rewrite: '#257de0', old: '#00b894', web: '#f2a600', hand: '#6a4ce2', other: '#8a919b', onMark: '#ffffff' },
  dark: { page: '#191919', edge: '#3a3a3a', ink: '#efefef', soft: '#9c9c9c', grid: '#303030', axis: '#474747', rest: '#4a4e55', flinch: '#eb6263', rewrite: '#338ced', old: '#00a888', web: '#d28e05', hand: '#9887ef', other: '#7d848e', onMark: '#ffffff' },
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f = (n) => +n.toFixed(2);

/** Breaks text into lines by a cautious guess at its width, so it fits in any system font. */
function wrap(s, size, width = W - 2 * PAD) {
  const room = Math.floor(width / (size * 0.54)), out = [''];
  for (const word of s.split(' ')) { const line = out.at(-1); if (line && line.length + 1 + word.length > room) out.push(word); else out[out.length - 1] = line ? `${line} ${word}` : word; }
  return out;
}

/** A sheet with a title, a line under it, a drawing and a note. `body` gets the top and returns the bottom. */
function sheet(file, { title, sub, note, alt }, body) {
  for (const [mode, c] of Object.entries(THEMES)) {
    const out = [];
    const text = (x, y, s, { size = 15, fill = c.ink, weight = 400, anchor = 'start' } = {}) => out.push(`<text x="${f(x)}" y="${f(y)}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}">${esc(s)}</text>`);
    const para = (y, s, o) => { for (const l of wrap(s, o.size)) { text(PAD, y, l, o); y += o.size * 1.35; } return y; };
    let y = para(36, title, { size: 21, weight: 700 });
    y = para(y + 1, sub, { size: 15, fill: c.soft });
    y = body({ c, out, text, y: y + 6 });
    if (note) y = para(y + 24, note, { size: 13, fill: c.soft }) - 14;
    const H = Math.ceil(y + 18);
    writeFileSync(new URL(`${file}-${mode}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(alt).replace(/"/g, '&quot;')}" font-family="${FONT}">
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="${c.page}" stroke="${c.edge}"/>
${out.join('\n')}
</svg>\n`);
  }
  pictures[file] = alt;
}
export const pictures = {};

/** A bar with a square start and a rounded end. */
const bar = (x, y, w, h, fill) => { const r = Math.min(4, w / 2); return `<path d="M${f(x)} ${f(y)}h${f(w - r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r)}v${f(h - 2 * r)}a${f(r)} ${f(r)} 0 0 1 -${f(r)} ${f(r)}h-${f(w - r)}z" fill="${fill}"/>`; };

/** Groups of named bars on one scale that starts at zero. */
function bars({ c, out, text, y }, groups, { max, ticks, unit, show, mark, thick = 22, right = 74 }) {
  const x0 = PAD, x1 = W - PAD - right, at = (v) => x0 + (x1 - x0) * v / max, top = y, late = [];
  for (const g of groups) {
    if (g.title) { y += 26; late.push(() => {}); text(x0, y, g.title, { weight: 700 }); y += 4; }
    for (const [name, value, kind] of g.rows) {
      if (name) { y += 21; text(x0, y, name); y += 7; } else y += 3;
      out.push(bar(x0, y, Math.max(at(value) - x0, 1.5), thick, c[kind]));
      text(Math.max(at(value), x0 + 1.5) + 8, y + thick / 2 + 5, show(value), { weight: 700 });
      y += thick;
    }
  }
  y += 10;
  const lines = [];
  for (const t of ticks) lines.push(`<line x1="${f(at(t))}" x2="${f(at(t))}" y1="${f(top + 8)}" y2="${f(y)}" stroke="${t ? c.grid : c.axis}"/>`);
  out.unshift(...lines);
  if (mark) {
    out.push(`<line x1="${f(at(mark.value))}" x2="${f(at(mark.value))}" y1="${f(top + 8)}" y2="${f(y)}" stroke="${c.soft}" stroke-width="1.5" stroke-dasharray="6 4"/>`);
  }
  for (const t of ticks) text(at(t), y + 18, `${t.toLocaleString('en')}${t === ticks.at(-1) && unit ? ` ${unit}` : ''}`, { size: 13, fill: c.soft, anchor: t ? 'middle' : 'start' });
  return ticks.length ? y + 20 : y - 4;
}
function legend({ c, out, text }, y, items) {
  let x = PAD;
  for (const [name, kind] of items) {
    const w = 18 + name.length * 7.7 + 16;
    if (x + w > W - PAD + 12) { x = PAD; y += 22; }
    out.push(`<rect x="${x}" y="${y}" width="12" height="12" rx="3" fill="${c[kind]}"/>`);
    text(x + 18, y + 11, name, { size: 14 });
    x += w;
  }
  return y + 14;
}

const OLD = `GitHub's old design`, NEW = `GitHub's rewrite`;
const REBUILT = 'Both GitHub versions are our rebuilds from its article.';
const three = (get) => [[OLD, get('old'), 'old'], [NEW, get('rewrite'), 'rewrite'], [NAME, get('flinch'), 'flinch']];
const phone = { old: review3.phone.reactOld, rewrite: review3.phone.reactNew, web: review3.phone.bloodWebView, hand: review3.phone.bloodWebSlots, flinch: review3.phone.blood };
const cloud = { old: review3.cloud['react-old'], rewrite: review3.cloud['react-new'], web: review3.cloud['blood-web-view'], hand: review3.cloud['blood-web-slots'], flinch: review3.cloud.blood };
const ms = (v) => `${v < 1 ? +v.toPrecision(2) : v < 10 ? +v.toFixed(1) : Math.round(v)} ms`;
const whole = (v) => Math.round(v).toLocaleString('en');
const half = (v) => `${v} ms`;

sheet('open-review-phone', {
  title: 'Opening a big code review on an iPhone', sub: 'Time until it is on the screen. Shorter is better.',
  note: `Middle of 3 tries each, ${review3.phone.rows.toLocaleString('en')} rows. ${REBUILT}`,
  alt: `Bar chart. Time until the review is on an iPhone's screen: GitHub's old design ${phone.old.drawn.first} ms, GitHub's rewrite ${phone.rewrite.drawn.first} ms, ${NAME} ${phone.flinch.drawn.first} ms.`,
}, (s) => bars(s, [{ rows: three((k) => phone[k].drawn.first) }], { max: 400, ticks: [0, 100, 200, 300, 400], unit: 'ms', show: half }));

const CLICKS = [['pick', 'Select a line'], ['drag', 'Drag the selection one row'], ['open', 'Open a comment box'], ['comment', 'Post a comment'], ['fold', 'Fold a file'], ['unfold', 'Unfold it']];
sheet('clicks-phone', {
  title: `Clicks are a tie with GitHub's rewrite`, sub: 'Time from a tap to the next drawn picture, on an iPhone. Shorter is better.',
  note: `Middle of 18 tries each, 54 for dragging. With nothing to do, the next picture takes ${phone.flinch.drawn.nothing} ms. ${REBUILT}`,
  alt: `Bar chart of six actions on an iPhone, until the next picture is drawn, in milliseconds, for GitHub's old design, GitHub's rewrite and ${NAME}. ${CLICKS.map(([k, n]) => `${n}: ${phone.old.drawn[k]}, ${phone.rewrite.drawn[k]}, ${phone.flinch.drawn[k]}`).join('. ')}.`,
}, (s) => {
  const y = legend(s, s.y + 4, [[OLD, 'old'], [NEW, 'rewrite'], [NAME, 'flinch']]);
  return bars({ ...s, y }, CLICKS.map(([k, title]) => ({ title, rows: three((v) => phone[v].drawn[k]).map(([, v, kind]) => ['', v, kind]) })), { max: 125, ticks: [0, 50, 100], unit: 'ms', show: half, thick: 17 });
});

sheet('one-click-phone', {
  title: 'Most of a click comes after the framework is done', sub: 'Selecting one line on an iPhone, from the tap to the next drawn picture.',
  note: `Middle of 18 tries. The phone's clock counts whole milliseconds. That the rest is mostly Safari redrawing is our reading, not a direct measurement.`,
  alt: `Stacked bar chart of selecting one line on an iPhone. The page is changed after ${phone.old.shown.pick} ms in GitHub's old design, ${phone.rewrite.shown.pick} ms in the rewrite and ${phone.flinch.shown.pick} ms in ${NAME}. The next picture is drawn after ${phone.old.drawn.pick}, ${phone.rewrite.drawn.pick} and ${phone.flinch.drawn.pick} ms.`,
}, (s) => {
  const { c, out, text } = s, x0 = PAD, x1 = W - PAD - 74, at = (v) => x0 + (x1 - x0) * v / 125;
  let y = legend(s, s.y + 4, [['Change the page and lay it out', 'flinch'], ['Until it is drawn', 'rest']]);
  const top = y;
  for (const [name, k] of [[OLD, 'old'], [NEW, 'rewrite'], [NAME, 'flinch']]) {
    const a = phone[k].shown.pick, b = phone[k].drawn.pick;
    y += 24; text(x0, y, `${name}: page changed after ${a} ms`); y += 7;
    out.push(`<rect x="${x0}" y="${y}" width="${f(at(a) - x0)}" height="22" fill="${c.flinch}"/>`, bar(at(a) + 2, y, at(b) - at(a) - 2, 22, c.rest));
    text(at(b) + 8, y + 16, half(b), { weight: 700 });
    y += 22;
  }
  y += 10;
  for (const t of [0, 25, 50, 75, 100, 125]) { out.unshift(`<line x1="${f(at(t))}" x2="${f(at(t))}" y1="${f(top + 8)}" y2="${f(y)}" stroke="${t ? c.grid : c.axis}"/>`); text(at(t), y + 18, `${t}${t === 125 ? ' ms' : ''}`, { size: 13, fill: c.soft, anchor: t ? 'middle' : 'start' }); }
  return y + 20;
});

sheet('pieces-rerun', {
  title: 'Select one line: how many pieces of the page run again?', sub: `The page is built from pieces: ${whole(cloud.old.components)} in the old design, ${whole(cloud.rewrite.components)} in the rewrite, ${whole(cloud.flinch.components)} in ${NAME}.`,
  note: `Typical value from 5 runs, on the whole review. ${REBUILT}`,
  alt: `Bar chart. Pieces that run again when one line is selected: GitHub's old design ${whole(cloud.old.pickRan)}, GitHub's rewrite ${cloud.rewrite.pickRan}, ${NAME} ${cloud.flinch.pickRan}.`,
}, (s) => bars(s, [{ rows: three((k) => cloud[k].pickRan) }], { max: 14000, ticks: [0, 5000, 10000], show: whole }));

sheet('own-work-lab', {
  title: `The framework's own work for one click, in the lab`, sub: 'Selecting a line, without the browser drawing anything. The dashed line is how long a 60-per-second screen shows one picture, 16.7 ms.',
  note: `Whole review, middle of 5 runs, on a cloud computer. In a typical run, the slowest of the old design's 12 clicks took ${Math.round(cloud.old.pickSlow)} ms. ${REBUILT}`,
  alt: `Bar chart of the framework's own work to select a line, without a browser: GitHub's old design ${ms(cloud.old.pick)}, GitHub's rewrite ${ms(cloud.rewrite.pick)}, ${NAME} ${ms(cloud.flinch.pick)}. One picture on a 60-per-second screen lasts 16.7 ms.`,
}, (s) => bars(s, [{ rows: three((k) => cloud[k].pick) }], { max: 20, ticks: [0, 5, 10, 15, 20], unit: 'ms', show: ms, mark: { value: 1000 / 60 } }));

sheet('memory-lab', {
  title: 'Memory for keeping the review open', sub: 'In megabytes, in the lab. Less is better.',
  note: `Middle of 5 runs. The browser's own memory is not counted. ${REBUILT}`,
  alt: `Bar chart of memory: GitHub's old design ${whole(cloud.old.memory)} MB, GitHub's rewrite ${whole(cloud.rewrite.memory)} MB, ${NAME} ${whole(cloud.flinch.memory)} MB.`,
}, (s) => bars(s, [{ rows: three((k) => cloud[k].memory) }], { max: 250, ticks: [0, 50, 100, 150, 200, 250], unit: 'MB', show: (v) => `${whole(v)} MB` }));

const FIVE = [['blood', NAME, 'flinch'], ['signals', 'Plain JavaScript, same idea', 'other'], ['react-store', 'React, tuned by hand', 'other'], ['react-compiler', 'React with its compiler', 'other'], ['react-memo', 'React, the usual way', 'other']];
sheet('one-price-phone', {
  title: 'One price out of 100,000 changes, on an iPhone', sub: 'Time to change the page. Every one of these feels instant: one picture on the screen lasts about 17 ms.',
  note: 'Middle of 5 rounds. Page layout is included, drawing is not.',
  alt: `Bar chart, in milliseconds, for one changed price on an iPhone. ${FIVE.map(([k, n]) => `${n}: ${prices.phone[k].one.toFixed(3)}`).join('. ')}.`,
}, (s) => bars(s, [{ rows: FIVE.map(([k, n, kind]) => [n, prices.phone[k].one, kind]) }], { max: 0.6, ticks: [0, 0.2, 0.4, 0.6], unit: 'ms', show: (v) => `${v.toFixed(v < 0.1 ? 3 : 2)} ms`, right: 80 }));

const FAST = FIVE.slice(0, 3), micro = (v) => `${v < 10 ? v.toFixed(1) : Math.round(v)} µs`;
sheet('same-idea-lab', {
  title: `Plain JavaScript beats ${NAME} on one change and loses on 1,000`, sub: 'The same idea works without Blood too. Times in the lab, in microseconds (millionths of a second).',
  note: 'Middle of 5 runs. The two halves have different scales. Drawing is not included.',
  alt: `Two bar charts, in microseconds. One price changes: ${FAST.map(([k, n]) => `${n} ${(prices.cloud[k].one * 1000).toFixed(1)}`).join(', ')}. A thousand prices change: ${FAST.map(([k, n]) => `${n} ${Math.round(prices.cloud[k].thousand * 1000)}`).join(', ')}.`,
}, (s) => {
  const y = bars(s, [{ title: 'One price changes', rows: FAST.map(([k, n, kind]) => [n, prices.cloud[k].one * 1000, kind]) }], { max: 10, ticks: [0, 5, 10], unit: 'µs', show: micro });
  return bars({ ...s, y: y + 10 }, [{ title: '1,000 prices change', rows: FAST.map(([k, n, kind]) => [n, prices.cloud[k].thousand * 1000, kind]) }], { max: 250, ticks: [0, 100, 200], unit: 'µs', show: micro });
});

sheet('code-length', {
  title: `${NAME} needs more code today`, sub: 'Lines of code for the same code review page. Fewer is better.',
  note: `Blank lines and comments are left out. ${NAME}'s ${length.blood} lines also cover the version that keeps only visible rows on the page. In React that version is another ${length.rewriteVisible} lines. HTML is not counted for ${NAME}.`,
  alt: `Bar chart of lines of code: GitHub's old design ${length.old}, GitHub's rewrite ${length.rewrite}, ${NAME} ${length.blood}.`,
}, (s) => bars(s, [{ rows: three((k) => ({ old: length.old, rewrite: length.rewrite, flinch: length.blood })[k]) }], { max: 250, ticks: [0, 50, 100, 150, 200, 250], show: whole }));

// ---- Round 3: against Anomaly's blood-web ----

const WEB = 'blood-web', HAND = 'blood-web, updated by hand', us = (v) => `${Math.round(v * 1000)} µs`;
sheet('blood-web-click', {
  title: 'Selecting a line, against blood-web', sub: `The framework's own work, in the lab. Shorter is better. All of these are too short to feel.`,
  note: `Whole review, 14,894 rows. Middle of 5 runs, without the browser's drawing. The old GitHub design took ${ms(cloud.old.pick)}, too long to fit here.`,
  alt: `Bar chart of the framework's own work to select a line: GitHub's rewrite ${ms(cloud.rewrite.pick)}, blood-web ${ms(cloud.web.pick)}, blood-web updated by hand ${ms(cloud.hand.pick)}, ${NAME} ${ms(cloud.flinch.pick)}.`,
}, (s) => bars(s, [{ rows: [[NEW, cloud.rewrite.pick, 'rewrite'], [WEB, cloud.web.pick, 'web'], [HAND, cloud.hand.pick, 'hand'], [NAME, cloud.flinch.pick, 'flinch']] }], { max: 1.5, ticks: [0, 0.5, 1, 1.5], unit: 'ms', show: (v) => `${+v.toPrecision(2)} ms`, right: 84 }));

const LINES = [['blood-web-view', WEB, 'web'], ['react-new', NEW, 'rewrite'], ['blood-web-slots', HAND, 'hand'], ['blood', NAME, 'flinch']];
sheet('blood-web-growth', {
  title: 'The longer the page, the more blood-web works', sub: 'Selecting one line, as rows are added to the page. In milliseconds, in the lab. Lower is better.',
  note: `Middle of 3 runs, and of 5 at 14,894 rows. Drawing is not included. ${NAME} and blood-web updated by hand lie on top of each other, near zero.`,
  alt: `Line chart of the time to select one line on pages of ${review3.growth.map((g) => whole(g.rows)).join(', ')} rows, in milliseconds. ${LINES.map(([k, n]) => `${n}: ${review3.growth.map((g) => +g[k].pick.toPrecision(2)).join(', ')}`).join('. ')}.`,
}, (s) => {
  const { c, out, text } = s;
  const top = legend(s, s.y + 4, LINES.map(([, n, kind]) => [n, kind])) + 22, H = 210, x0 = PAD + 18, x1 = W - PAD - 62;
  const X = (v) => x0 + (x1 - x0) * v / 60000, Y = (v) => top + H - H * v / 6;
  for (const t of [0, 2, 4, 6]) { out.push(`<line x1="${x0}" x2="${x1}" y1="${f(Y(t))}" y2="${f(Y(t))}" stroke="${t ? c.grid : c.axis}"/>`); text(x0 - 8, Y(t) + 5, t, { size: 13, fill: c.soft, anchor: 'end' }); }
  for (const t of [0, 20000, 40000, 60000]) text(X(t), top + H + 20, t === 60000 ? '60,000 rows' : whole(t), { size: 13, fill: c.soft, anchor: 'middle' });
  for (const [k, , kind] of LINES) {
    const pts = review3.growth.map((g) => [X(g.rows), Y(g[k].pick)]);
    out.push(`<path d="M${pts.map((p) => p.map(f).join(' ')).join('L')}" fill="none" stroke="${c[kind]}" stroke-width="2" stroke-linejoin="round"/>`);
    for (const [x, y] of pts) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="4.5" fill="${c[kind]}" stroke="${c.page}" stroke-width="2"/>`);
  }
  const last = review3.growth.at(-1), end = X(last.rows) + 10;
  text(end, Y(last['blood-web-view'].pick) + 5, `${last['blood-web-view'].pick.toFixed(1)} ms`, { weight: 700, size: 14 });
  text(end, Y(last['react-new'].pick) + 3, `${last['react-new'].pick.toFixed(2)} ms`, { weight: 700, size: 14 });
  text(end, Y(0) + 5, `${last.blood.pick.toFixed(2)} ms`, { weight: 700, size: 14 });
  return top + H + 22;
});

sheet('blood-web-open', {
  title: 'Opening the whole review, in the lab', sub: 'The first time, before the browser draws anything. Shorter is better.',
  note: `Middle of 5 runs. These can't be compared with the phone's times, which include drawing. Both GitHub versions are our rebuilds.`,
  alt: `Bar chart of opening the whole review for the first time: GitHub's old design ${whole(cloud.old.fresh)} ms, GitHub's rewrite ${whole(cloud.rewrite.fresh)} ms, blood-web ${whole(cloud.web.fresh)} ms, blood-web updated by hand ${whole(cloud.hand.fresh)} ms, ${NAME} ${whole(cloud.flinch.fresh)} ms.`,
}, (s) => bars(s, [{ rows: [[OLD, cloud.old.fresh, 'old'], [NEW, cloud.rewrite.fresh, 'rewrite'], [WEB, cloud.web.fresh, 'web'], [HAND, cloud.hand.fresh, 'hand'], [NAME, cloud.flinch.fresh, 'flinch']] }], { max: 550, ticks: [0, 100, 200, 300, 400, 500], unit: 'ms', show: (v) => `${whole(v)} ms` }));

const FOUR = [['pick', 'Select a line'], ['drag', 'Drag the selection one row'], ['open', 'Open a comment box'], ['comment', 'Post a comment']];
sheet('blood-web-by-hand', {
  title: `Written by hand, blood-web keeps up with ${NAME}`, sub: 'The framework\'s own work, in the lab, in microseconds (millionths of a second). Shorter is better.',
  note: 'Whole review, middle of 5 runs. On selecting a line, the two swap sides from one run to the next. On the comment actions, every run agrees.',
  alt: `Bar chart in microseconds, blood-web updated by hand against ${NAME}. ${FOUR.map(([k, n]) => `${n}: ${us(cloud.hand[k])} against ${us(cloud.flinch[k])}`).join('. ')}.`,
}, (s) => {
  const y = legend(s, s.y + 4, [[HAND, 'hand'], [NAME, 'flinch']]);
  return bars({ ...s, y }, FOUR.map(([k, title]) => ({ title, rows: [['', cloud.hand[k], 'hand'], ['', cloud.flinch[k], 'flinch']] })), { max: 0.08, ticks: [], show: us, thick: 17 });
});


const ALL = [[OLD, 'old'], [NEW, 'rewrite'], [WEB, 'web'], [HAND, 'hand'], [NAME, 'flinch']];
sheet('blood-web-open-phone', {
  title: 'Opening on an iPhone, all five', sub: 'Time until it is on the screen. Shorter is better.',
  note: `Middle of 3 tries each, ${review3.phone.rows.toLocaleString('en')} rows, one run on one phone. ${REBUILT}`,
  alt: `Bar chart. Time until the review is on an iPhone's screen: ${ALL.map(([n, k]) => `${n} ${phone[k].drawn.first} ms`).join(', ')}.`,
}, (s) => bars(s, [{ rows: ALL.map(([n, k]) => [n, phone[k].drawn.first, k]) }], { max: 400, ticks: [0, 100, 200, 300, 400], unit: 'ms', show: half }));

const SIX = [['pick', 'Select a line'], ['open', 'Open a comment box'], ['comment', 'Post a comment'], ['unfold', 'Unfold a file']];
sheet('blood-web-clicks-phone', {
  title: `On the phone, ${NAME} and blood-web tie on clicks`, sub: 'Time from a tap to the next drawn picture, on an iPhone. Shorter is better.',
  note: `Middle of 18 tries each, one run on one phone. ${NAME} always ran third, fourth or fifth in each round, so the order wasn't even.`,
  alt: `Bar chart of four actions on an iPhone, until the next picture is drawn, in milliseconds, for blood-web, blood-web updated by hand and ${NAME}. ${SIX.map(([k, n]) => `${n}: ${phone.web.drawn[k]}, ${phone.hand.drawn[k]}, ${phone.flinch.drawn[k]}`).join('. ')}.`,
}, (s) => {
  const y = legend(s, s.y + 4, [[WEB, 'web'], [HAND, 'hand'], [NAME, 'flinch']]);
  return bars({ ...s, y }, SIX.map(([k, title]) => ({ title, rows: ['web', 'hand', 'flinch'].map((v) => ['', phone[v].drawn[k], v]) })), { max: 125, ticks: [0, 50, 100], unit: 'ms', show: half, thick: 17 });
});

// ---- Two pictures that explain the idea. They show no measurements. ----

sheet('idea', {
  title: 'You click one line. What moves?', sub: 'Each square is one piece of the page. Coloured squares run again.',
  note: 'A drawing of the idea, not a measurement.',
  alt: `Two grids of squares. On the left, the usual way, a whole section of 48 squares is coloured. On the right, ${NAME}, two squares are coloured.`,
}, ({ c, out, text, y }) => {
  const size = 21, gap = 4, step = size + gap, right = W - PAD - 8 * step + gap;
  y += 20;
  for (const [x, a, b, hit] of [[PAD, 'The usual way:', 'a whole section', (k) => k >= 16 && k < 64], [right, `${NAME}:`, 'only what it touches', (k) => k === 35 || k === 43]]) {
    text(x, y, a, { weight: 700 }); text(x, y + 20, b, { weight: 700 });
    for (let k = 0; k < 80; k++) out.push(`<rect x="${x + (k % 8) * step}" y="${y + 36 + Math.floor(k / 8) * step}" width="${size}" height="${size}" rx="4" fill="${hit(k) ? (x === PAD ? c.other : c.flinch) : c.grid}"/>`);
  }
  return y + 36 + 10 * step;
});

sheet('how-it-works', {
  title: 'How a change finds its way', sub: 'The list of readers is written down by itself, while the page is being drawn.',
  note: 'From the price list demo: one price changes, out of 100,000.',
  alt: 'A flow with three steps. 1: a price changes, row 4 goes from 12.50 to 13.50. 2: Flinch looks up who read that price and finds two pieces, row 4 and the total at the top. 3: only those two run again, and 99,999 other rows are left alone.',
}, ({ c, out, text, y }) => {
  const box = (top, n, title, rows, kind) => {
    const h = 44 + rows.length * 22;
    out.push(`<rect x="${PAD}" y="${top}" width="${W - 2 * PAD}" height="${h}" rx="10" fill="none" stroke="${kind ? c[kind] : c.axis}" stroke-width="${kind ? 2 : 1}"/>`);
    out.push(`<circle cx="${PAD + 24}" cy="${top + 24}" r="13" fill="${kind ? c[kind] : c.other}"/>`);
    text(PAD + 24, top + 29, n, { weight: 700, fill: c.onMark, anchor: 'middle' });
    text(PAD + 48, top + 29, title, { size: 16, weight: 700 });
    rows.forEach((r, i) => text(PAD + 48, top + 53 + i * 22, r));
    return top + h;
  };
  const arrow = (top) => { const x = W / 2; out.push(`<path d="M${x} ${top + 5}v16m-6-6l6 6l6-6" fill="none" stroke="${c.soft}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`); return top + 28; };
  y = arrow(box(y + 8, 1, 'A price changes', ['Row 4 goes from 12.50 to 13.50']));
  y = arrow(box(y, 2, 'Who read that price?', ['Row 4, which shows it', 'The total at the top, which adds it up']));
  return box(y, 3, 'Only those two run again', ['99,999 other rows are left alone'], 'flinch');
});
sheet('graph', {
  title: 'One write, one component, one edit', sub: `The links were recorded while the page was drawn. A write to price 4 follows only its own.`,
  alt: `A graph in three columns: state, components and page. Prices 2 to 6 each link to one row component, and each row to one element. Price 4 is written, from 1250 to 1350, and only its link, row 4 and its element are highlighted. The other rows are untouched.`,
}, ({ c, out, text, y }) => {
  const cols = [PAD, 184, 352], w = [112, 108, 108], h = 38, gap = 14, top = y + 34;
  ['state', 'components', 'page'].forEach((s, i) => text(cols[i] + w[i] / 2, top - 12, s, { size: 14, fill: c.soft, anchor: 'middle' }));
  const mono = (x, yy, s, on) => out.push(`<text x="${x}" y="${yy}" font-size="14" fill="${on ? c.ink : c.soft}" font-weight="${on ? 700 : 400}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace">${esc(s)}</text>`);
  out.push('<style>.run{stroke-dasharray:7 7;animation:run .9s linear infinite}@keyframes run{to{stroke-dashoffset:-14}}@media(prefers-reduced-motion:reduce){.run{animation:none}}</style>');
  for (let k = 0; k < 5; k++) {
    const on = k === 2, yy = top + k * (h + gap), mid = yy + h / 2, line = on ? c.flinch : c.axis;
    for (const [a, b] of [[cols[0] + w[0], cols[1]], [cols[1] + w[1], cols[2]]]) {
      out.push(`<path d="M${a + 4} ${mid}H${b - (on ? 12 : 4)}" stroke="${line}" stroke-width="${on ? 3 : 1.5}" fill="none"${on ? ' class="run"' : ''}/>`);
      if (on) out.push(`<path d="M${b - 13} ${mid - 6}l9 6l-9 6z" fill="${line}"/>`);
    }
    cols.forEach((x, i) => out.push(`<rect x="${x}" y="${yy}" width="${w[i]}" height="${h}" rx="8" fill="${on && i === 0 ? c.flinch : 'none'}" stroke="${line}" stroke-width="${on ? 2 : 1}"/>`));
    if (on) out.push(`<text x="${cols[0] + w[0] / 2}" y="${mid + 5}" font-size="14" fill="${c.onMark}" font-weight="700" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace">price[${k + 2}]</text>`);
    else mono(cols[0] + w[0] / 2, mid + 5, `price[${k + 2}]`);
    mono(cols[1] + w[1] / 2, mid + 5, `Row(${k + 2})`, on);
    mono(cols[2] + w[2] / 2, mid + 5, on ? '1350' : '1250', on);
  }
  return top + 5 * (h + gap) - gap + 8;
});

sheet('three-ways', {
  title: 'One of 1,000 prices changes', sub: 'How each one finds the row to update. Each square stands for 25 rows, and the red one holds the row that changed.',
  note: `A drawing of the logic, not a measurement. React can also touch one row only, if each row has its own state or subscribes to a store.`,
  alt: `Five strips of squares, one for each way. React: every row runs again. React with memo: every row is compared, one runs. blood-web with View.memo: every row's revision is checked, one is described again. blood-web with slots: your code updates one row, and no other row is looked at. ${NAME}: one row runs, found through the list of who read the price, and no other row is looked at.`,
}, ({ c, out, text, y }) => {
  y = legend({ c, out, text }, y + 2, [['updated', 'flinch'], ['looked at, then skipped', 'other'], ['never looked at', 'grid']]) - 4;
  for (const [name, what, all] of [
    ['React', 'runs every row', 'flinch'], ['React with memo', `compares every row's props, runs 1`, 'other'],
    ['blood-web, View.memo', 'checks every revision, runs 1', 'other'], ['blood-web, slots', 'your code goes to that row', 'grid'], [NAME, 'the price knows its reader', 'grid']]) {
    y += 30;
    text(PAD, y, name, { weight: 700 }); text(W - PAD, y, what, { size: 14, fill: c.soft, anchor: 'end' });
    y += 9;
    for (let k = 0; k < 40; k++) out.push(`<rect x="${PAD + (k % 20) * 22.1}" y="${y + Math.floor(k / 20) * 22}" width="19" height="19" rx="4" fill="${k === 4 ? c.flinch : c[all]}"/>`);
    y += 44;
  }
  return y - 4;
});
if (process.argv[1]?.endsWith('draw.mjs')) console.log(`drew ${Object.keys(pictures).length} pictures, light and dark`);
