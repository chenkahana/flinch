// The browser side of a Flinch page: loads the module, passes events to the piece they happened
// in, and applies the instructions that come back. It knows nothing about the page's data.
const TEXT = 1, HTML = 2, CLASS = 3, MOVE = 4, HEIGHT = 5, MOUNT = 6, REMOVE = 7, FORGET = 8, PLACE = 9, EMPTY = 10;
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
  // Each field's element, and the batch of instructions it was made in.
  const elements = [], born = [];
  let batch = 0;
  const mount = (first, kind) => {
    const root = kind.root.cloneNode(true), paths = kind.paths;
    root.piece = first; root.kind = kind;
    elements[first] = root; born[first] = batch;
    for (let f = 1; f < paths.length; f++) {
      const path = paths[f];
      let n = root;
      for (let d = 0; d < path.length; d++) { n = n.firstChild; for (let k = path[d]; k; k--) n = n.nextSibling; }
      elements[first + f] = n; born[first + f] = batch;
    }
    return root;
  };
  return (ops, text) => {
    // Pieces placed inside something already on the page go in at the end, in one step each.
    const late = [], end = ops.length;
    let at = 0;
    batch++;
    for (let i = 0; i < end; i += 2) {
      const target = ops[i] & 0x0fffffff, arg = ops[i + 1];
      switch (ops[i] >>> 28) {
        case TEXT: {
          const el = elements[target], s = text.slice(at, (at += arg)), t = el.firstChild;
          if (t) t.nodeValue = s; else el.textContent = s;
          break;
        }
        case HTML: elements[target].innerHTML = text.slice(at, (at += arg)); break;
        case CLASS: elements[target].className = classes[arg]; break;
        case MOVE: elements[target].style.transform = `translateY(${arg}px)`; break;
        case HEIGHT: elements[target].style.height = `${arg}px`; break;
        case MOUNT: {
          const root = mount(target, kinds[arg]), into = ops[i + 2], before = ops[i + 3];
          i += 2;
          const parent = into === NONE ? container : elements[into], next = before === NONE ? null : elements[before];
          if (into !== NONE && born[into] === batch) parent.insertBefore(root, next); else late.push(parent, root, next);
          break;
        }
        case PLACE: {
          const into = ops[i + 2], before = ops[i + 3];
          i += 2;
          late.push(elements[into], elements[target], before === NONE ? null : elements[before]);
          break;
        }
        case EMPTY: {
          // Every piece in the field goes. What the template itself put there stays.
          const el = elements[target];
          if (el.firstChild.piece !== undefined) el.textContent = '';
          else while (el.lastChild.piece !== undefined) el.lastChild.remove();
          break;
        }
        case REMOVE: elements[target].remove(); // falls through
        case FORGET: for (let f = target; f < target + arg; f++) elements[f] = undefined; break;
      }
    }
    for (let i = 0; i < late.length; i += 3) late[i].insertBefore(late[i + 1], late[i + 2]);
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
