#!/usr/bin/env node
// flinch new NAME | check | build | dev | test | guide
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, watch } from 'node:fs';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from './build.mjs';

const GUIDE = fileURLToPath(new URL('../GUIDE.md', import.meta.url));
const [what, name] = process.argv.slice(2), here = process.cwd();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

const APP = `state {
    count: u32 = 0
}

component App() {
    <main>
        <h1>Hello</h1>
        <button onclick={state.count += 1}>Pressed {state.count} times</button>
    </main>
}

style {
    body { font: 16px system-ui; margin: 2rem }
}
`;
const HTML = (title) => `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="modulepreload" href="./app.js">
<link rel="preload" href="./app.wasm" as="fetch" type="application/wasm" crossorigin>
<!-- The build puts the first page's HTML here, so it shows before the app has loaded. -->
<div id="app"><!--flinch--></div>
<script type="module">
  import { mount } from './app.js';
  await mount(document.getElementById('app'));
</script>
`;

function report(r) {
  if (r.ok) return true;
  console.error(r.errors.join('\n\n') + `\n\n${r.errors.length === 1 ? '1 mistake' : r.errors.length + ' mistakes'}`);
  return false;
}

if (what === 'new' && name) {
  const dir = path.resolve(here, name);
  if (existsSync(dir) && readdirSync(dir).length) { console.error(`${dir} isn't empty. Choose another name.`); process.exit(1); }
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  writeFileSync(path.join(dir, 'src/app.flinch'), APP);
  writeFileSync(path.join(dir, 'index.html'), HTML(path.basename(dir).replace(/[<&]/g, '')));
  writeFileSync(path.join(dir, 'AGENTS.md'), readFileSync(GUIDE));
  writeFileSync(path.join(dir, '.gitignore'), '.flinch/\ndist/\n');
  console.log(`Made ${name}. Next:\n  cd ${name}\n  flinch dev\nThe page is src/app.flinch, and AGENTS.md teaches you or your AI the rest.`);
} else if (what === 'check' || what === 'build') {
  const r = build(here, { release: what === 'build', checkOnly: what === 'check' });
  if (!report(r)) process.exit(1);
  console.log(what === 'check' ? 'No mistakes.' : 'Built dist/. Put that folder on any web server.');
} else if (what === 'test') {
  if (!report(build(here, { test: true }))) process.exit(1);
  const dir = path.join(here, 'tests'), files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.test.mjs')).map((f) => path.join(dir, f)) : [];
  if (files.length) process.exit(spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' }).status ?? 1);
  console.log('Passed.');
} else if (what === 'dev') {
  const open = new Set(); let version = 0, bad = '';
  const again = () => { const t = Date.now(), r = build(here); version++; bad = r.ok ? '' : r.errors.join('\n\n'); if (report(r)) console.log(`Built in ${Date.now() - t} ms.`); for (const o of open) o.write(`data: ${version}\n\n`); };
  again();
  let timer; watch(path.join(here, 'src'), () => { clearTimeout(timer); timer = setTimeout(again, 60); });
  const live = '<script>new EventSource("/flinch-dev").onmessage=()=>location.reload()</script>';
  const port = +(process.env.PORT ?? 5173);
  createServer((q, a) => {
    if (q.url === '/flinch-dev') { a.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); open.add(a); q.on('close', () => open.delete(a)); return; }
    let p = path.join(here, 'dist', path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
    if (!p.startsWith(path.join(here, 'dist'))) { a.writeHead(404).end(); return; }
    if (p.endsWith(path.sep) || !existsSync(p)) p = path.join(here, 'dist/index.html');
    const type = TYPES[path.extname(p)] ?? 'application/octet-stream';
    a.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    if (type !== 'text/html') return void a.end(readFileSync(p));
    a.end(bad ? `<!doctype html><meta charset="utf-8"><pre style="font:14px ui-monospace,monospace;padding:2rem;white-space:pre-wrap">${bad.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</pre>${live}` : readFileSync(p, 'utf8') + live);
  }).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port} shows the app, and follows your changes.`));
} else if (what === 'guide') console.log(readFileSync(GUIDE, 'utf8'));
else {
  console.log('flinch new NAME   start an app in a new folder\nflinch dev        show it in the browser, and build again when a file changes\nflinch check      look for mistakes\nflinch test       run its tests\nflinch build      make dist/ for a web server\nflinch guide      how to write an app, on one page');
  process.exit(what ? 1 : 0);
}
