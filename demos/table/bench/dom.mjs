// A stand-in document that every entry can run on. Page writes cost little here, so the times are
// close to each framework's own work. It counts the calls that change the page. It is NOT a browser:
// no style, layout or paint.
export const calls = { clone: 0, create: 0, text: 0, attr: 0, insert: 0, remove: 0, clear: 0 };
export const zero = () => { for (const k in calls) calls[k] = 0; };
let doc;
class List extends Array { item(i) { return this[i] ?? null; } }
class EventTarget {
  addEventListener(type, f, o) { (this.ears ??= []).push({ type, f, c: o === true || o?.capture === true }); }
  removeEventListener(type, f) { if (this.ears) this.ears = this.ears.filter((e) => e.type !== type || e.f !== f); }
}
export class Node extends EventTarget {
  constructor(type, name) { super(); this.t = type; this.n = name; this.p = null; this.a = null; this.z = null; this.s = null; this.b = null; }
  get nodeType() { return this.t; } get nodeName() { return this.n; } get ownerDocument() { return doc; }
  get parentNode() { return this.p; } get parentElement() { return this.p?.t === 1 ? this.p : null; }
  get firstChild() { return this.a; } get lastChild() { return this.z; } get nextSibling() { return this.s; } get previousSibling() { return this.b; }
  get childNodes() { const out = new List(); for (let c = this.a; c; c = c.s) out.push(c); return out; }
  get children() { const out = []; for (let c = this.a; c; c = c.s) if (c.t === 1) out.push(c); return out; }
  get firstElementChild() { let c = this.a; while (c && c.t !== 1) c = c.s; return c; }
  get lastElementChild() { let c = this.z; while (c && c.t !== 1) c = c.b; return c; }
  get isConnected() { let n = this; while (n.p) n = n.p; return n === doc; }
  getRootNode() { let n = this; while (n.p) n = n.p; return n; }
  hasChildNodes() { return this.a !== null; }
  contains(n) { for (; n; n = n.p) if (n === this) return true; return false; }
  dispatchEvent(ev) {
    const path = []; for (let n = this; n; n = n.p) path.push(n); path.push(globalThis.window);
    Object.assign(ev, { target: this, stopped: false, cancelBubble: false, defaultPrevented: false, timeStamp: performance.now(), composedPath: () => path, stopPropagation() { ev.stopped = ev.cancelBubble = true; }, stopImmediatePropagation() { ev.stopped = ev.cancelBubble = true; }, preventDefault() {} });
    const tell = (n, c) => { ev.current = n; if (n.ears) for (const e of [...n.ears]) if (e.type === ev.type && e.c === c) typeof e.f === 'function' ? e.f.call(n, ev) : e.f.handleEvent(ev); if (!c && n[`on${ev.type}`]) n[`on${ev.type}`](ev); };
    Object.defineProperty(ev, 'currentTarget', { configurable: true, get() { return ev.current; } });
    for (let i = path.length - 1; i >= 0 && !ev.stopped; i--) tell(path[i], true);
    for (let i = 0; i < path.length && !ev.stopped; i++) tell(path[i], false);
    ev.current = null; return true;
  }
  cut() { const { b, s, p } = this; if (b) b.s = s; else p.a = s; if (s) s.b = b; else p.z = b; this.p = this.s = this.b = null; }
  remove() { if (this.p) { calls.remove++; this.cut(); } }
  removeChild(c) { if (c.p !== this) throw new Error('not a child'); calls.remove++; c.cut(); return c; }
  put(c, ref) { const b = ref ? ref.b : this.z; c.p = this; c.b = b; c.s = ref; if (b) b.s = c; else this.a = c; if (ref) ref.b = c; else this.z = c; }
  insertBefore(c, ref) {
    if (ref === undefined) ref = null; if (ref && ref.p !== this) throw new Error('the reference is not a child');
    calls.insert++;
    if (c.t === 11) { while (c.a) { const x = c.a; x.cut(); this.put(x, ref); } return c; }
    if (c === ref) return c; if (c.p) c.cut(); this.put(c, ref); return c;
  }
  appendChild(c) { return this.insertBefore(c, null); }
  append(...xs) { for (const x of xs) this.insertBefore(typeof x === 'string' ? doc.createTextNode(x) : x, null); }
  prepend(...xs) { const f = this.a; for (const x of xs) this.insertBefore(typeof x === 'string' ? doc.createTextNode(x) : x, f); }
  before(...xs) { for (const x of xs) this.p.insertBefore(typeof x === 'string' ? doc.createTextNode(x) : x, this); }
  after(...xs) { const p = this.p, s = this.s; for (const x of xs) p.insertBefore(typeof x === 'string' ? doc.createTextNode(x) : x, s); }
  replaceChild(n, o) { this.insertBefore(n, o); return this.removeChild(o); }
  replaceWith(...xs) { this.before(...xs); this.remove(); }
  replaceChildren(...xs) { this.textContent = ''; this.append(...xs); }
  empty() { for (let c = this.a; c;) { const s = c.s; c.p = c.s = c.b = null; c = s; } this.a = this.z = null; }
  get textContent() { let s = ''; for (let c = this.a; c; c = c.s) if (c.t !== 8) s += c.textContent; return s; }
  set textContent(s) { if (this.a) { calls.clear++; this.empty(); } if (s !== '' && s != null) { calls.text++; this.put(new Text(String(s)), null); } }
  cloneNode(deep) { calls.clone++; return this.copy(deep); }
  isEqualNode() { return false; } normalize() {}
  all(f) { for (let c = this.a; c; c = c.s) if (c.t === 1) { f(c); c.all(f); } }
  querySelectorAll(q) { const tests = q.split(',').map((s) => s.trim()), out = []; this.all((e) => { if (tests.some((s) => e.matches(s))) out.push(e); }); return out; }
  querySelector(q) { return this.querySelectorAll(q)[0] ?? null; }
}
Object.assign(Node, { ELEMENT_NODE: 1, TEXT_NODE: 3, COMMENT_NODE: 8, DOCUMENT_NODE: 9, DOCUMENT_FRAGMENT_NODE: 11 });
class CharacterData extends Node {
  constructor(t, n, v) { super(t, n); this.v = v; }
  get nodeValue() { return this.v; } set nodeValue(s) { calls.text++; this.v = s == null ? '' : `${s}`; }
  get data() { return this.v; } set data(s) { this.nodeValue = s; } get length() { return this.v.length; }
  get textContent() { return this.v; } set textContent(s) { this.nodeValue = s; }
  splitText() { throw new Error('splitText'); }
}
export class Text extends CharacterData { constructor(v = '') { super(3, '#text', v); } copy() { return new Text(this.v); } }
export class Comment extends CharacterData { constructor(v = '') { super(8, '#comment', v); } copy() { return new Comment(this.v); } }
class DocumentFragment extends Node { constructor() { super(11, '#document-fragment'); } copy(deep) { const f = new DocumentFragment(); if (deep) for (let c = this.a; c; c = c.s) f.put(c.copy(true), null); return f; } }
const VOID = new Set(['input', 'br', 'img', 'hr', 'meta', 'link']);
class TokenList {
  constructor(e) { this.e = e; } contains(c) { return this.e.cls.split(' ').includes(c); }
  add(...c) { this.e.className = [...new Set([...this.e.cls.split(' ').filter(Boolean), ...c])].join(' '); }
  remove(...c) { this.e.className = this.e.cls.split(' ').filter((x) => !c.includes(x)).join(' '); }
  toggle(c, on = !this.contains(c)) { on ? this.add(c) : this.remove(c); return on; }
}
class Element extends Node {
  constructor(tag) { super(1, tag.toUpperCase()); this.l = tag; this.cls = ''; this.at = null; this.st = null; }
  get tagName() { return this.n; } get localName() { return this.l; } get namespaceURI() { return 'http://www.w3.org/1999/xhtml'; }
  get className() { return this.cls; } set className(s) { calls.attr++; this.cls = `${s}`; }
  get id() { return this.at?.id ?? ''; } set id(s) { this.setAttribute('id', s); }
  get type() { return this.at?.type ?? ''; } set type(s) { this.setAttribute('type', s); }
  get style() { return (this.st ??= { cssText: '', setProperty() {} }); } set style(_) {}
  get classList() { return new TokenList(this); }
  get attributes() { const out = Object.entries(this.at ?? {}).map(([name, value]) => ({ name, value })); if (this.cls) out.push({ name: 'class', value: this.cls }); out.getNamedItem = (k) => out.find((x) => x.name === k) ?? null; return out; }
  setAttribute(k, v) { calls.attr++; if (k === 'class') this.cls = `${v}`; else this.at = { ...this.at, [k]: `${v}` }; }
  getAttribute(k) { return k === 'class' ? this.cls || null : this.at?.[k] ?? null; }
  hasAttribute(k) { return this.getAttribute(k) !== null; } getAttributeNames() { return this.attributes.map((x) => x.name); }
  removeAttribute(k) { calls.attr++; if (k === 'class') this.cls = ''; else if (this.at) { const { [k]: _, ...rest } = this.at; this.at = rest; } }
  matches(q) { if (q === '*') return true; const m = /^([a-zA-Z][\w-]*)?((?:[#.][\w-]+|\[[^\]]+\])*)$/.exec(q); if (!m) throw new Error(`selector ${q}`); if (m[1] && m[1].toLowerCase() !== this.l) return false; return [...m[2].matchAll(/([#.])([\w-]+)|\[([^\]=]+)/g)].every(([, k, v, a]) => (k === '#' ? this.id === v : k === '.' ? this.cls.split(' ').includes(v) : this.hasAttribute(a))); }
  closest(q) { for (let n = this; n && n.t === 1; n = n.p) if (n.matches(q)) return n; return null; }
  focus() {} blur() {} getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 }; }
  insertAdjacentElement(w, e) { if (w === 'beforeend') this.appendChild(e); else throw new Error(w); }
  copy(deep) { const e = this.l === 'template' ? new Template('template') : new Element(this.l); e.cls = this.cls; e.at = this.at; if (this.l === 'template') e.content = this.content.copy(true); if (deep) for (let c = this.a; c; c = c.s) e.put(c.copy(true), null); return e; }
  get innerHTML() { return ''; }
  set innerHTML(html) { const into = this.content ?? this; if (into.a) into.empty(); calls.create++; parse(into, `${html}`); }
}
class Template extends Element { constructor(t) { super(t); this.content = new DocumentFragment(); } }
const make = (tag) => (tag === 'template' ? new Template(tag) : new Element(tag));
const words = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
/** Enough HTML for these entries: tags, attributes, comments, and the closing tags that may be left out. */
function parse(root, html, xml = false) {
  let at = root; const re = /<!--([\s\S]*?)-->|<!>|<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|([^<]+)/g;
  const inside = (e) => (e.l === 'template' ? e.content : e), owner = new Map();
  const up = (n) => (n.t === 11 && owner.has(n) ? owner.get(n).p : n.p);
  for (const m of html.matchAll(re)) {
    if (m[5] !== undefined) { at.put(new Text(words(m[5])), null); continue; }
    if (!m[3]) { at.put(new Comment(m[1] ?? ''), null); continue; }
    const tag = xml ? m[3] : m[3].toLowerCase();
    if (m[2]) { let n = at; while (n !== root && (n.t === 11 ? owner.get(n)?.l : n.l) !== tag) n = up(n); if (n !== root) at = up(n); continue; }
    if (['td', 'tr', 'th'].includes(tag)) { let n = at; while (n !== root && n.l !== tag && n.l !== 'table' && !(tag === 'td' && n.l === 'tr')) n = up(n); if (n !== root && n.l === tag) at = up(n); }
    const e = make(tag); for (const [, k, a, b, c] of m[4].matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+)))?/g)) { const v = words(a ?? b ?? c ?? ''); if (k === 'class') e.cls = v; else (e.at ??= {})[k] = v; }
    if (xml) e.n = tag; at.put(e, null); if (xml ? !m[0].endsWith('/>') : !VOID.has(tag)) { at = inside(e); if (at !== e) owner.set(at, e); }
  }
}
class Document extends Node {
  constructor() { super(9, '#document'); }
  get ownerDocument() { return null; } get defaultView() { return globalThis.window; } get activeElement() { return this.body; } get readyState() { return 'complete'; }
  createElement(t) { calls.create++; return make(t.toLowerCase()); } createElementNS(_n, t) { return this.createElement(t); }
  createTextNode(s) { calls.create++; return new Text(`${s}`); } createComment(s) { calls.create++; return new Comment(s); } createDocumentFragment() { return new DocumentFragment(); }
  importNode(n, deep) { calls.clone++; return n.copy(deep); }
  createTreeWalker() { throw new Error('createTreeWalker'); }
  getElementById(id) { let out = null; this.all((e) => { if (!out && e.at?.id === id) out = e; }); return out; }
  getElementsByTagName(t) { return this.querySelectorAll(t); }
}
class DOMParser { parseFromString(s) { const d = new Document(); parse(d, s, true); return d; } }
/** Puts a fresh window and document on the global object, with `html` in the body. */
export function openWindow(html) {
  doc = new Document(); const root = make('html'); doc.head = make('head'); doc.body = make('body'); doc.documentElement = root;
  doc.put(root, null); root.put(doc.head, null); root.put(doc.body, null); parse(doc.body, html);
  const w = globalThis; w.window = w; w.self = w; w.document = doc;
  Object.assign(w, { DOMTokenList: TokenList, DOMParser, Window: Object, Node, Element, Text, Comment, HTMLElement: Element, SVGElement: class {}, MathMLElement: class {}, HTMLTemplateElement: Template, HTMLIFrameElement: class {}, HTMLMediaElement: class {}, DocumentFragment, Document, ShadowRoot: class {}, CharacterData, HTMLInputElement: class {}, HTMLSelectElement: class {}, HTMLTextAreaElement: class {} });
  w.addEventListener = EventTarget.prototype.addEventListener; w.removeEventListener = EventTarget.prototype.removeEventListener;
  w.requestAnimationFrame ??= (f) => setTimeout(f, 0); w.getSelection = () => null; w.location ??= { protocol: 'https:', href: 'https://x.invalid/' };
  w.console = { ...console, log() {}, warn() {} };
  calls.clear = 0; zero(); return doc;
}
export const click = (el) => el.dispatchEvent({ type: 'click', bubbles: true, cancelable: true, composed: true, button: 0, detail: 1 });
