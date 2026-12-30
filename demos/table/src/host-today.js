// Flinch's painter exactly as demos/review/src/host.js had it, for the "today" build: the browser side of a page: loads the module, passes events to the piece they happened
// in, and applies the instructions that come back. It knows nothing about the page's data.
const TEXT = 1, HTML = 2, CLASS = 3, MOVE = 4, HEIGHT = 5, MOUNT = 6, REMOVE = 7, FORGET = 8, PLACE = 9;
const NONE = 0xffffffff;

/** Reads a template: paths to its `data-f` fields, and to the elements that name an act with `data-click`.
    Both marks are taken out, so the page holds exactly the HTML that was asked for. */
function readTemplate(document, html) {
  const box = document.createElement('template');
  box.innerHTML = html;
  const root = box.content.firstElementChild, paths = [], acts = {};
  (function walk(node, path) {
    if (node.nodeType !== 1) return;
    const f = node.getAttribute('data-f'), act = node.getAttribute('data-click');
    if (f !== null) { paths[+f] = path; node.removeAttribute('data-f'); }
    if (act !== null) { acts[path.join()] = +act; node.removeAttribute('data-click'); }
    let i = 0;
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c, [...path, i++]);
  })(root, []);
  return { root, paths, acts };
}

export function makePainter(document, container, kinds, classes) {
  const elements = [];
  const mount = (first, kind) => {
    const root = kind.root.cloneNode(true);
    root.piece = first; root.kind = kind;
    elements[first] = root;
    for (let f = 1; f < kind.paths.length; f++) {
      let n = root;
      for (const i of kind.paths[f]) { n = n.firstChild; for (let k = i; k; k--) n = n.nextSibling; }
      elements[first + f] = n;
    }
    return root;
  };
  return (ops, text) => {
    const late = [], fresh = new Set();
    let at = 0;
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
  };
}

// One running copy of the module for every page opened from it, as an app would have.
const running = new WeakMap();
function start(module) {
  let e = running.get(module);
  if (!e) { running.set(module, e = new WebAssembly.Instance(module, {}).exports); e.__wasm_call_ctors?.(); }
  return e;
}

/** Opens the page in `container`. `module` is a compiled WebAssembly.Module. */
export function open(module, container, { templates, classes }, seed) {
  const document = container.ownerDocument, e = start(module);
  const kinds = templates.map((html) => readTemplate(document, html));
  const paint = makePainter(document, container, kinds, classes);
  const decoder = new TextDecoder(), sizes = e.blood_alloc(20, 16) >>> 0;
  let ops = 0, opsCap = 0, text = 0, textCap = 0;
  const count = { ran: 0, edits: 0, pieces: 0 };
  const app = e.table_new(seed);
  const settle = () => {
    e.table_pending(app, sizes, 5);
    const [nOps, nText, ran, edits, pieces] = new Uint32Array(e.memory.buffer, sizes, 5);
    count.ran = ran; count.edits = edits; count.pieces = pieces;
    if (nOps === 0) return;
    if (nOps > opsCap) { if (ops) e.blood_free(ops, opsCap * 4); opsCap = nOps * 2; ops = e.blood_alloc(opsCap * 4, 16) >>> 0; }
    if (nText > textCap) { if (text) e.blood_free(text, textCap); textCap = nText * 2; text = e.blood_alloc(textCap, 16) >>> 0; }
    e.table_take(app, ops, nOps, text, nText);
    paint(new Uint32Array(e.memory.buffer, ops, nOps), decoder.decode(new Uint8Array(e.memory.buffer, text, nText)));
  };
  settle();
  /** The act a click means: the nearest marked element, looked up by its place in its piece. */
  const heard = (event) => {
    const up = [];
    for (let n = event.target; n && n !== container; n = n.parentNode) {
      if (n.kind === undefined) { let i = 0; for (let s = n; (s = s.previousSibling);) i++; up.unshift(i); continue; }
      for (let k = up.length; k >= 0; k--) {
        const act = n.kind.acts[up.slice(0, k).join()];
        if (act !== undefined) { e.table_act(app, act, n.piece); return settle(); }
      }
      up.length = 0;
    }
  };
  container.addEventListener('click', heard);
  return {
    count, memory: () => e.memory.buffer.byteLength,
    close() {
      container.removeEventListener('click', heard);
      e.table_free(app); e.blood_free(sizes, 20);
      if (ops) e.blood_free(ops, opsCap * 4);
      if (text) e.blood_free(text, textCap);
    },
  };
}
