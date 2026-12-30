// The browser side of any Flinch page. It turns the core's instructions into page edits, and can
// take over a page that was drawn ahead of time (`mark` when building it, `adopt` when opening it).
const TEXT = 1, HTML = 2, CLASS = 3, MOVE = 4, HEIGHT = 5, MOUNT = 6, REMOVE = 7, FORGET = 8, PLACE = 9, STYLE = 10, ATTR = 11, NO_ATTR = 12;
const NONE = 0xffffffff;

/** Paths from a template's outer element to each field's element, so clones need no searching. */
function fieldPaths(root) {
  const paths = [];
  (function walk(node, path) {
    if (node.nodeType !== 1) return;
    const f = node.getAttribute('data-f');
    if (f !== null) { for (const n of f.split(' ')) paths[+n] = path; node.removeAttribute('data-f'); }
    let i = 0;
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c, [...path, i++]);
  })(root, []);
  return paths;
}

/**
 * `templates` is one HTML text per kind of piece, `classes` and `names` are what class and style
 * numbers stand for. With `mark`, each element is labelled with its field numbers, so that the
 * finished HTML can be adopted later. With `adopt`, the first batch finds the labelled elements in
 * `container` and draws nothing: they already show what the module drew when the page was built.
 */
export function makePainter(document, container, { templates, classes, names }, { mark = false, adopt = false } = {}) {
  const kinds = [];
  const kindOf = (id) => {
    if (kinds[id]) return kinds[id];
    if (!templates?.[id]) throw new Error(`no template ${id}`);
    const box = document.createElement('template');
    box.innerHTML = templates[id];
    const root = box.content.firstElementChild;
    return (kinds[id] = { root, paths: fieldPaths(root) });
  };
  const elements = [];
  const label = (el, n) => el.setAttribute('data-f', el.hasAttribute('data-f') ? `${el.getAttribute('data-f')} ${n}` : n);
  const mount = (first, kind) => {
    const root = kind.root.cloneNode(true);
    root.piece = first;
    elements[first] = root;
    if (mark) label(root, first);
    for (let f = 1; f < kind.paths.length; f++) {
      let n = root;
      for (const i of kind.paths[f] ?? []) { n = n.firstChild; for (let k = i; k; k--) n = n.nextSibling; }
      elements[first + f] = n;
      if (mark) label(n, first + f);
    }
    return root;
  };
  const take = (ops) => {
    for (const el of container.querySelectorAll('[data-f]')) for (const n of el.getAttribute('data-f').split(' ')) elements[+n] = el;
    for (let i = 0; i < ops.length; i += 2) {
      const kind = ops[i] >>> 28, target = ops[i] & 0x0fffffff;
      if (kind === MOUNT) {
        if (!elements[target]) throw new Error(`the ready-made page has no piece ${target}`);
        elements[target].piece = target;
      }
      i += kind === MOUNT || kind === PLACE ? 2 : kind >= STYLE ? 1 : 0;
    }
  };
  return (ops, text) => {
    if (adopt) { adopt = false; return take(ops); }
    // Pieces placed inside something already on the page go in at the end, in one step each.
    const late = [], fresh = new Set();
    let at = 0;
    for (let i = 0; i < ops.length; i += 2) {
      const target = ops[i] & 0x0fffffff, arg = ops[i + 1], el = elements[target];
      switch (ops[i] >>> 28) {
        case TEXT: {
          const s = text.slice(at, (at += arg));
          if (el.firstChild) el.firstChild.nodeValue = s; else el.textContent = s;
          break;
        }
        case HTML: el.innerHTML = text.slice(at, (at += arg)); break;
        case CLASS: el.className = classes[arg]; break;
        case MOVE: el.style.transform = `translateY(${arg}px)`; break;
        case HEIGHT: el.style.height = `${arg}px`; break;
        case STYLE: el.style.setProperty(names[ops[i + 2]], text.slice(at, (at += arg))); i++; break;
        case ATTR: el.setAttribute(names[ops[i + 2]], text.slice(at, (at += arg))); i++; break;
        case NO_ATTR: el.removeAttribute(names[ops[i + 2]]); i++; break;
        case MOUNT: {
          const kind = kindOf(arg), root = mount(target, kind), into = ops[i + 2], before = ops[i + 3];
          i += 2;
          const parent = into === NONE ? container : elements[into], next = before === NONE ? null : elements[before];
          if (fresh.has(parent)) parent.insertBefore(root, next); else late.push([parent, root, next]);
          for (let f = 0; f < kind.paths.length || f === 0; f++) fresh.add(elements[target + f]);
          break;
        }
        case PLACE: {
          const into = ops[i + 2], before = ops[i + 3];
          i += 2;
          late.push([elements[into], el, before === NONE ? null : elements[before]]);
          break;
        }
        case REMOVE: el.remove(); // falls through
        case FORGET: elements.fill(undefined, target, target + arg); break;
      }
    }
    for (const [parent, root, next] of late) parent.insertBefore(root, next);
  };
}

/** Moves bytes in and out of a running module whose exports start with `prefix`, and paints what it asks for. */
export function connect(e, prefix, paint) {
  const decoder = new TextDecoder(), sizes = e.blood_alloc(20, 16) >>> 0, pending = e[`${prefix}_pending`], take = e[`${prefix}_take`];
  let ops = 0, opsCap = 0, text = 0, textCap = 0;
  const count = { ran: 0, edits: 0, pieces: 0 };
  return {
    count,
    /** Applies everything that changed since the last time. */
    settle(app) {
      pending(app, sizes, 5);
      const [nOps, nText, ran, edits, pieces] = new Uint32Array(e.memory.buffer, sizes, 5);
      count.ran += ran; count.edits += edits; count.pieces = pieces;
      if (nOps === 0) return;
      if (nOps > opsCap) { if (ops) e.blood_free(ops, opsCap * 4); opsCap = nOps * 2; ops = e.blood_alloc(opsCap * 4, 16) >>> 0; }
      if (nText > textCap) { if (text) e.blood_free(text, textCap); textCap = nText * 2; text = e.blood_alloc(textCap, 16) >>> 0; }
      take(app, ops, nOps, text, nText);
      paint(new Uint32Array(e.memory.buffer, ops, nOps), nText ? decoder.decode(new Uint8Array(e.memory.buffer, text, nText)) : '');
    },
    free() { e.blood_free(sizes, 20); if (ops) e.blood_free(ops, opsCap * 4); if (text) e.blood_free(text, textCap); },
  };
}
