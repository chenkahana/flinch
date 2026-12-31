// The short ways of writing things. Each is turned into the longer code that it stands for, before
// the rest of the compiler sees the file:
//
//   class={if on { "tab" }}           an `if` without `else` is "" when it doesn't hold
//   <input bind={own.name} />         shows the field, and typing changes it
//   onclick={row.done = !row.done}    changes the item in the state that `row` is a copy of
//   fn add() { state.n += 1 }         a function that uses the state gets it by itself, and `add()` passes it
//
// Every file keeps a way back to its first text, so that mistakes are shown where they were written.
import { FlinchError, closing, tokenAt, words, opensFunction } from './lex.mjs';
import { parseFile, flat, hasMarkup, statementEnd } from './parse.mjs';

const CHANGES = new Set('push clear retain sort sort_by sort_by_key reverse insert try_remove remove swap truncate pop try_pop'.split(' '));

/** Returns the files with their `parts`, or throws `{ errors }`. */
export function readShort(files) {
  let now = files.map((f) => ({ ...f, first: f, back: (at) => at }));
  for (const pass of [inAttributes, itemChanges, passState]) { read(now); now = pass(now); }
  read(now);
  return now;
}

function read(files) {
  const errors = [];
  for (const f of files) try { f.parts = parseFile(f); } catch (e) { if (!(e instanceof FlinchError)) throw e; errors.push(e); }
  if (errors.length) throw Object.assign(new Error('flinch'), { errors });
}

