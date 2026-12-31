// Times the public benchmark's table without a browser's own drawing, for one or more built apps:
//   node compiler/bench/table.mjs [rounds] name=folder/dist name=folder/dist ...
// Every round is a new process for each app, in another order each time. Prints the middle of all rounds, in ms.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { openWindow, click } from '../../demos/table/bench/dom.mjs';
const args = process.argv.slice(2), middle = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

if (args[0] === 'one') await one(); else race();

async function one() {
  const document = openWindow('<div id="main"></div>'), root = document.getElementById('main');
  const { mount } = await import(path.resolve(args[1], 'app.js')), app = await mount(root);
  const body = () => document.getElementById('tbody'), press = (id) => click(document.getElementById(id));
  const row = (i) => { let e = body().firstChild; while (i--) e = e.nextSibling; return e; };
  const took = {}, time = (name, f) => { globalThis.gc?.(); const t = performance.now(); f(); (took[name] ??= []).push(performance.now() - t); };
  const wash = () => press('clear');
  for (let k = 0; k < 14; k++) {
    // The first five rounds warm up.
    if (k === 5) for (const n in took) delete took[n];
    time('create 1,000', () => press('run'));
    time('replace 1,000', () => press('run'));
    time('update every 10th', () => press('update'));
    let e = row(400 + k).firstChild.nextSibling.firstChild; time('select', () => click(e));
    time('swap', () => press('swaprows'));
    e = row(500).childNodes[2].firstChild; time('remove', () => click(e));
    // Only in a table whose rows have state of their own.
    if (row(3).childNodes.length > 4) { e = row(600).childNodes[4].firstChild; time('own state of a row', () => click(e)); }
    time('append 1,000', () => press('add'));
    time('clear', wash);
    if (k % 3 === 2) { time('create 10,000', () => press('runlots')); wash(); }
  }
  // The stand-in window has no console.
  process.stdout.write(JSON.stringify({ ...Object.fromEntries(Object.entries(took).map(([n, l]) => [n, middle(l)])), 'memory (MB)': app.memory() / 1048576 }));
}

function race() {
  const rounds = /^\d+$/.test(args[0]) ? +args.shift() : 9, apps = args.map((a) => a.split('=')), all = {};
  for (let r = 0; r < rounds; r++) for (let i = 0; i < apps.length; i++) {
    const [name, dist] = apps[(i + r) % apps.length], p = spawnSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), 'one', dist], { encoding: 'utf8' });
    if (p.status !== 0) { console.error(p.stderr); process.exit(1); }
    for (const [what, ms] of Object.entries(JSON.parse(p.stdout.trim().split('\n').pop()))) ((all[what] ??= {})[name] ??= []).push(ms);
  }
  console.table(Object.fromEntries(Object.entries(all).map(([what, by]) => [what, Object.fromEntries(Object.entries(by).map(([name, l]) => [name, +middle(l).toFixed(3)]))])));
  if (process.env.RAW) console.log(JSON.stringify(all));
}
