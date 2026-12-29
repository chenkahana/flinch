// The smallest document that every version can run on. Page writes cost almost nothing here,
// so the times are the framework's own work. It also counts the writes. It is not a browser:
// there is no layout, style or paint.
export const writes = { text: 0, attr: 0, tree: 0 };
class Node {
  constructor(doc, type, name) { this.ownerDocument = doc; this.nodeType = type; this.nodeName = name; this.parentNode = null; this.firstChild = null; this.lastChild = null; this.nextSibling = null; this.previousSibling = null; }
  get childNodes() { const out = []; for (let c = this.firstChild; c; c = c.nextSibling) out.push(c); return out; }
  get parentElement() { return this.parentNode; }
  addEventListener(type, f, o) { const c = o === true || o?.capture === true; (this.ears ??= []).push({ type, f, c }); }
  removeEventListener(type, f) { if (this.ears) this.ears = this.ears.filter((e) => e.type !== type || e.f !== f); }
  /** Capture down, then bubble up, as a browser does. */
  dispatchEvent(ev) {
    ev.target = this; ev.timeStamp = performance.now(); ev.stopped = false;
    ev.stopPropagation = () => { ev.stopped = true; }; ev.preventDefault = () => {};
    const path = [];
    for (let n = this; n; n = n.parentNode) path.push(n);
    const tell = (n, c) => { if (n.ears) for (const e of n.ears) if (e.type === ev.type && e.c === c) { ev.currentTarget = n; e.f.call(n, ev); } };
    for (let i = path.length - 1; i >= 0 && !ev.stopped; i--) tell(path[i], true);
    for (let i = 0; i < path.length && !ev.stopped; i++) tell(path[i], false);
  }
  get isConnected() { return this.getRootNode().nodeType === 9; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  getRootNode() { let n = this; while (n.parentNode) n = n.parentNode; return n; }
  removeChild(c) {
    writes.tree++;
    const { previousSibling: p, nextSibling: n } = c;
    if (p) p.nextSibling = n; else this.firstChild = n;
    if (n) n.previousSibling = p; else this.lastChild = p;
    c.parentNode = c.nextSibling = c.previousSibling = null;
    return c;
  }
  insertBefore(c, ref) {
    if (c.nodeType === 11) { while (c.firstChild) this.insertBefore(c.firstChild, ref); return c; }
    if (c.parentNode) c.parentNode.removeChild(c);
    writes.tree++;
    const p = ref ? ref.previousSibling : this.lastChild;
    c.parentNode = this; c.previousSibling = p; c.nextSibling = ref ?? null;
    if (p) p.nextSibling = c; else this.firstChild = c;
    if (ref) ref.previousSibling = c; else this.lastChild = c;
    return c;
  }
  appendChild(c) { return this.insertBefore(c, null); }
  get textContent() { let s = ''; for (let c = this.firstChild; c; c = c.nextSibling) s += c.nodeType === 3 ? c.nodeValue : c.textContent; return s; }
  set textContent(s) {
    while (this.firstChild) this.removeChild(this.firstChild);
    if (s !== '') { const t = new Text(this.ownerDocument, String(s)); t.parentNode = this; this.firstChild = this.lastChild = t; writes.text++; }
  }
}
class Text extends Node {
  constructor(doc, s) { super(doc, 3, '#text'); this.v = String(s); }
  get nodeValue() { return this.v; }
  set nodeValue(s) { writes.text++; this.v = String(s); }
  get data() { return this.v; } set data(s) { this.nodeValue = s; }
  get textContent() { return this.v; } set textContent(s) { this.nodeValue = s; }
  cloneNode() { return new Text(this.ownerDocument, this.v); }
}
class Style { t = ''; h = ''; get height() { return this.h; } set height(s) { writes.attr++; this.h = String(s); } get transform() { return this.t; } set transform(s) { writes.attr++; this.t = String(s); } setProperty(k, v) { this[k] = v; } getPropertyValue(k) { return this[k] ?? ''; } removeProperty(k) { this[k] = ''; } }
class Element extends Node {
  constructor(doc, tag) { super(doc, 1, tag.toUpperCase()); this.tagName = this.nodeName; this.localName = tag; this.namespaceURI = 'http://www.w3.org/1999/xhtml'; this.cls = ''; this.style = new Style(); this.attrs = null; }
  get className() { return this.cls; } set className(s) { writes.attr++; this.cls = String(s); }
  setAttribute(k, v) { if (k === 'class') this.className = v; else { writes.attr++; (this.attrs ??= {})[k] = String(v); } }
  getAttribute(k) { return this.attrs?.[k] ?? null; }
  removeAttribute(k) { if (this.attrs) delete this.attrs[k]; }
  focus() { this.ownerDocument.activeElement = this; }
  closest(q) { const k = q.slice(1, -1); for (let n = this; n; n = n.parentNode) if (n.nodeType === 1 && n.attrs && k in n.attrs) return n; return null; }
  cloneNode(deep) {
    const e = new Element(this.ownerDocument, this.localName);
    e.cls = this.cls; e.attrs = this.attrs; e.raw = this.raw;
    if (deep) for (let c = this.firstChild; c; c = c.nextSibling) e.appendChild(c.cloneNode(true));
    return e;
  }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  all(out = []) { for (const c of this.children) { out.push(c); c.all(out); } return out; }
  querySelectorAll(q) { return this.all().filter((e) => (q[0] === '.' ? e.cls.split(' ').includes(q.slice(1)) : e.localName === q)); }
  querySelector(q) { return this.querySelectorAll(q)[0] ?? null; }
  // Coloured code is kept as it came. Only the fixed templates of the Blood pages are read into elements.
  set innerHTML(html) {
    while (this.firstChild) this.removeChild(this.firstChild);
    if (this.localName !== 'template' && !/data-|class="file"/.test(html)) { writes.text++; this.raw = html; return; }
    let at = this;
    for (const [, close, tag, attrs, words] of html.matchAll(/<(\/?)(\w+)([^>]*)>([^<]*)/g)) {
      if (close) at = at.parentNode;
      else {
        const e = new Element(this.ownerDocument, tag);
        for (const [, k, v] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) if (k === 'class') e.cls = v; else (e.attrs ??= {})[k] = v;
        at.appendChild(e); at = e;
      }
      if (words) at.appendChild(new Text(this.ownerDocument, words));
    }
  }
  get innerHTML() { return this.raw ?? ''; }
}
/** Counts the elements under a node, with and without the spans that colour code. */
export function countElements(root) {
  let plain = 0, spans = 0;
  (function walk(n) { for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) { plain++; if (c.raw) spans += c.raw.split('<span').length - 1; walk(c); } })(root);
  return { plain, spans };
}
export function thinWindow() {
  const doc = new Node(null, 9, '#document');
  doc.ownerDocument = null;
  doc.createElement = (t) => new Element(doc, t);
  doc.createElementNS = (_n, t) => new Element(doc, t);
  doc.createTextNode = (s) => new Text(doc, s);
  doc.createDocumentFragment = () => new Node(doc, 11, '#document-fragment');
  doc.documentElement = new Element(doc, 'html'); doc.body = new Element(doc, 'body');
  doc.appendChild(doc.documentElement); doc.documentElement.appendChild(doc.body);
  doc.activeElement = doc.body;
  const window = { document: doc, addEventListener() {}, removeEventListener() {}, getSelection: () => null, HTMLIFrameElement: class {}, event: undefined };
  window.window = window; doc.defaultView = window;
  return window;
}