/** A copy of the file with some places changed. `edits` holds [start, end, new text]. */
function change(file, edits) {
  edits = edits.map((e, i) => [...e, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[3] - b[3]);
  let text = '', at = 0;
  const marks = [];   // [place in the new text, place in the old one, whether the two go on together]
  for (const [start, end, to] of edits) {
    if (start < at) continue;
    marks.push([text.length, at, true]); text += file.text.slice(at, start);
    marks.push([text.length, start, false]); text += to;
    at = end;
  }
  marks.push([text.length, at, true]); text += file.text.slice(at);
  const back = (p) => { let m = marks[0]; for (const n of marks) if (n[0] <= p) m = n; return file.back(m[2] ? m[1] + p - m[0] : m[1]); };
  return { name: file.name, path: file.path, text, first: file.first, back };
}

/** Calls `see` for every element and `code` for every stretch of Blood in what a component shows. */
function walk(nodes, around, see, code = () => {}) {
  for (const n of flat(nodes)) {
    if (n.kind === 'text') code(n, around);
    if (n.kind === 'element' || n.kind === 'use') {
      see(n, around);
      if (n.key) code(n.key, around);
      for (const a of n.attrs) if (a.kind === 'code') code(a, around);
      walk(n.children ?? [], around, see, code);
    }
    const inside = (b, more = around) => { for (const l of b.lets) code(l, more); walk(b.nodes, more, see, code); };
    if (n.kind === 'if') { for (const b of n.branches) { code(b.cond, around); inside(b.body); } if (n.other) inside(n.other); }
    if (n.kind === 'match') { code(n.subject, around); for (const a of n.arms) { code(a.pat, around); inside(a.body); } }
    if (n.kind === 'for') { code(n.src, around); inside(n.body, [...around, n]); }
  }
}
const components = (files) => files.flatMap((file) => file.parts.filter((p) => p.kind === 'component').map((p) => ({ file, p })));

// ---- bind, and `if` without `else` ---------------------------------------------------------

function inAttributes(files) {
  return files.map((file) => {
    const edits = [], s = file.text;
    for (const p of file.parts) if (p.kind === 'component') walk([p.root], [], (el) => {
      if (el.kind === 'use') return;
      for (const a of el.attrs) if (a.name === 'bind') {
        const type = el.attrs.find((b) => b.name === 'type')?.value ?? 'text', ticks = type === 'checkbox';
        if (a.kind !== 'code') throw one(file, a.at, 'bind needs a field', 'write bind={state.name}');
        if (!['input', 'textarea', 'select'].includes(el.tag) || type === 'radio') throw one(file, a.at, `<${el.tag}${type === 'radio' ? ' type="radio"' : ''}> has nothing to bind`, type === 'radio' ? 'write checked={state.size == .Large} onchange={state.size = .Large}' : 'use bind on an input, a textarea or a select');
        const field = s.slice(a.start, a.end).trim(), w = words(file, a.start, a.end);
        if (!w.every((t, i) => t.kind === 'name' || t.text === '.' || t.kind === 'number' || (i > 1 && '[]'.includes(t.text)))) throw one(file, a.start, 'bind takes one field', 'write bind={state.name}');
        const event = ticks || el.tag === 'select' ? 'onchange' : 'oninput';
        for (const n of [event, ticks ? 'checked' : 'value']) { const b = el.attrs.find((b) => b.name === n); if (b) throw one(file, b.at, `bind does what ${n} is for`, `delete ${n}, or write it without bind`); }
        edits.push([a.at, a.end + 1, `${ticks ? 'checked' : 'value'}={${field}} ${event}={${field} = event.${ticks ? 'checked' : 'value'}}`]);
      } else if (a.kind === 'code' && !a.name.startsWith('on')) noElse(file, a, edits);
    }, (c) => { if (c.kind === 'text') noElse(file, c, edits); });
    return change(file, edits);
  });
}
const one = (file, at, message, fix) => Object.assign(new Error('flinch'), { errors: [new FlinchError(file, at, message, fix)] });

/** `if a { "x" } else if b { "y" }`: adds the `else` that is missing at the end. */
function noElse(file, range, edits) {
  const w = words(file, range.start, range.end);
  if (w[0]?.text !== 'if') return;
  for (let i = 0; ;) {
    while (w[i] && !(w[i].text === '{' && w[i].kind === 'punct' && !opensFunction(file, w[i].start))) i++;
    if (!w[i]) return;
    const end = closing(file, w[i].start); while (w[i] && w[i].start < end) i++;
    if (!w[i]) { edits.push([end, end, ' else { "" }']); return; }
    if (w[i].text !== 'else') return;
    if (w[i + 1]?.text !== 'if') return;
    i += 2;
  }
}

// ---- Changing an item where it's shown ------------------------------------------------------

function itemChanges(files) {
  const lists = new Map(), all = components(files);
  for (const f of files) for (const p of f.parts) if (p.kind === 'state') for (const x of p.fields) { const t = itemType(f.text.slice(x.type.start, x.type.end)); if (t) lists.set(x.name, t); }
  // Which field of an item is its key, for each value that a component takes.
  const keys = new Map();
  for (const { file, p } of all) walk([p.root], [], (el) => {
    if (el.kind !== 'use') return;
    for (const a of el.attrs) { const k = el.key && a.kind === 'code' && keyOf(file, el.key, file.text.slice(a.start, a.end).trim()), at = `${el.tag}.${a.name}`; keys.set(at, keys.has(at) && keys.get(at) !== k ? null : k || null); }
  });
  const edits = new Map(files.map((f) => [f, []]));
  for (const { file, p } of all) walk([p.root], [], (el, loops) => {
    if (el.kind === 'use') return;
    for (const a of el.attrs) if (a.kind === 'code' && a.name.startsWith('on')) for (const c of changesIn(file, a)) {
      let key = null, list = null;
      const loop = loops.findLast((l) => file.text.slice(l.pat.start, l.pat.end).trim() === c.name);
      if (loop) {
        const src = /^state\.(\w+)$/.exec(file.text.slice(loop.src.start, loop.src.end).trim());
        if (src && lists.has(src[1])) { list = src[1]; const keyed = keyIn(loop.body); key = keyed && keyOf(file, keyed, c.name); }
      } else {
        const v = p.params.find((q) => q.name === c.name);
        if (v) { const type = file.text.slice(v.type.start, v.type.end).trim(), fit = [...lists].filter(([, t]) => t === type); key = keys.get(`${p.name}.${c.name}`); if (fit.length === 1) list = fit[0][0]; }
      }
      if (!key || !list) continue;
      if (c.path === `.${key}`) throw one(file, c.at, `\`${c.name}${c.path}\` says which item this is, so it can't change here`, `change it in \`state.${list}\``);
      edits.get(file).push([c.end, c.end, `\nfor flinch_x in mut state.${list} { if flinch_x.${key} == ${c.name}.${key} { flinch_x${c.path} = ${c.name}${c.path}.clone() } }\n`]);
    }
  });
  return files.map((f) => change(f, edits.get(f)));
}
const itemType = (t) => /^Vec\s*<([\s\S]+)>$/.exec(t.trim())?.[1].trim() ?? null;
const keyOf = (file, key, name) => new RegExp(`^${name.replace(/\W/g, '\\$&')}\\.(\\w+)$`).exec(file.text.slice(key.start, key.end).trim())?.[1] ?? null;
/** The key of what a loop repeats. */
function keyIn(body) {
  for (const n of flat(body.nodes)) {
    if (n.key) return n.key;
    for (const b of n.kind === 'if' ? [...n.branches.map((x) => x.body), ...(n.other ? [n.other] : [])] : []) { const k = keyIn(b); if (k) return k; }
  }
  return null;
}
/** Every `name.path = ...` or `name.path.push(...)` in the code of an event, with where the statement ends. */
function changesIn(file, range) {
  const w = words(file, range.start, range.end), out = [];
  for (let i = 0; i < w.length; i++) {
    if (w[i].kind !== 'name' || w[i].inText || w[i - 1]?.text === '.' || w[i].text === 'state' || w[i].text === 'event') continue;
    let k = i + 1, method = null;
    while (w[k]?.text === '.' && w[k + 1]?.kind === 'name') { if (w[k + 2]?.text === '(' || w[k + 2]?.text === '{') { method = w[k + 1].text; break; } k += 2; }
    const set = !method && /^[-+*/%]?=$/.test(w[k]?.text ?? '');
    if (k === i + 1 || !(set || CHANGES.has(method))) continue;
    out.push({ name: w[i].text, at: w[i].start, path: file.text.slice(w[i].end, w[k].start).trim(), end: Math.min(statementEnd(file, w[i].start), range.end) });
  }
  return out;
}

// ---- Functions that use the state -----------------------------------------------------------

function passState(files) {
  const fns = new Map(), ranges = [];   // ranges: every stretch of Blood, as [file, start, end, what it is]
  for (const file of files) for (const p of file.parts) {
    if (p.kind === 'blood') { findFunctions(file, p, fns); ranges.push([file, p.start, p.end]); }
    if (p.kind === 'on') ranges.push([file, p.body.start, p.body.end]);
    if (p.kind === 'component') { for (const f of p.own?.fields ?? []) ranges.push([file, f.value.start, f.value.end]); for (const l of p.lets) ranges.push([file, l.start, l.end]); walk([p.root], [], () => {}, (c) => ranges.push([file, c.start, c.end])); }
  }
  const calls = (file, start, end) => { const w = words(file, start, end); return w.flatMap((t, i) => (t.kind === 'name' && fns.has(t.text) && w[i + 1]?.text === '(' && !['.', 'fn'].includes(w[i - 1]?.text) ? [{ fn: fns.get(t.text), open: w[i + 1], next: w[i + 2], values: count(file, w[i + 1]) }] : [])); };
  const given = (c) => c.values >= c.fn.values + (c.fn.has ? 0 : 1);
  for (const f of fns.values()) {
    const w = words(f.file, f.start, f.end), own = w.some((t, i) => t.text === 'let' && w[i + 1]?.text === 'state');
    f.uses = !!f.has || (!own && !f.takes && w.some((t, i) => t.text === 'state' && t.kind === 'name' && w[i - 1]?.text !== '.' && w[i + 1]?.text !== ':'));
    f.mut = f.has ? f.has === 'mut' : f.uses && writes(f.file, w);
    f.closed = own || f.takes;   // It has a `state` of its own.
  }
  // Whoever calls a function that needs the state needs it too.
  for (let again = true; again;) {
    again = false;
    for (const f of fns.values()) if (!f.has && !f.closed) for (const c of calls(f.file, f.start, f.end)) {
      if (given(c)) continue;
      if (c.fn.uses && !f.uses) { f.uses = true; again = true; }
      if (c.fn.uses && c.fn.mut && !f.mut) { f.mut = true; again = true; }
    }
  }
  const edits = new Map(files.map((f) => [f, []]));
  for (const f of fns.values()) if (f.uses && !f.has) edits.get(f.file).push([f.open.end, f.open.end, `${f.mut ? 'mut ' : ''}state: State${f.empty ? '' : ', '}`]);
  for (const [file, start, end] of ranges) for (const c of calls(file, start, end)) if (c.fn.uses && !given(c)) edits.get(file).push([c.open.end, c.open.end, `${c.fn.mut ? 'mut ' : ''}state${c.next?.text === ')' ? '' : ', '}`]);
  // A test starts from the first state.
  for (const file of files) for (const p of file.parts) if (p.kind === 'blood') {
    const w = words(file, p.start, p.end);
    w.forEach((t, i) => {
      if (t.text !== 'test' || w[i + 1]?.kind !== 'string' || w[i + 2]?.text !== '{') return;
      const end = closing(file, w[i + 2].start), body = words(file, w[i + 2].end, end - 1);
      if (body.some((x, k) => x.text === 'let' && body[k + 1]?.text === 'state')) return;
      if (body.some((x, k) => x.text === 'state' && body[k - 1]?.text !== '.') || calls(file, w[i + 2].end, end - 1).some((c) => c.fn.uses && !given(c))) edits.get(file).push([w[i + 2].end, w[i + 2].end, ' let state = flinch_first()\n']);
    });
  }
  return files.map((f) => change(f, edits.get(f)));
}

/** How many values stand in a pair of brackets. Among types, < and > are brackets too. */
function count(file, open, types = false) {
  const end = closing(file, open.start), w = words(file, open.end, end - 1).filter((t) => !t.inText);
  if (!w.length) return 0;
  let n = 1, depth = 0;
  w.forEach((t, i) => { if (t.kind !== 'punct') return; if ('([{'.includes(t.text) || (types && t.text === '<')) depth++; if (')]}'.includes(t.text) || (types && t.text === '>')) depth--; if (t.text === ',' && depth <= 0 && w[i + 1]) n++; });
  return n;
}

/** Whether code changes the state itself: `state.n = 1`, `state.rows.push(x)`, `for r in mut state.rows`. */
function writes(file, w) {
  return w.some((t, i) => {
    if (t.text !== 'state' || t.kind !== 'name' || w[i - 1]?.text === '.') return false;
    if (w[i - 1]?.text === 'mut') return true;
    for (let k = i + 1; ;) {
      if (w[k]?.text === '[') { const e = closing(file, w[k].start); while (w[k] && w[k].start < e) k++; continue; }
      if (w[k]?.text === '.' && (w[k + 1]?.kind === 'name' || w[k + 1]?.kind === 'number')) { if (w[k + 2]?.text === '(' || (w[k + 2]?.text === '{' && opensFunction(file, w[k + 2].start))) return CHANGES.has(w[k + 1].text); k += 2; continue; }
      return /^([-+*/%]?=)$/.test(w[k]?.text ?? '');
    }
  });
}

function findFunctions(file, p, fns) {
  const w = words(file, p.start, p.end);
  for (let i = 0; i < w.length; i++) {
    if (w[i].text !== 'fn' || w[i].inText || w[i + 1]?.kind !== 'name' || w[i + 2]?.text === '.') continue;
    let j = i + 2;
    if (w[j]?.text === '<') { let d = 0; do { if (w[j].text === '<') d++; if (w[j].text === '>') d--; j++; } while (d && w[j]); }
    if (w[j]?.text !== '(') continue;
    const end = closing(file, w[j].start), inside = w.filter((t) => t.start > w[j].start && t.end < end);
    const at = inside.findIndex((t, k) => t.text === 'State' && inside[k - 1]?.text === ':');
    let k = w.findIndex((t) => t.start >= end);
    while (w[k] && w[k].text !== '{' && w[k].text !== 'fn') k++;
    if (w[k]?.text !== '{') continue;
    const close = closing(file, w[k].start);
    // A function that takes the state itself, as its first value or not at all.
    const has = at < 0 ? null : inside[at - 3]?.text === 'mut' ? 'mut' : 'yes';
    if (has && at !== (has === 'mut' ? 3 : 2)) continue;
    fns.set(w[i + 1].text, { file, open: w[j], empty: !inside.length, values: count(file, w[j], true), has, takes: inside.some((t, q) => t.text === 'state' && inside[q + 1]?.text === ':') && !has, start: w[k].end, end: close - 1 });
  }
}
