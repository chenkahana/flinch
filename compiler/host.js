// The browser side of every Flinch app. It makes the elements, applies the instructions that the app
// sends, and passes events back. An app never changes this file.
const WRITE = 1, ATTR = 2, UNSET = 3, MAKE = 4, PUT = 5, DROP = 6, CLOSE = 7, CLEAR = 8, NONE = 0xffffffff;
// Written in a region's mark when nothing else is in its element.
const ALL = 'all';
const SVG = 'http://www.w3.org/2000/svg';
// These say what an element shows now, so they are set on the element and not in its HTML.
const LIVE = new Set(['value', 'checked', 'disabled', 'selected', 'open', 'muted']);
// These don't travel up the page, so only the element itself hears them.
const STILL = new Set(['focus', 'blur', 'scroll', 'load', 'error']);

function setAttr(el, name, value) {
  if (LIVE.has(name) && name in el) {
    if (name === 'value') { const v = value ?? ''; if (el.value !== v) el.value = v; } else el[name] = value !== null;
  } else if (value === null) el.removeAttribute(name);
  else el.setAttribute(name, value);
}

/** Makes the element that copies are taken from, and notes the way to each slot and each event. */
function readTemplate(document, json) {
  const t = { slots: [], sites: new Map(), focus: null };
  const make = (n, path, only) => {
    if (typeof n === 'string') return document.createTextNode(n);
    if (typeof n === 'number') { t.slots[Math.abs(n)] = { path }; return n > 0 ? document.createTextNode('') : document.createComment(only ? ALL : ''); }
    const [tag, fixed, children, slots = [], sites = []] = n;
    const el = tag.startsWith('svg:') ? document.createElementNS(SVG, tag.slice(4)) : document.createElement(tag);
    for (const k in fixed) { if (k === 'autofocus') t.focus = path; else el.setAttribute(k, fixed[k]); }
    children.forEach((c, i) => el.appendChild(make(c, [...path, i], children.length === 1)));
    for (const [slot, name] of slots) t.slots[slot] = { path, name };
    if (sites.length) t.sites.set(path.join(), Object.fromEntries(sites.map(([site, type]) => [type, site])));
    return el;
  };
  t.root = make(json, []);
  return t;
}
const walk = (n, path) => { for (const i of path) { n = n.firstChild; for (let k = i; k; k--) n = n.nextSibling; } return n; };

const alike = (a, b) => a.localName === b.localName && a.children.length === b.children.length && [...a.children].every((c, i) => alike(c, b.children[i]));
/**
 * Puts what the app made into the HTML that is there. Elements stay, and the texts between them are the
 * app's. The same build wrote both, so an attribute that differs was changed by another script, and stays.
 */
function takeOver(old, made, now) {
  now.set(made, old);
  if (made.flinch) old.flinch = made.flinch;
  for (const { name, value } of [...made.attributes]) if (!old.hasAttribute(name)) old.setAttribute(name, value);
  const pairs = [...old.children], live = [...LIVE].filter((name) => name in made).map((name) => [name, made[name]]);
  old.replaceChildren(...[...made.childNodes].map((c) => { if (c.nodeType !== 1) return c; const o = pairs.shift(); takeOver(o, c, now); return o; }));
  // After its options, or a select can't show its value. Read before them, because an output's value is its text.
  for (const [name, value] of live) if (old[name] !== value) old[name] = value;
}

/**
 * Starts an app in an element. `module` is the compiled WebAssembly, `page` what the compiler wrote beside it.
 * Returns `send(name, text)`, which runs `on name(text: str) { ... }`, `watch(f)`, which calls `f` after
 * each change with the elements of the components that ran, and `close()`.
 */
