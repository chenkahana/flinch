// Every version must show exactly the same page after every step, or the race means nothing.
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
const names = ['react-memo', 'react-compiler', 'react-store', 'signals', 'blood'];
const module = new WebAssembly.Module(await readFile(new URL('../out/market.wasm', import.meta.url)));
const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document });
const pages = {};
for (const n of names) {
  const box = document.createElement('div');
  document.body.appendChild(box);
  const { open } = await import(`../build/${n}.js`);
  pages[n] = { box, app: open(box, { rows: 100000, slots: 30, seed: 7 }, module) };
}
const read = (box) => {
  const rows = [...box.querySelectorAll('.row')].map((r) => [r.style.transform, ...[...r.children].map((c) => `${c.className}=${c.textContent}`)].join('|'));
  rows.sort((a, b) => +/\((\d+)/.exec(a)[1] - +/\((\d+)/.exec(b)[1]);
  return [[...box.querySelector('.head').children].map((c) => `${c.className}=${c.textContent}`).join('|'), ...rows].join('\n');
};
const steps = [['start'], ['poke', 3], ['poke', 90000], ['tick', 1], ['tick', 1000], ['scroll', 1], ['scroll', 5], ['tick', 5000], ['scroll', 99999], ['tick', 100000], ['poke', 99999], ['scroll', 0], ['tick', 100]];
let state = 11;
for (let i = 0; i < 200; i++) { state = (state * 48271) % 2147483647; steps.push([['tick', 500], ['poke', state % 100000], ['scroll', state % 100000], ['scroll', state % 40]][state % 4]); }
let checks = 0;
for (const [what, n] of steps) {
  for (const p of names) if (what !== 'start') pages[p].app[what](n);
  const want = read(pages['react-memo'].box);
  for (const p of names) {
    if (read(pages[p].box) !== want) { console.error('DIFFERENT', p, what, n, '\n', read(pages[p].box).slice(0, 300), '\n--\n', want.slice(0, 300)); process.exit(1); }
    checks++;
  }
}
console.log(`same page in all ${names.length} versions after each of ${steps.length} steps (${checks} comparisons)`);
console.log(read(pages.blood.box).split('\n').slice(0, 3).join('\n'));
for (const [what, n] of [['poke', 3], ['tick', 1000], ['scroll', 1]]) {
  for (const p of names) pages[p].app.scroll(0);
  console.log(what, n, Object.fromEntries(names.map((p) => { pages[p].app[what](n); return [p, pages[p].app.count.drawn]; })));
}
process.exit(0);
