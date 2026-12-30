// Shared by the hidden tests: a simulated browser page, and actions like a person's.
import { Window } from 'happy-dom';
export async function openApp(dir) {
  const window = new Window({ url: 'http://localhost/' });
  const document = window.document;
  for (const k of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'InputEvent', 'CustomEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLMediaElement', 'Text', 'Comment', 'DocumentFragment', 'MutationObserver'])
    globalThis[k] = k === 'window' ? window : typeof window[k] === 'function' && k.startsWith('request') || k.startsWith('cancel') ? window[k].bind(window) : window[k];
  Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });
  const errors = [];
  const keep = (e) => errors.push(e?.stack ?? String(e));
  window.addEventListener('error', (e) => keep(e.error ?? e.message));
  process.on('uncaughtException', keep); process.on('unhandledRejection', keep);
  const oldError = console.error; console.error = (...a) => { errors.push(a.map(String).join(' ')); };
  const root = document.createElement('div'); document.body.appendChild(root);
  const app = await import(dir + '/dist/app.js');
  await app.mount(root);
  const settle = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0)); };
  await settle();
  const $ = (s, from = root) => from.querySelector(s), $$ = (s, from = root) => [...from.querySelectorAll(s)];
  const need = (el, what = 'element') => { if (!el) throw new Error(`${what} is not on the page`); return el; };
  // As a browser does it: past any `value` that a framework put on the element itself.
  const setNative = (el, v) => { let o = Object.getPrototypeOf(el); while (!Object.getOwnPropertyDescriptor(o, 'value')) o = Object.getPrototypeOf(o); Object.getOwnPropertyDescriptor(o, 'value').set.call(el, v); };
  return {
    $, $$, root, errors, settle, need,
    async click(sel, from) { const el = typeof sel === 'string' ? need($(sel, from), sel) : need(sel); 
      el.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      el.click(); await settle(); },
    async type(sel, text, from) { const el = need(typeof sel === 'string' ? $(sel, from) : sel, sel); el.focus?.(); 
      setNative(el, text); el.dispatchEvent(new window.InputEvent('input', { bubbles: true, data: text })); await settle(); },
    async key(sel, key, from) { const el = need(typeof sel === 'string' ? $(sel, from) : sel, sel);
      const go = el.dispatchEvent(new window.KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }));
      if (go && key === 'Enter' && el.form) { const f = el.form; const b = f.querySelector('button:not([type=button]),input[type=submit]'); if (b) b.click(); else f.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); }
      el.dispatchEvent(new window.KeyboardEvent('keyup', { key, code: key, bubbles: true, cancelable: true })); await settle(); },
    done() { console.error = oldError; },
  };
}
export const text = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
export function check(got, want, what) {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a !== b) throw new Error(`${what}\n  expected ${b.slice(0, 600)}\n  but got  ${a?.slice(0, 600)}`);
}
export function rng(seed) { let m = seed; return (n) => { m ^= m << 13; m ^= m >>> 17; m ^= m << 5; m >>>= 0; return m % n; }; }
/** Runs named steps, each on a fresh or shared app, and prints one line per step. */
export async function run(dir, tests) {
  let bad = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok    ' + name); } catch (e) { bad++; console.log('FAIL  ' + name + '\n      ' + String(e.message ?? e).split('\n').join('\n      ')); }
  }
  console.log(bad ? `${bad} of ${tests.length} checks failed` : `all ${tests.length} checks passed`);
  process.exit(bad ? 1 : 0);
}
