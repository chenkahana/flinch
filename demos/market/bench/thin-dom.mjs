// The smallest document that all five versions can run on. Page writes cost almost nothing here,
// so the times are the framework's own work. It also counts the writes. It is not a browser:
// there is no layout, style or paint.
export const writes = { text: 0, attr: 0, tree: 0 };
class Node {
  constructor(doc, type, name) { this.ownerDocument = doc; this.nodeType = type; this.nodeName = name; this.parentNode = null; this.firstChild = null; this.lastChild = null; this.nextSibling = null; this.previousSibling = null; }
  get childNodes() { const out = []; for (let c = this.firstChild; c; c = c.nextSibling) out.push(c); return out; }
  get parentElement() { return this.parentNode; }
  addEventListener() {} removeEventListener() {}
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
class Style { t = ''; get transform() { return this.t; } set transform(s) { writes.attr++; this.t = String(s); } setProperty(k, v) { this[k] = v; } }
class Element extends Node {
  constructor(doc, tag) { super(doc, 1, tag.toUpperCase()); this.tagName = this.nodeName; this.localName = tag; this.namespaceURI = 'http://www.w3.org/1999/xhtml'; this.cls = ''; this.style = new Style(); this.dataset = {}; }
  get className() { return this.cls; } set className(s) { writes.attr++; this.cls = String(s); }
  setAttribute(k, v) { if (k === 'class') this.className = v; else { writes.attr++; (this.attrs ??= {})[k] = String(v); } }
  removeAttribute(k) { if (k === 'data-f') this.dataset = {}; else if (this.attrs) delete this.attrs[k]; }
  cloneNode(deep) {
    const e = new Element(this.ownerDocument, this.localName);
    e.cls = this.cls;
    if (deep) for (let c = this.firstChild; c; c = c.nextSibling) e.appendChild(c.cloneNode(true));
    return e;
  }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  all(out = []) { for (const c of this.children) { out.push(c); c.all(out); } return out; }
  querySelectorAll(q) { return this.all().filter((e) => (q === '[data-f]' ? e.dataset.f : e.cls.split(' ').includes(q.slice(1)))); }
  querySelector(q) { return this.querySelectorAll(q)[0] ?? null; }
  // Only what the Blood page's fixed templates need.
  set innerHTML(html) {
    let at = this;
    for (const [, close, tag, attrs] of html.matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
      if (close) { at = at.parentNode; continue; }
      const e = new Element(this.ownerDocument, tag);
      for (const [, k, v] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) if (k === 'class') e.cls = v; else e.dataset[k.slice(5)] = v;
      at.appendChild(e); at = e;
    }
  }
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
