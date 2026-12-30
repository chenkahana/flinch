// The public benchmark's own checks (webdriver-ts/src/isKeyed.ts), run in jsdom because no browser runs here,
// plus random actions checked against a plain model. node test/rules.mjs [NAME...]
import { JSDOM } from 'jsdom';
import { load, start, names } from '../entry.mjs';
const idle = () => new Promise((r) => setTimeout(r, 0));
let bad = 0;
for (const name of process.argv.length > 2 ? process.argv.slice(2) : names) {
  const e = await load(name), problems = [];
  const dom = new JSDOM(`<!doctype html><html><body>${e.html}</body></html>`, { runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom, { document } = window;
  window.console = { log() {}, error: console.error, warn() {}, info() {}, debug() {} }; window.WebAssembly = WebAssembly; window.TextDecoder ??= TextDecoder; window.TextEncoder ??= TextEncoder;
  for (const k of ['Uint8Array', 'Uint32Array', 'Float64Array', 'ArrayBuffer', 'Response']) if (globalThis[k]) window[k] = globalThis[k];
  window.addEventListener('error', (x) => problems.push(`error: ${x.message}`));
  await start(e, (code) => window.eval(code)); await idle();
  const $ = (q) => document.querySelector(q), tr = (n) => $(`tbody>tr:nth-of-type(${n})`);
  const settle = async () => { for (let i = 0; i < 4; i++) await idle(); };
  const click = async (el) => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, button: 0 })); await settle(); };
  const need = (ok, what) => { if (!ok) problems.push(what); };
  const idOf = (n) => tr(n)?.firstChild.textContent;
  try {
    await click($('#add'));
    need(idOf(1000) === '1000', `row 1000 says ${idOf(1000)}`);
    const last = tr(1000);
    need([...last.querySelectorAll('*')].map((x) => x.tagName).join() === 'TD,TD,A,TD,A,SPAN,TD', 'elements in a row');
    need([...last.children].map((x) => x.className).join() === 'col-md-1,col-md-4,col-md-1,col-md-6', 'classes in a row');
    const span = last.querySelector('span'); need(span.className === 'glyphicon glyphicon-remove' && span.getAttribute('aria-hidden') === 'true', 'the remove icon');
    const extra = [last, ...last.querySelectorAll('*')].flatMap((x) => x.getAttributeNames().filter((a) => !['class', 'aria-hidden'].includes(a)));
    let seen = []; const watch = new window.MutationObserver((ms) => { for (const m of ms) if (m.type === 'childList') seen.push(m); });
    watch.observe($('table.table'), { childList: true, subtree: true });
    const look = () => { for (const m of watch.takeRecords()) seen.push(m); const pick = (k) => seen.flatMap((m) => [...m[k]]).flatMap((n) => (n.tagName === 'TR' ? [n] : n.querySelectorAll ? [...n.querySelectorAll('tr')] : [])); const r = { added: pick('addedNodes'), removed: pick('removedNodes') }; seen = []; return r; };
    await click($('#swaprows')); need(idOf(2) === '999' && idOf(999) === '2', 'swap');
    let r = look(); const moved = r.added.length; const gone = new Set(r.added); for (const x of r.removed) gone.delete(x);
    need(r.added.length > 0 && r.removed.length > 0 && gone.size === 0, 'swap keeps the elements');
    await click($('#run')); need(idOf(1000) === '2000', `after run, row 1000 says ${idOf(1000)}`);
    r = look(); need(r.added.length >= 1000 && r.removed.length >= 1000, 'run makes new elements');
    const second = tr(2); need(idOf(2) === '1002', 'row 2 before removing'); await click(tr(2).querySelector('span')); need(idOf(2) === '1003', 'row 2 after removing');
    need(look().removed.includes(second), 'remove takes that element away');
    // Random actions against a model.
    const read = () => [...document.querySelectorAll('tbody>tr')].map((x) => [+x.children[0].textContent, x.children[1].textContent, x.className === 'danger']);
    let now = read(), next = 2001, seed = 7; const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const strict = name.startsWith('flinch') || ['solid', 'svelte', 'react-hooks'].includes(name);
    for (let i = 0; i < 40 && problems.length === 0; i++) {
      const k = random(9); let what;
      if (k === 0) { what = 'run'; await click($('#run')); const x = read(); now = x.map((y, j) => [next + j, y[1], false]); need(x.length === 1000, 'run length'); next += 1000; }
      else if (k === 1 && now.length < 4000) { what = 'add'; await click($('#add')); const x = read(); need(x.length === now.length + 1000, 'add length'); now = [...now, ...x.slice(now.length).map((y, j) => [next + j, y[1], false])]; next += 1000; }
      else if (k === 2) { what = 'update'; await click($('#update')); now = now.map((y, j) => (j % 10 ? y : [y[0], `${y[1]} !!!`, y[2]])); }
      else if (k === 3 && random(3) === 0) { what = 'clear'; await click($('#clear')); now = []; }
      else if (k === 4) { what = 'swap'; await click($('#swaprows')); if (now.length > 998) [now[1], now[998]] = [now[998], now[1]]; }
      else if (k < 7 && now.length) { what = 'select'; const j = random(now.length); await click(tr(j + 1).querySelector('a')); now = now.map((y, m) => [y[0], y[1], m === j]); }
      else if (now.length) { what = 'remove'; const j = random(now.length); await click(tr(j + 1).querySelector('span')); now = now.filter((_, m) => m !== j); }
      const got = read(), wrong = got.length !== now.length ? 'length' : got.findIndex((y, j) => y[0] !== now[j][0] || y[1] !== now[j][1] || (strict && y[2] !== now[j][2]));
      if (wrong !== -1) problems.push(`after ${what} (step ${i}) row ${wrong}: ${JSON.stringify(got[wrong])} wanted ${JSON.stringify(now[wrong])}`);
      now = got;
    }
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${name.padEnd(16)} rows moved by a swap: ${String(moved).padEnd(5)} extra attributes: ${[...new Set(extra)].join() || 'none'}`);
  } catch (x) { problems.push(x.stack); console.log(`FAIL ${name}`); }
  for (const p of problems) console.log('     ', p);
  bad += problems.length; window.close();
}
process.exit(bad ? 1 : 0);
