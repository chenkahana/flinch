// Runs a Blood page in a browser: loads the module, sends it events, and applies the
// instructions it returns. It knows nothing about the page's data.
const TEXT = 1, CLASS = 2, MOVE = 3, MOUNT = 4;

/** Finds the path from a template's root to each `data-f` element, so clones need no searching. */
function fieldPaths(root) {
  const paths = [];
  (function walk(node, path) {
    if (node.dataset && node.dataset.f) paths[+node.dataset.f] = path;
    let i = 0;
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c, [...path, i++]);
  })(root, []);
  for (const el of root.querySelectorAll('[data-f]')) el.removeAttribute('data-f');
  return paths;
}

export function makePainter(document, { templates, classes }) {
  const kinds = templates.map(({ html, into }) => {
    const box = document.createElement('div');
    box.innerHTML = html;
    const root = box.firstChild;
    const paths = fieldPaths(root);
    // Every field holds one text node, so showing text is one write.
    for (const p of paths) if (p) p.reduce((n, i) => n.childNodes[i], root).appendChild(document.createTextNode(' '));
    return { root, paths, into };
  });
  const elements = [], texts = [];
  const mount = (first, kind, pending) => {
    const root = kind.root.cloneNode(true);
    elements[first] = root;
    for (let f = 1; f < kind.paths.length; f++) {
      let n = root;
      for (const i of kind.paths[f]) { n = n.firstChild; for (let k = i; k; k--) n = n.nextSibling; }
      elements[first + f] = n;
      texts[first + f] = n.firstChild;
    }
    let list = pending.get(kind.into);
    if (!list) pending.set(kind.into, (list = document.createDocumentFragment()));
    list.appendChild(root);
  };
  return (ops, text) => {
    const pending = new Map();
    let at = 0;
    for (let i = 0; i < ops.length; i += 2) {
      const target = ops[i] & 0x0fffffff, arg = ops[i + 1];
      switch (ops[i] >>> 28) {
        case TEXT: texts[target].nodeValue = text.slice(at, (at += arg)); break;
        case CLASS: elements[target].className = classes[arg]; break;
        case MOVE: elements[target].style.transform = `translateY(${arg}px)`; break;
        case MOUNT: mount(target, kinds[arg], pending); break;
      }
    }
    for (const [into, list] of pending) into.appendChild(list);
  };
}

/** Opens the market demo. `module` is a compiled WebAssembly.Module. */
export function openBlood(module, document, page, { rows, slots, seed }) {
  const e = new WebAssembly.Instance(module, {}).exports;
  if (e.__wasm_call_ctors) e.__wasm_call_ctors();
  const paint = makePainter(document, page);
  const decoder = new TextDecoder();
  const sizes = e.blood_alloc(20, 16) >>> 0;
  let ops = 0, opsCap = 0, text = 0, textCap = 0;
  const count = { drawn: 0, worked: 0, edits: 0 };
  const app = e.market_new(rows, slots, seed);

  const settle = () => {
    e.market_pending(app, sizes, 5);
    const [nOps, nText, drawn, worked, edits] = new Uint32Array(e.memory.buffer, sizes, 5);
    count.drawn = drawn; count.worked = worked; count.edits = edits;
    if (nOps === 0) return;
    if (nOps > opsCap) { if (ops) e.blood_free(ops, opsCap * 4); opsCap = nOps * 2; ops = e.blood_alloc(opsCap * 4, 16) >>> 0; }
    if (nText > textCap) { if (text) e.blood_free(text, textCap); textCap = nText * 2; text = e.blood_alloc(textCap, 16) >>> 0; }
    e.market_take(app, ops, nOps, text, nText);
    paint(new Uint32Array(e.memory.buffer, ops, nOps), decoder.decode(new Uint8Array(e.memory.buffer, text, nText)));
  };
  settle();
  return {
    count,
    tick(n) { e.market_tick(app, n); settle(); },
    scroll(top) { e.market_scroll(app, top); settle(); },
    poke(row) { e.market_poke(app, row); settle(); },
    memory: () => e.memory.buffer.byteLength,
    close() { e.market_free(app); },
  };
}
