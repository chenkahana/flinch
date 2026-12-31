// Writes the HTML of an app's first page: node first-page.mjs dist/app.js. It runs the finished app on
// a document that can only be written down, so that the page is there before the app has loaded.
import { pathToFileURL } from 'node:url';

const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
const text = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), quoted = (s) => text(s).replace(/"/g, '&quot;');

class Node {
  constructor(tag) { this.localName = tag; this.names = new Map(); this.list = []; this.parentNode = null; this.nodeValue = ''; }
  get ownerDocument() { return DOCUMENT; }
  get data() { return this.nodeValue; }
  get firstChild() { return this.list[0] ?? null; }
  get nextSibling() { const l = this.parentNode?.list; return l?.[l.indexOf(this) + 1] ?? null; }
  get previousSibling() { const l = this.parentNode?.list; return l?.[l.indexOf(this) - 1] ?? null; }
  set textContent(s) { for (const c of this.list) c.parentNode = null; this.list = []; if (s) this.appendChild(DOCUMENT.createTextNode(s)); }
  setAttribute(k, v) { this.names.set(k, String(v)); }
  removeAttribute(k) { this.names.delete(k); }
  remove() { if (this.parentNode) this.parentNode.list = this.parentNode.list.filter((c) => c !== this); this.parentNode = null; }
  appendChild(c) { return this.insertBefore(c, null); }
  insertBefore(c, next) { c.remove(); this.list.splice(next ? this.list.indexOf(next) : this.list.length, 0, c); c.parentNode = this; return c; }
  cloneNode() { const n = new Node(this.localName); n.nodeValue = this.nodeValue; n.names = new Map(this.names); for (const c of this.list) n.appendChild(c.cloneNode()); return n; }
  addEventListener() {}
  focus() {}
  html() {
    if (this.localName === '#text') return text(this.nodeValue);
    if (this.localName === '#comment') return '';
    const inside = this.list.map((c) => (this.localName === 'style' ? c.nodeValue : c.html())).join('');
    return `<${this.localName}${[...this.names].map(([k, v]) => ` ${k}${v === '' ? '' : `="${quoted(v)}"`}`).join('')}>${VOID.has(this.localName) ? '' : inside + `</${this.localName}>`}`;
  }
}
const named = (tag, value) => { const n = new Node(tag); n.nodeValue = value; return n; };
const DOCUMENT = { createElement: (t) => new Node(t), createElementNS: (_, t) => new Node(t), createTextNode: (s) => named('#text', s), createComment: (s) => named('#comment', s), head: null };

const root = new Node('div');
await (await import(pathToFileURL(process.argv[2]))).mount(root);
process.stdout.write(root.list.map((c) => c.html()).join(''));
