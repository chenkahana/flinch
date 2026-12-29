// What moving the mouse over the page costs when nothing is being dragged.
import { readFile } from 'node:fs/promises';
import { thinWindow } from './thin-dom.mjs';
import { fire } from '../src/drive.js';
const window = thinWindow(), { document } = window; Object.assign(globalThis, { window, document });
const bytes = new Uint8Array(await readFile('data/diff.json'));
const wasm = { blood: 'out/review.wasm', 'blood-web-view': 'out/review_view.wasm', 'blood-web-slots': 'out/review_slots.wasm' };
for (const name of ['react-new', 'blood', 'blood-web-view', 'blood-web-slots']) {
  const box = document.createElement('div'); document.body.appendChild(box);
  const app = (await import(`../build/${name}.js`)).open(box, { bytes }, { virtual: false, tall: 800 }, wasm[name] && await WebAssembly.compile(await readFile(wasm[name])));
  const lines = box.querySelectorAll('.line'), xs = [];
  for (let i = 0; i < 600; i++) {
    const a = lines[(i * 37) % lines.length].children[1], b = lines[(i * 37 + 37) % lines.length].children[1], from = performance.now();
    if (app.steps) fire(b, 'pointermove'); else { fire(a, 'mouseout', { relatedTarget: b }); fire(b, 'mouseover', { relatedTarget: a }); }
    xs.push(performance.now() - from);
    await new Promise(setImmediate);
  }
  xs.splice(0, 100); xs.sort((a, b) => a - b);
  console.log(name, 'one mouse move, ms: median', xs[250].toFixed(4), 'slowest 5%', xs[475].toFixed(4));
  app.close(); box.remove();
}
process.exit(0);
