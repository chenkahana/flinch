// Every version must show the same page after every action.
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { steps, until } from '../src/drive.js';
const bytes = await readFile('data/diff.json');
const small = JSON.parse(bytes);
const only = process.argv[2] ? +process.argv[2] : 12;      // jsdom is slow, so check the first files
small.files = small.files.slice(0, only); small.lines = small.lines.slice(0, small.files.at(-1).end);
const data = { bytes: new TextEncoder().encode(JSON.stringify(small)) };
const module = new WebAssembly.Module(await readFile(process.env.WASM ?? 'out/review.wasm'));
const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document });
const later = setImmediate;
const read = (box) => {
  const rows = [...box.querySelectorAll('.filehead,.hunk,.line')].map((r) => r.className === 'hunk' ? 'hunk ' + r.textContent : r.className.startsWith('filehead') ? `${r.className} ${r.textContent}`
    : [r.className, ...[...r.querySelectorAll('.num,.mark,.text')].map((c) => c.textContent), ...[...r.querySelectorAll('.text')].map((c) => c.innerHTML), ...[...r.querySelectorAll('.thread')].map((t) => 'said ' + t.textContent), ...[...r.querySelectorAll('.editor')].map(() => 'writing')].join('|'));
  const w = box.querySelector('.window'), s = box.querySelector('.space');
  return [box.querySelector('.bar').textContent, ...(w ? [w.style.transform.replace('translateY(0px)', '') , s.style.height] : []), ...rows];
};
let checks = 0;
async function compare(names, options, run) {
  const pages = [];
  for (const [n, o] of names) {
    const box = document.createElement('div');
    document.body.appendChild(box);
    pages.push({ n, box, app: (await import(`../build/${n}.js`)).open(box, data, { ...options, ...o }, module) });
  }
  const step = async (what, f) => {
    for (const p of pages) { await until(f(p) ?? (() => true), later, 2000).catch((e) => { console.error(what, p.n, e.message); for (const q of pages) { const x = read(q.box); console.error(q.n, x[1], x[2], x.length, x.map((l, i) => (/writing|said/.test(l) ? i : '')).filter(String).join(), x.slice(3, 13).map((l) => l.slice(0, 40)).join('\n   ')); } process.exit(1); }); await new Promise(later); if (!what.startsWith('scroll')) settleScroll(p); }
    const want = read(pages[0].box);
    for (const p of pages) {
      const got = read(p.box);
      const at = want.length === got.length ? want.findIndex((x, i) => x !== got[i]) : -2;
      if (at !== -1) { const k = at === -2 ? [...want.keys()].find((i) => want[i] !== got[i]) ?? want.length : at; console.error(`DIFFERENT after ${what}: ${p.n} (${got.length} rows, wanted ${want.length}) at ${k}\n got  ${got[k]}\n want ${want[k]}`); process.exit(1); }
      checks++;
    }
  };
  await run(step, pages);
  for (const p of pages) { p.app.close(); p.box.remove(); }
}
const rows = (p) => p.box.querySelectorAll('.line'), heads = (p) => p.box.querySelectorAll('.filehead');
const inMain = (row) => { const file = row.closest('.file'); return !file || file === [...file.parentNode.children].sort((a, b) => b.children.length - a.children.length)[0]; };
let seed = 5;
const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
// A browser never scrolls past the end, so neither does this.
const scrollTo = (p, top) => { p.top = Math.max(0, Math.min(top, parseInt(p.box.querySelector('.space').style.height) - 600)); p.app.scroll(p.top); };
const settleScroll = (p) => { if (p.top !== undefined) scrollTo(p, p.top); };
const act = async (step, pages, count) => {
  for (let i = 0; i < count; i++) {
    const n = rows(pages[0]).length, r = random(Math.max(1, n - 6));
    const writing = [...rows(pages[0])].findIndex((x) => x.querySelector('.editor'));
    const kind = random(7);
    if (kind === 0 || n === 0) { if (!heads(pages[0]).length) continue; const f = random(heads(pages[0]).length); await step(`fold ${f}`, (p) => { return steps.fold(heads(p)[f]); }); }
    // The React versions with every row keep one selection per file, so select in one file only.
    else if (kind <= 2 && !inMain(rows(pages[0])[r])) continue;
    else if (kind === 1) await step(`pick ${r}`, (p) => steps.pick(rows(p)[r]));
    else if (kind === 2) {
      await step(`press ${r}`, (p) => steps.press(rows(p)[r]));
      const sameFile = (a, b) => rows(pages[0])[a].parentNode === rows(pages[0])[b].parentNode && !rows(pages[0])[a].closest('.window');
      for (const k of [1, 2, 3, 1]) if (sameFile(r, r + k)) await step(`drag to ${r + k}`, (p) => { const last = p.last ?? rows(p)[r]; p.last = rows(p)[r + k]; return steps.over(last, p.last); });
      await step('release', (p) => { p.last = undefined; return steps.release(rows(p)[r]); });
    } else if (kind === 3 || writing < 0) { if (!rows(pages[0])[r].querySelector('.editor')) await step(`open ${r}`, (p) => steps.open(rows(p)[r])); }
    else if (kind === 4) await step(`cancel ${writing}`, (p) => steps.cancel(rows(p)[writing]));
    else await step(`save ${writing}`, (p) => steps.save(rows(p)[writing], `Why <b>${i}</b>? שלום 👋`));
  }
};
await compare([['react-new', {}], ['react-old', {}], ['blood', {}]], { virtual: false, tall: 600 }, async (step, pages) => {
  await step('start', () => {});
  seed = 5; await act(step, pages, +(process.argv[3] ?? 80));
});
console.log(`all rows on the page: old React, new React and Blood match (${checks} comparisons)`);
checks = 0;
await compare([['react-new-virtual', {}], ['blood', {}]], { virtual: true, tall: 600 }, async (step, pages) => {
  await step('start', () => {});
  const height = small.lines.length * 22;
  for (let i = 0; i < 40; i++) {
    const top = random(4) === 0 ? random(400) : random(height);
    await step(`scroll ${top}`, (p) => scrollTo(p, top));
    await act(step, pages, 3);
  }
});
console.log(`visible rows only: new React and Blood match (${checks} comparisons)`);
process.exit(0);
