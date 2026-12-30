// Is the race's clock fair? Runs a demo page in a simulated browser that behaves the way Safari
// seems to: after the page changes, the next task that isn't a timer waits for the drawing first. The
// drawing takes 1,000 ms on the page's own clock, so a step that was charged for it stands out. A fair clock charges that to nobody's "changed and laid out" time.
// node test/clock.mjs PAGE.html VERSIONS.js [part|all|window]
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFile } from 'node:fs/promises';
const [pageFile, versionsFile, mode = 'part'] = process.argv.slice(2), DRAW = 1000;
const small = JSON.parse(await readFile('page/diff.json', 'utf8'));
small.files = small.files.slice(0, 24); small.lines = small.lines.slice(0, small.files.at(-1).end);
let html = await readFile(pageFile, 'utf8');
for (const [f, from] of [['versions.js', versionsFile], ['blood-module.js', 'page/blood-module.js']]) { const js = await readFile(from, 'utf8'); html = html.replace(`<script src="${f}"></script>`, () => `<script>${js.replace(/<\/script/g, '<\\/script')}</script>`); }
const errors = [], vc = new VirtualConsole();
vc.on('jsdomError', (e) => { if (!/stylesheet|Could not load link/.test(e.message)) errors.push(e.message); });
let dirty = false, draws = 0, skipped = 0;
const drawNow = () => { if (!dirty) return; dirty = false; draws++; skipped += DRAW; };
const clock = () => performance.now() + skipped;
class Channel {
  constructor() { this.port1 = { onmessage: null }; this.port2 = { postMessage: () => setImmediate(() => { drawNow(); this.port1.onmessage?.({}); }) }; }
}
const dom = new JSDOM(html, { runScripts: 'dangerously', virtualConsole: vc, beforeParse(w) {
  Object.assign(w, { WebAssembly, TextDecoder, TextEncoder, Uint8Array, Uint32Array, MessageChannel: Channel });
  Object.defineProperty(w.performance, 'now', { value: clock });
  let asked = [];
  w.requestAnimationFrame = (f) => { if (asked.push(f) === 1) setTimeout(() => { const now = asked; asked = []; for (const g of now) g(clock()); setImmediate(drawNow); }, 16); return 1; };
  w.fetch = async () => ({ ok: true, json: async () => structuredClone(small) });
  Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return 520; } });
  Object.defineProperty(w.HTMLElement.prototype, 'scrollHeight', { get() { return small.lines.length * 22; } });
  new w.MutationObserver(() => { dirty = true; }).observe(w.document, { subtree: true, childList: true, attributes: true, characterData: true });
} });
const { document } = dom.window, $ = (id) => document.getElementById(id), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let copied = null;
Object.defineProperty(dom.window.navigator, 'clipboard', { value: { writeText: async (s) => { copied = s; } } });
for (let i = 0; i < 300 && !/to open the review/.test($('what').textContent); i++) await wait(100);
if (!/to open the review/.test($('what').textContent)) { console.error('page did not start:', $('what').textContent, errors); process.exit(1); }
if (mode !== 'part') { [...$('how').children].find((b) => b.dataset.k === mode).click(); await wait(3000); }
$('race').click();
for (let i = 0; i < 6000 && !/Done|stopped/.test($('progress').textContent); i++) { await wait(100); if (process.env.SAY && i % 100 === 0) console.error($('progress').textContent); }
if (!/Done/.test($('progress').textContent)) { console.error($('progress').textContent, errors); process.exit(1); }
$('copy').click();
if (process.env.OUT) (await import('node:fs')).writeFileSync(process.env.OUT, copied);
const { raw } = JSON.parse(copied), race = JSON.parse(copied).race ?? 1;
const charged = (xs) => `${xs.filter((x) => x >= DRAW).length}/${xs.length}`;
const table = {};
let unfair = 0;
for (const [id, t] of Object.entries(raw)) for (const [k, xs] of Object.entries(t.shown ?? t)) if (Array.isArray(xs)) { (table[k] ??= {})[id] = charged(xs); unfair += xs.filter((x) => x >= DRAW).length; }
console.log(`race ${race}: steps charged for a drawing, of all tries (${draws} drawings happened)`);
console.table(table);
if (raw.blood.leftover?.length) console.log('an empty wait right after unfolding was charged for it:', Object.fromEntries(Object.entries(raw).map(([id, t]) => [id, charged(t.leftover)])));
if (raw.blood.own?.length) console.log('an empty wait right after a change of its own was charged for it:', Object.fromEntries(Object.entries(raw).map(([id, t]) => [id, charged(t.own)])));
if (raw.blood.waits && Object.keys(raw.blood.waits).length) console.log('tries that needed a later task:', JSON.stringify(Object.fromEntries(Object.entries(raw).map(([id, t]) => [id, Object.fromEntries(Object.entries(t.waits).map(([k, w]) => [k, w.filter((x) => x > 0).length]))]))));
console.log('errors:', errors, '| charged in total:', unfair);
process.exit(0);
