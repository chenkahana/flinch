// The browser side of a Blood page: loads the module, passes events to the piece they happened
// in, and applies the instructions that come back. It knows nothing about the page's data.
const TEXT = 1, HTML = 2, CLASS = 3, MOVE = 4, HEIGHT = 5, MOUNT = 6, REMOVE = 7, FORGET = 8, PLACE = 9;
const NONE = 0xffffffff;

/** Paths from a template's outer element to each `data-f` element, so clones need no searching. */
function fieldPaths(root) {
  const paths = [];
  (function walk(node, path) {
    if (node.nodeType !== 1) return;
    const f = node.getAttribute('data-f');
    if (f !== null) { paths[+f] = path; node.removeAttribute('data-f'); }
    let i = 0;
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c, [...path, i++]);
  })(root, []);
  return paths;
}

export function makePainter(document, container, { templates, classes }) {
  const kinds = templates.map((html) => {
    const box = document.createElement('div');
    box.innerHTML = html;
    const root = box.firstChild;
    return { root, paths: fieldPaths(root), focus: html.includes('<textarea') };
  });
  const elements = [];
  const mount = (first, kind) => {
    const root = kind.root.cloneNode(true);
    root.piece = first;
    elements[first] = root;
    for (let f = 1; f < kind.paths.length; f++) {
      let n = root;
      for (const i of kind.paths[f]) { n = n.firstChild; for (let k = i; k; k--) n = n.nextSibling; }
      elements[first + f] = n;
    }
    return root;
  };
  return (ops, text) => {
    // Pieces placed inside something already on the page go in at the end, in one step each.
    const late = [], fresh = new Set();
    let at = 0, focus = null;
    for (let i = 0; i < ops.length; i += 2) {
      const target = ops[i] & 0x0fffffff, arg = ops[i + 1];
      switch (ops[i] >>> 28) {
        case TEXT: {
          const el = elements[target], s = text.slice(at, (at += arg));
          if (el.firstChild) el.firstChild.nodeValue = s; else el.textContent = s;
          break;
        }
        case HTML: elements[target].innerHTML = text.slice(at, (at += arg)); break;
        case CLASS: elements[target].className = classes[arg]; break;
        case MOVE: elements[target].style.transform = `translateY(${arg}px)`; break;
        case HEIGHT: elements[target].style.height = `${arg}px`; break;
        case MOUNT: {
          const kind = kinds[arg], root = mount(target, kind), into = ops[i + 2], before = ops[i + 3];
          i += 2;
          const parent = into === NONE ? container : elements[into], next = before === NONE ? null : elements[before];
          if (fresh.has(parent)) parent.insertBefore(root, next); else late.push([parent, root, next]);
          for (let f = 0; f < kind.paths.length || f === 0; f++) fresh.add(elements[target + f]);
          if (kind.focus) focus = root;
          break;
        }
        case PLACE: {
          const into = ops[i + 2], before = ops[i + 3];
          i += 2;
          late.push([elements[into], elements[target], before === NONE ? null : elements[before]]);
          break;
        }
        case REMOVE: elements[target].remove(); // falls through
        case FORGET: elements.fill(undefined, target, target + arg); break;
      }
    }
    for (const [parent, root, next] of late) parent.insertBefore(root, next);
    if (focus) focus.querySelector('textarea').focus({ preventScroll: true });
  };
}

// One running copy of the module for every page opened from it, as an app would have.
const running = new WeakMap();
function start(module) {
  let e = running.get(module);
  if (!e) { running.set(module, e = new WebAssembly.Instance(module, {}).exports); e.__wasm_call_ctors?.(); }
  return e;
}

/** Opens the review page. `module` is a compiled WebAssembly.Module, `json` the data file's bytes. */
export function openBlood(module, container, page, json, { virtual, tall }) {
  const document = container.ownerDocument;
  const e = start(module);
  const paint = makePainter(document, container, page);
  const decoder = new TextDecoder(), encoder = new TextEncoder();
  const sizes = e.blood_alloc(20, 16) >>> 0;
  let ops = 0, opsCap = 0, text = 0, textCap = 0;
  const send = (bytes, call) => {
    if (bytes.length === 0) return call(0, 0);
    const at = e.blood_alloc(bytes.length, 16) >>> 0;
    new Uint8Array(e.memory.buffer, at, bytes.length).set(bytes);
    const out = call(at, bytes.length);
    e.blood_free(at, bytes.length);
    return out;
  };
  const count = { ran: 0, edits: 0, pieces: 0 };
  const settle = () => {
    e.review_pending(app, sizes, 5);
    const [nOps, nText, ran, edits, pieces] = new Uint32Array(e.memory.buffer, sizes, 5);
    count.ran += ran; count.edits += edits; count.pieces = pieces;
    if (nOps === 0) return;
    if (nOps > opsCap) { if (ops) e.blood_free(ops, opsCap * 4); opsCap = nOps * 2; ops = e.blood_alloc(opsCap * 4, 16) >>> 0; }
    if (nText > textCap) { if (text) e.blood_free(text, textCap); textCap = nText * 2; text = e.blood_alloc(textCap, 16) >>> 0; }
    e.review_take(app, ops, nOps, text, nText);
    paint(new Uint32Array(e.memory.buffer, ops, nOps), decoder.decode(new Uint8Array(e.memory.buffer, text, nText)));
  };
  const app = send(json, (at, n) => e.review_new(at, n, virtual ? 1 : 0, tall));
  if (app === 0n) throw new Error('the diff file could not be read');
  settle();
  const empty = new Uint8Array(0);
  const listen = (type) => {
    const name = `data-${type}`;
    const heard = (event) => {
      let act = null, words = null;
      for (let n = event.target; n && n !== container; n = n.parentNode) {
        if (act === null && n.nodeType === 1) { act = n.getAttribute(name); if (act !== null) words = n.getAttribute('data-send'); }
        if (n.piece === undefined || act === null) continue;
        const bytes = words === null ? empty : encoder.encode(n.querySelector('textarea').value);
        send(bytes, (at, len) => e.review_act(app, +act, n.piece, at, len));
        return settle();
      }
    };
    container.addEventListener(type, heard);
    return () => container.removeEventListener(type, heard);
  };
  const stops = ['mousedown', 'mouseover', 'mouseup', 'click'].map(listen);
  return {
    count,
    reset() { count.ran = count.edits = 0; },
    scroll(top) { e.review_scroll(app, top); settle(); },
    memory: () => e.memory.buffer.byteLength,
    close() {
      for (const f of stops) f();
      e.review_free(app);
      e.blood_free(sizes, 20);
      if (ops) e.blood_free(ops, opsCap * 4);
      if (text) e.blood_free(text, textCap);
    },
  };
}
