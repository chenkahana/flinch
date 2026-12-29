// Opens the demo page's own files in a simulated document, presses every control, and runs the race.
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFile } from 'node:fs/promises';
const errors = [], vc = new VirtualConsole();
vc.on('jsdomError', (e) => { if (!/stylesheet|Could not load link/.test(e.message)) errors.push(e.message); });
vc.on('error', (e) => errors.push(String(e)));
let html = await readFile('page/index.html', 'utf8');
for (const f of ['versions.js', 'blood-module.js']) { const js = await readFile(`page/${f}`, 'utf8'); html = html.replace(`<script src="${f}"></script>`, () => `<script>${js.replace(/<\/script/g, '<\\/script')}</script>`); }
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) { Object.assign(w, { WebAssembly, TextDecoder, Uint8Array, Uint32Array, Int32Array }); } });
const { document } = dom.window, $ = (id) => document.getElementById(id), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => `${$('ran').textContent} ${$('ranText').textContent}`;
await wait(500);
console.log('open:', state(), '| rows on page', document.querySelectorAll('.row').length, '|', $('list').querySelector('.total').textContent);
for (const engine of ['useBlood', 'useReact']) {
  $(engine).click();
  $('one').click(); console.log(engine, state());
  $('many').click(); console.log(engine, state());
  document.querySelector('.row .price').click(); console.log(engine, state());
  $('play').click(); await wait(1500); console.log(engine, state(), '|', $('speed').textContent); $('play').click();
}
$('race').click();
for (let i = 0; i < 200 && !/Done|stopped/.test($('progress').textContent); i++) await wait(500);
console.log($('progress').textContent, '|', $('source').textContent);
console.log([...document.querySelectorAll('.tests > div')].map((d) => d.querySelector('h3').textContent + ': ' + [...d.querySelectorAll('.bar')].map((b) => b.textContent).join('; ')).join('\n'));
console.log('errors:', errors);
process.exit(errors.length ? 1 : 0);
