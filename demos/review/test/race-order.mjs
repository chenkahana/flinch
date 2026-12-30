// The same check in race order, listing every page change of a pick and a drag.
// Can a version still be working after its change is on the page? Counts what each one leaves for
// later (timers, messages, frames, microtasks), and what it changed, for the race's own steps.
// It also checks which outside functions each Blood module could call.
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { steps as mouse, until } from '../src/drive.js';
const real = { setTimeout, setImmediate, queueMicrotask };
const later = (f) => real.setImmediate(f);
let left = null;
const note = (k) => { if (left) left[k] = (left[k] ?? 0) + 1; };
for (const k of ['setTimeout', 'setImmediate', 'queueMicrotask', 'setInterval']) { const f = globalThis[k]; globalThis[k] = (...a) => { note(k); return f(...a); }; }
const Channel = globalThis.MessageChannel;
globalThis.MessageChannel = class extends Channel { constructor() { super(); const p = this.port2.postMessage.bind(this.port2); this.port2.postMessage = (m) => { note('message'); p(m); }; } };
const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document });
const raf = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame = (f) => { note('frame'); return raf(f); };
for (const k of ['setTimeout', 'setInterval', 'queueMicrotask']) dom.window[k] = globalThis[k];

const all = JSON.parse(await readFile('data/diff.json')), files = all.files.slice(0, 12), data = { ...all, files, lines: all.lines.slice(0, files.at(-1).end) };
const bytes = new TextEncoder().encode(JSON.stringify(data));
const wasm = { blood: 'out/review.wasm', 'blood-web-view': 'out/review_view.wasm', 'blood-web-slots': 'out/review_slots.wasm' };
const table = {};
for (const name of ['react-old', 'react-new', 'blood-web-view', 'blood-web-slots', 'blood']) {
  const module = wasm[name] && new WebAssembly.Module(await readFile(wasm[name]));
  if (module) console.log(name, 'outside functions the module can call:', WebAssembly.Module.imports(module).length);
  const box = document.createElement('div'); document.body.append(box);
  const app = (await import(`../build/${name}.js`)).open(box, { bytes }, { virtual: false, tall: 600 }, module), s = app.steps ?? mouse;
  await new Promise((r) => real.setTimeout(r, 50));
  let records = [];
  const watch = new dom.window.MutationObserver((r) => records.push(...r)); watch.observe(box, { subtree: true, childList: true, attributes: true, characterData: true });
  const row = {}, time = async (key, act) => {
    records = []; left = {};
    await until(act(), later);
    const waiting = { ...left };
    for (let i = 0; i < 20; i++) await new Promise(later);
    left = null; records.push(...watch.takeRecords());
    const c = (row[key] ??= { later: new Set(), changes: new Set() });
    c.later.add(Object.entries(waiting).map(([k, n]) => `${n} ${k}`).join(' + ') || 'nothing'); c.changes.add(records.length);
  };
  // The race's own order: from the second group on, a file has just been folded and unfolded.
  const seen = [];
  const quiet = async (act) => { await until(act(), later); await new Promise((r) => real.setTimeout(r, 5)); };
  for (let i = 0; i < 6; i++) {
    const lines = box.querySelectorAll('.line'), a = 40 + i * 71;
    if (lines[a].parentNode !== lines[a + 5].parentNode) continue;
    await quiet(() => s.pick(lines[a + 5]));
    const say = () => records.map((m) => `${m.type === 'attributes' ? m.attributeName : m.type} on ${m.target.className || m.target.nodeName}`).sort().join(' + ');
    await time('pick', () => s.press(lines[a])); seen.push('pick: ' + say());
    for (let n = 0; n < 3; n++) { await time('drag', () => s.over(lines[a + n], lines[a + n + 1])); seen.push('drag: ' + say()); }
    await quiet(() => s.release(lines[a + 3]));
    await time('open', () => s.open(lines[a + 2])); s.type(lines[a + 2], 'x');
    await time('comment', () => s.save(lines[a + 2]));
    const head = lines[a].parentNode.firstChild;
    await time('fold', () => s.fold(head)); await time('unfold', () => s.fold(head));
    await quiet(() => s.fold(head)); await quiet(() => s.fold(head));
    const end = [...head.parentNode.querySelectorAll('.line')].pop();
    await quiet(() => s.press(end)); await quiet(() => s.release(end));
  }
  console.log(name, '\n  ' + [...seen.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].map(([k, n]) => `${n}x ${k}`).join('\n  '));
  watch.disconnect(); app.close(); box.remove();
  table[name] = Object.fromEntries(Object.entries(row).map(([k, c]) => [k, `leaves ${[...c.later].join(' / ')}; ${[...c.changes].sort((x, y) => x - y).join('-')} changes`]));
}
console.table(table);
process.exit(0);
