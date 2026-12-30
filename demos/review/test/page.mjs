// Opens the demo page's own files in a simulated document, tries every control, and runs the race.
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFile } from 'node:fs/promises';
const [mode = 'part'] = process.argv.slice(2);
const errors = [], vc = new VirtualConsole();
vc.on('jsdomError', (e) => { if (!/stylesheet|Could not load link/.test(e.message)) errors.push(e.message); });
let html = await readFile('page/index.html', 'utf8');
for (const f of ['versions.js', 'blood-module.js']) { const js = await readFile(`page/${f}`, 'utf8'); html = html.replace(`<script src="${f}"></script>`, () => `<script>${js.replace(/<\/script/g, '<\\/script')}</script>`); }
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
  Object.assign(w, { WebAssembly, TextDecoder, TextEncoder, Uint8Array, Uint32Array, MessageChannel });
  w.fetch = async () => ({ ok: true, json: async () => JSON.parse(await readFile('page/diff.json', 'utf8')) });
  Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return 520; } });
  Object.defineProperty(w.HTMLElement.prototype, 'scrollHeight', { get() { return 330000; } });
} });
const { document } = dom.window, $ = (id) => document.getElementById(id), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const idle = async () => { for (let i = 0; i < 400; i++) { await wait(100); if (!/Opening/.test($('what').textContent) && ![...$('who').children].some((b) => b.disabled && b.dataset.k !== 'reactOld')) return; } throw new Error('never settled'); };
const state = () => `${$('ms').textContent} ${$('what').textContent} | ${document.querySelectorAll('.view .line').length} lines | ${$('about').textContent}`;
await idle(); console.log('start:', state());
if (mode !== 'part') { [...$('how').children].find((b) => b.dataset.k === mode).click(); await idle(); console.log(mode, state()); }
for (const k of mode === 'window' ? ['reactNew', 'bloodWebView', 'bloodWebSlots', 'blood'] : ['reactNew', 'bloodWebView', 'bloodWebSlots', 'blood', 'reactOld']) { [...$('who').children].find((b) => b.dataset.k === k).click(); await idle(); console.log(k, state()); }
$('race').click();
for (let i = 0; i < 4000 && !/Done|stopped/.test($('progress').textContent); i++) await wait(200);
console.log($('progress').textContent, '|', $('source').textContent);
console.log([...document.querySelectorAll('.tests > div')].map((d) => d.querySelector('h3').textContent + ': ' + [...d.querySelectorAll('.res')].map((b) => b.textContent).join('; ')).join('\n'));
console.log('errors:', errors);
process.exit(errors.length ? 1 : 0);
