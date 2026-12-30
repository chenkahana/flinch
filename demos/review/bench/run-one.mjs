// Measures one version in a fresh process. node bench/run-one.mjs NAME all|virtual [FILE]
import { readFile } from 'node:fs/promises';
import { thinWindow, countElements } from './thin-dom.mjs';
import { steps as mouse, until } from '../src/drive.js';
const [name, mode, file = 'data/diff.json'] = process.argv.slice(2);
const virtual = mode === 'virtual', tall = 800;
const window = thinWindow(), { document } = window;
Object.assign(globalThis, { window, document });
const gc = globalThis.gc ?? (() => {}), now = () => performance.now(), later = globalThis.setImmediate;
const tidy = async () => { for (let i = 0; i < 4; i++) await new Promise(later); };
const heap = async () => { await tidy(); gc(); gc(); return process.memoryUsage().heapUsed; };
const bytes = new Uint8Array(await readFile(file)), data = { bytes };
const { open } = await import(`../build/${name}.js`);
const wasm = { blood: 'out/review.wasm', 'blood-web-view': 'out/review_view.wasm', 'blood-web-slots': 'out/review_slots.wasm' }[name];
const module = wasm ? await WebAssembly.compile(await readFile(wasm.replace('.wasm', `${process.env.BUILD ?? ''}.wasm`))) : undefined;
const start = () => { const box = document.createElement('div'); document.body.appendChild(box); const t = now(); const app = open(box, data, { virtual, tall }, module); return { box, app, ms: now() - t }; };
const before = await heap();
let page = start();
const out = { name, mode, firstCold: page.ms, pieces: page.app.count.pieces, elements: countElements(page.box) };
out.heapMB = ((await heap()) - before) / 1e6 + (page.app.memory ? page.app.memory() / 1e6 : 0);
const firsts = [];
for (let i = 0; i < (virtual ? 10 : 3); i++) { page.app.close(); await tidy(); page.box.remove(); gc(); page = start(); firsts.push(page.ms); }
await tidy();
const median = (xs) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const stats = (xs) => { const s = [...xs].sort((a, b) => a - b); return { median: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)], max: s.at(-1), n: s.length }; };
out.first = median(firsts);

let seed = 99;
const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
const { app, box } = page, steps = app.steps ?? mouse;
const t = {}, ran = {};
/** Times one action, from the event to the moment the page shows the result. */
async function time(key, act) {
  app.reset?.();
  const from = now(), check = act();
  await until(check, later);
  (t[key] ??= []).push(now() - from);
  (ran[key] ??= []).push(app.count.ran);
  await tidy();
}
let lines = box.querySelectorAll('.line');
const heads = () => box.querySelectorAll('.filehead');
const rounds = virtual ? 60 : +(process.env.ROUNDS ?? 16);
for (let i = 0; i < rounds; i++) {
  if (i === 4) for (const k in t) t[k] = [];                 // the first rounds only warm up
  if (virtual) { app.scroll(random(300000)); await tidy(); lines = box.querySelectorAll('.line'); }
  // Any line on the page, so a longer file is picked more often, as a reader would. Five rows in a row are needed.
  let a; do a = random(lines.length - 6); while (lines[a].parentNode !== lines[a + 5].parentNode);
  const row = lines[a];
  // Start from another selected line, so that every version has the same highlight to move.
  await until(steps.pick(lines[a + 5]), later); await tidy();
  await time('pick', () => steps.press(row));
  for (let k = 0; k < 5; k++) await time('drag', () => steps.over(lines[a + k], lines[a + k + 1]));
  await until(steps.release(lines[a + 5]), later); await tidy();
  const b = lines[a + 2];
  await time('open', () => steps.open(b));
  await time('cancel', () => steps.cancel(b));
  await until(steps.open(b), later); await tidy();
  await until(steps.type(b, 'Can this go too?'), later); await tidy();
  await time('comment', () => steps.save(b));
  if (!virtual) {
    const head = lines[a].parentNode.firstChild;
    await time('fold', () => steps.fold(head));
    await time('unfold', () => steps.fold(head));
    lines = box.querySelectorAll('.line');
  }
}
if (virtual) {
  let top = 20000;
  for (let i = 0; i < 300; i++) await time('scroll', () => { app.scroll((top += 66)); return () => true; });
  for (let i = 0; i < 100; i++) await time('jump', () => { app.scroll(random(300000)); return () => true; });
}
out.times = Object.fromEntries(Object.entries(t).map(([k, xs]) => [k, stats(xs)]));
out.ran = Object.fromEntries(Object.entries(ran).map(([k, xs]) => [k, median(xs)]));
console.log(JSON.stringify(out));
process.exit(0);