export async function start(module, page, container) {
  const document = container.ownerDocument;
  // Where the app's instructions are: their place and how many, then the same for their texts.
  let ready = null, watcher = null;
  const e = (await WebAssembly.instantiate(module, { env: { flinch_follow(ops, n, text, bytes, ran, runs, rows, edits, components) { ready = [ops, n, text, bytes, ran, runs]; count.ran += runs; count.rows += rows; count.edits += edits; count.components = components; } } })).exports;
  e.__wasm_call_ctors?.();
  const templates = page.templates.map((t) => readTemplate(document, t));
  // `nodes` has the node of each slot, and `kinds` the template of each copy, at its first slot.
  const nodes = [], kinds = [], names = page.names, decoder = new TextDecoder(), encoder = new TextEncoder();
  let home = container, focus = null;
  const paint = (ops, text) => {
    let at = 0, last = [];
    focus = null;
    for (let i = 0; i < ops.length;) {
      const op = ops[i], a = ops[i + 1];
      if (op === WRITE) { nodes[a].nodeValue = text.slice(at, (at += ops[i + 2])); i += 3; }
      else if (op === ATTR || op === UNSET) {
        const el = nodes[a], name = names[ops[i + 2]], value = op === ATTR ? text.slice(at, (at += ops[i + 3])) : null;
        // A select can only show a value once its options are there.
        if (name === 'value' && el.localName === 'select') last.push(() => setAttr(el, name, value)); else setAttr(el, name, value);
        i += op === ATTR ? 4 : 3;
      } else if (op === MAKE) {
        const t = kinds[a] = templates[ops[i + 2]], root = nodes[a] = t.root.cloneNode(true);
        root.flinch = a + 1;
        for (let s = 1; s < t.slots.length; s++) nodes[a + s] = walk(root, t.slots[s].path);
        if (t.focus) focus = walk(root, t.focus);
        i += 3;
      } else if (op === PUT) {
        const next = ops[i + 3], end = i + 4 + a, before = ops[i + 2] === NONE ? null : nodes[next === NONE ? ops[i + 2] : next], parent = before ? before.parentNode : home;
        for (i += 4; i < end; i++) parent.insertBefore(nodes[ops[i]], before);
      } else if (op === DROP || op === CLOSE) {
        if (op === DROP) nodes[a].remove();
        nodes.fill(undefined, a, a + ops[i + 2]);
        i += 3;
      } else if (op === CLEAR) { clear(nodes[a]); i += 2; }
      else throw new Error(`Flinch: unknown instruction ${op}. app.js and app.wasm come from different builds; build again.`);
    }
    for (const f of last) f();
    focus?.focus({ preventScroll: true });
  };
  // A region's nodes stand right before its mark, and nothing else there is a copy of a template.
  const clear = (mark) => {
    // When the region is all there is in its element, the browser can empty it in one step.
    if (mark.data === ALL) { const parent = mark.parentNode; parent.textContent = ''; parent.appendChild(mark); return; }
    for (let n = mark.previousSibling; n?.flinch; n = mark.previousSibling) n.remove();
  };

  const count = { ran: 0, rows: 0, edits: 0, components: 0 };
  // The browser can send events while the page is painted, such as `blur` when a field goes. They wait.
  let painting = false;
  const waiting = [];
  const settle = () => {
    const [ops, n, text, bytes, ran, runs] = ready.map((x) => x >>> 0);
    if (n) { painting = true; try { paint(new Uint32Array(e.memory.buffer, ops, n), bytes ? decoder.decode(new Uint8Array(e.memory.buffer, text, bytes)) : ''); } finally { painting = false; } }
    if (watcher && runs) watcher([...new Uint32Array(e.memory.buffer, ran, runs)].map((a) => nodes[a]).filter(Boolean));
    while (waiting.length) waiting.shift()();
  };
  const run = (call) => { if (painting) waiting.push(() => run(call)); else { call(); settle(); } };
  /** Hands texts over to the app for one call. */
  const lend = (texts, call) => {
    const lent = texts.map((t) => { const b = encoder.encode(t); if (!b.length) return [0, 0]; const at = e.blood_alloc(b.length, 16) >>> 0; new Uint8Array(e.memory.buffer, at, b.length).set(b); return [at, b.length]; });
    try { call(...lent.flat()); } finally { for (const [at, n] of lent) if (n) e.blood_free(at, n); }
  };

  const there = container.firstElementChild;
  let style = null;
  if (page.css) { style = document.createElement('style'); style.textContent = page.css; (document.head ?? container).appendChild(style); }
  // The first page may stand here already, as HTML from the build. Then its elements stay, with the
  // cursor and whatever else the browser and other scripts keep with them.
  if (there) home = container.cloneNode(false);
  const app = e.flinch_new();
  settle();
  if (home !== container) {
    if (page.css && there.localName === 'style') there.remove();
    if (alike(container, home)) {
      const now = new Map(), cursor = document.activeElement;
      takeOver(container, home, now);
      nodes.forEach((n, i) => { if (now.has(n)) nodes[i] = now.get(n); });
      focus = now.get(focus) ?? (container.contains(cursor) ? cursor : null);
    } else container.replaceChildren(...home.childNodes);
    home = container;
    focus?.focus({ preventScroll: true });
  }

  // An event runs the code of the closest element that has some for it, and no other.
  const heard = (event) => {
    const type = event.type, target = event.target;
    let site = 0, first = 0, on = null;
    for (let n = target; n && n !== container && !site; n = n.parentNode) {
      const path = []; let r = n;
      while (r && !r.flinch) { let i = 0; for (let s = r.previousSibling; s; s = s.previousSibling) if (!s.flinch) i++; path.unshift(i); r = r.parentNode; }
      if (!r) return;
      first = r.flinch - 1; site = kinds[first].sites.get(path.join())?.[type] ?? 0; on = n;
      if (STILL.has(type)) break;
    }
    // What the browser changed by itself has to be put back if the state says otherwise.
    let touched = 0;
    const ticks = target.type === 'checkbox' || target.type === 'radio';
    if (type === (ticks || target.tagName === 'SELECT' ? 'change' : 'input')) {
      let r = target; while (r && !r.flinch) r = r.parentNode;
      if (r) kinds[r.flinch - 1].slots.forEach(({ name }, s) => { if (name === (ticks ? 'checked' : 'value') && nodes[r.flinch - 1 + s] === target) touched = r.flinch + s; });
    }
    if (type === 'submit') event.preventDefault();
    // What is dragged hears the pointer until it's let go, wherever that is.
    if (site && type === 'pointerdown' && types.has('pointermove')) on.setPointerCapture?.(event.pointerId);
    if (!site && !touched) return;
    if (site && (type === 'drop' || type === 'dragover' || type === 'contextmenu')) event.preventDefault();
    const from = 'value' in on && on.tagName !== 'BUTTON' && on.tagName !== 'LI' ? on : target;
    const flags = (from.checked ? 1 : 0) | (event.shiftKey ? 2 : 0) | (event.ctrlKey ? 4 : 0) | (event.altKey ? 8 : 0) | (event.metaKey ? 16 : 0);
    const value = String(from.value ?? ''), key = event.key ?? '';
    run(() => lend([value, key], (v, nv, k, nk) => e.flinch_event(app, first, site, touched, v, nv, k, nk, flags, event.clientX ?? 0, event.clientY ?? 0)));
  };
  const types = new Set([...page.events, 'input', 'change', 'submit']);
  for (const t of types) container.addEventListener(t, heard, STILL.has(t));

  return {
    count,
    memory: () => e.memory.buffer.byteLength,
    watch(f) { watcher = f; },
    send(name, words = '') {
      const which = page.messages.indexOf(name);
      if (which < 0) throw new Error(`Flinch: this app has no \`on ${name}\`. It has: ${page.messages.join(', ') || 'none'}.`);
      run(() => lend([String(words)], (at, n) => e.flinch_tell(app, which, at, n)));
    },
    close() {
      for (const t of types) container.removeEventListener(t, heard, STILL.has(t));
      container.textContent = ''; style?.remove();
      e.flinch_free(app);
    },
  };
}
