// Opening a comment box must put the cursor in it, in every version.
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { steps, until } from '../src/drive.js';
const small = JSON.parse(await readFile('data/diff.json')); small.files = small.files.slice(0, 2); small.lines = small.lines.slice(0, small.files.at(-1).end);
const bytes = new TextEncoder().encode(JSON.stringify(small)), dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document });
const wasm = { blood: 'out/review.wasm', 'blood-web-view': 'out/review_view.wasm', 'blood-web-slots': 'out/review_slots.wasm' };
let bad = 0;
for (const name of ['react-old', 'react-new', 'react-new-virtual', 'blood', 'blood-web-view', 'blood-web-slots']) {
  const box = document.createElement('div'); document.body.append(box);
  const app = (await import(`../build/${name}.js`)).open(box, { bytes }, { virtual: name.endsWith('virtual'), tall: 600 }, wasm[name] && new WebAssembly.Module(await readFile(wasm[name])));
  const row = box.querySelectorAll('.line')[3];
  await until((app.steps ?? steps).open(row), setImmediate); await new Promise((r) => setTimeout(r, 20));
  const ok = document.activeElement === row.querySelector('textarea'); if (!ok) bad++;
  console.log(name, ok ? 'cursor is in the box' : 'NO CURSOR');
  app.close(); box.remove();
}
process.exit(bad);
