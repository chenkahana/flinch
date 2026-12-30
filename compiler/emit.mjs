// Turns parsed .flinch files into Blood code, the HTML pieces the host starts from, and one style sheet.
// It writes every read and every change of the state itself, so an app can't forget one.
import { FlinchError, tokenAt, words, wrapHeads, opensFunction } from './lex.mjs';
import { flat, EVENTS } from './parse.mjs';

const V = 'flinch_v', LOOPS = 3;
const KEYWORDS = new Set('if else for in match is let mut move true false return break continue loop while fn pub priv struct enum and or not as'.split(' '));
// Methods that only look. Any other method called on the state in an event counts as a change.
const LOOKS = new Set(('len is_empty contains get get_view get_cloned clone to_owned starts_with ends_with find find_from trim split lines filter map any all count sum fold iter iter_view view_of items_view keys_view entries lookup is_some is_none index_of join slice first last byte chars min max upper lower to_vec to_str to_u8 to_u16 to_u32 to_u64 to_i32 to_i64 to_f64 unwrap_or for_each cmp floor ceil round abs sorted').split(' '));
const SVG = new Set('svg g path circle ellipse rect line polyline polygon text tspan defs linearGradient radialGradient stop clipPath mask use symbol marker pattern'.split(' '));

const CHANGES = new Set('push clear retain sort sort_by sort_by_key reverse insert try_remove remove swap truncate pop try_pop'.split(' '));

/** Text that remembers where it came from. */
class Out {
  constructor() { this.parts = []; }
  glue(text, file, at) { this.parts.push({ text, file, at }); return this; }
  src(file, start, end) {
    // Parentheses that Blood needs and the file doesn't have.
    const cuts = [...(file.before ?? new Map())].filter(([at]) => at >= start && at < end).concat([...(file.after ?? new Map())].filter(([at]) => at > start && at <= end)).sort((a, b) => a[0] - b[0]);
    for (const [at, text] of cuts) { this.exact(file, start, at); this.glue(text, file, at); start = at; }
    return this.exact(file, start, end);
  }
  exact(file, start, end) { if (end > start) this.parts.push({ text: file.text.slice(start, end), file, at: start, exact: true }); return this; }
  later(file, at) { const p = { text: '', file, at }; this.parts.push(p); return p; }
  add(out) { this.parts.push(out); return this; }
  flat() { return this.parts.flatMap((p) => (p instanceof Out ? p.flat() : [p])); }
  finish() { let at = 0, text = ''; const map = []; for (const p of this.flat()) { if (!p.text) continue; map.push({ from: at, to: at + p.text.length, file: p.file, at: p.at, exact: !!p.exact }); text += p.text; at += p.text.length; } return { text, map }; }
}

export function compile(files) {
  const c = new Compiler(files);
  return c.run();
}

class Compiler {
  constructor(files) { this.files = files; this.fields = []; this.fns = new Map(); this.changers = new Set(); this.components = new Map(); this.templates = []; this.events = new Set(); this.sites = 0; this.messages = []; this.css = ''; this.errors = []; }
  fail(file, at, message, fix) { throw new FlinchError(file, at, message, fix); }
  attempt(f) { try { return f(); } catch (e) { if (!(e instanceof FlinchError)) throw e; this.errors.push(e); } }

  run() {
    let state = null;
    for (const file of this.files) for (const p of file.parts) {
      if (p.kind === 'state') { if (state) this.errors.push(new FlinchError(file, p.start, 'there are two `state` blocks', 'keep one, with all the fields')); state = { ...p, file }; this.fields = p.fields.map((f) => f.name); }
      if (p.kind === 'component') { const old = this.components.get(p.name); if (old) this.errors.push(new FlinchError(file, p.at, `there are two components called ${p.name}`, 'rename one')); this.components.set(p.name, { ...p, file }); }
      if (p.kind === 'style') this.css += p.css.trim() + '\n';
      if (p.kind === 'on') { if (this.messages.some((m) => m.name === p.name)) this.errors.push(new FlinchError(file, p.at, `there are two \`on ${p.name}\``, 'keep one')); this.messages.push({ name: p.name, text: !!p.param }); }
      if (p.kind === 'blood') this.attempt(() => this.findFunctions(file, p));
    }
    const main = this.files[0];
    const app = this.components.get('App');
    if (!app) this.errors.push(new FlinchError(main, 0, 'there is no component App', 'write `component App() { <main>...</main> }`: it is the whole page'));
    else if (app.params.length) this.errors.push(new FlinchError(app.file, app.at, 'App takes no values', 'keep what it needs in `state`'));
    const out = this.files.map((file) => {
      const o = new Out().glue('namespace app\n', file, 0);
      for (const p of file.parts) this.attempt(() => this.part(o, file, p));
      return o;
    });
    if (this.errors.length) throw Object.assign(new Error('flinch'), { errors: this.errors });
    const glue = new Out().glue(this.shell(state), state?.file ?? main, state?.start ?? 0);
    return { blood: [...out.map((o, i) => ({ name: this.files[i].name.replace(/\W+/g, '_') + '.blood', ...o.finish() })), { name: 'flinch_shell.blood', ...glue.finish() }], templates: this.templates, css: this.css, events: [...this.events], messages: this.messages };
  }

  // ---- Plain Blood ------------------------------------------------------------------------

  part(o, file, p) {
    if (p.kind === 'blood') return this.plain(o, file, p);
    if (p.kind === 'component') return this.component(o, file, p);
    if (p.kind === 'on') {
      const out = new Out(), w = this.changes(file, p.body, out);
      o.glue(`priv fn flinch_told_${p.name}(mut state: State, ${p.param ? p.param.name : '_text'}: str, mut ${V}: live.Page<FlinchPart>) {\n${w.map((f) => `${V}.changed(${f})\n`).join('')}`, file, p.at).add(out).glue('\n}\n', file, p.end - 1);
      return;
    }
    if (p.kind === 'state') {
      o.glue('pub struct State {\n', file, p.start);
      for (const f of p.fields) o.glue('    ', file, f.at).src(file, f.at, f.at + f.name.length).glue(': ', file, f.at).src(file, f.type.start, f.type.end).glue('\n', file, f.type.end);
      o.glue('}\npriv fn flinch_first() -> State {\n    State {\n', file, p.start);
      for (const f of p.fields) o.glue(`        ${f.name}: `, file, f.at).src(file, f.value.start, f.value.end).glue(',\n', file, f.value.end);
      o.glue('    }\n}\n', file, p.end - 1);
    }
  }

  /** Blood passes through as it is. Types that say nothing about it can be compared and shown. */
  plain(o, file, p) {
    wrapHeads(file, p.start, p.end);
    let from = p.start, at = p.start, before = null, derived = '';
    for (; at < p.end;) {
      const t = tokenAt(file, at);
      if (t.kind === 'end' || t.start >= p.end) break;
      if (t.text === '@') { const n = tokenAt(file, t.end), q = tokenAt(file, n.end); if (n.text === 'derive' && q.text === '(') { const e = this.close(file, q.start); derived += file.text.slice(q.end, e - 1); before ??= t; at = e; continue; } }
      if (t.kind === 'name' && (t.text === 'pub' || t.text === 'priv')) { before ??= t; at = t.end; continue; }
      if (t.kind === 'name' && (t.text === 'struct' || t.text === 'enum')) {
        const n = tokenAt(file, t.end);
        let q = n.end; while (tokenAt(file, q).text !== '{' && tokenAt(file, q).kind !== 'end') q = tokenAt(file, q).end;
        const open = tokenAt(file, q), end = open.text === '{' ? this.close(file, open.start) : open.end;
        const has = derived.split(/[\s,]+/), body = words(file, open.end, end - 1);
        const plain = t.text === 'enum' && body.every((w) => w.kind === 'name' || w.text === ',');
        const add = ['Eq', 'Show', ...(plain ? ['Copy'] : [])].filter((d) => !has.includes(d) && !has.includes('std.' + d) && !new RegExp(`impl\\s+(std\\.)?${d}\\s+for\\s+${n.text}\\b`).test(file.text));
        const start = (before ?? t).start;
        o.src(file, from, start); if (add.length) o.glue(`@derive(${add.map((d) => 'std.' + d).join(', ')}) `, file, t.start);
        from = start; at = end; before = null; derived = ''; continue;
      }
      if (t.kind !== 'newline' && t.kind !== 'comment') { before = null; derived = ''; }
      at = '{(['.includes(t.text) && t.kind === 'punct' ? this.close(file, t.start) : t.end;
    }
    o.src(file, from, p.end);
  }
  close(file, at) { return closingOf(file, at); }

  /** Functions that take the state: which fields each one reads and changes. */
  findFunctions(file, p) {
    const w = words(file, p.start, p.end);
    for (let i = 0; i < w.length; i++) {
      if (w[i].text !== 'fn' || w[i].inText) continue;
      let name = w[i + 1]?.text, j = i + 2;
      while (w[j]?.text === '.') { name += '.' + w[j + 1].text; j += 2; }
      if (w[j]?.text === '<') { let d = 0; do { if (w[j].text === '<') d++; if (w[j].text === '>') d--; j++; } while (d && w[j]); }
      if (w[j]?.text !== '(') continue;
      const end = this.close(file, w[j].start), params = [];
      for (let k = j + 1; w[k] && w[k].start < end; k++) if (w[k].text === 'State' && w[k - 1].text === ':') params.push({ name: w[k - 2].text, mut: w[k - 3].text === 'mut' });
      // A method of the app's own that changes what it's called on.
      if (name.includes('.') && w[j + 1]?.text === 'mut') this.changers.add(name.split('.').pop());
      let k = w.findIndex((t) => t.start >= end), body = null;
      for (; k >= 0 && w[k]; k++) if (w[k].text === '{') { const e = this.close(file, w[k].start); if (['needs', 'fails', 'from', 'ensures'].includes(w[k - 1].text)) { while (w[k + 1] && w[k + 1].start < e) k++; continue; } body = { start: w[k].end, end: e - 1 }; break; } else if (w[k].text === 'fn') break;
      if (body && params.length) this.refuseLostChanges(file, body);
      if (body && params.length) this.fns.set(name, { file, param: params[0], body, uses: null });
    }
  }
  /** What a function does to the state, with the functions it calls. */
  usesOf(name) {
    const f = this.fns.get(name);
    if (f.uses) return f.uses;
    f.uses = { reads: new Set(), writes: new Set() };
    for (let again = true; again;) {
      const before = f.uses.reads.size + f.uses.writes.size;
      for (const h of this.hits(f.file, f.body, f.param.name, true)) { for (const x of h.reads) f.uses.reads.add(x); for (const x of h.writes) { f.uses.writes.add(x); } }
      again = f.uses.reads.size + f.uses.writes.size > before;
    }
    return f.uses;
  }

  /** Every place where a stretch of code touches the state. */
  hits(file, range, name = 'state', inFunction = false) {
    wrapHeads(file, range.start, range.end);
    const w = words(file, range.start, range.end), out = [], all = this.fields.map((_, i) => i);
    for (let i = 0; i < w.length; i++) {
      if (w[i].text !== name || w[i].kind !== 'name' || w[i - 1]?.text === '.') continue;
      const changes = w[i - 1]?.text === 'mut';
      if (w[i + 1]?.text !== '.') {
        if (w[i + 1]?.text === ':' ) continue;
        let k = i - 1, d = 0;
        for (; k >= 0; k--) { if (')]}'.includes(w[k].text)) d++; else if ('([{'.includes(w[k].text)) { if (d === 0) break; d--; } }
        let callee = '';
        if (w[k]?.text === '(') { let q = k - 1; while (w[q]?.kind === 'name') { callee = w[q].text + callee; if (w[q - 1]?.text !== '.') break; callee = '.' + callee; q -= 2; } }
        const uses = this.fns.has(callee) ? this.usesOf(callee) : { reads: all, writes: all };
        out.push({ at: w[i].start, reads: [...uses.reads], writes: changes ? [...uses.writes] : [], size: [] });
        continue;
      }
      const f = w[i + 2], n = this.fields.indexOf(f?.text);
      if (n < 0) {
        const method = `State.${f?.text}`;
        if (this.fns.has(method)) { const u = this.usesOf(method); out.push({ at: w[i].start, reads: [...u.reads], writes: this.fns.get(method).param.mut ? [...u.writes] : [], size: [] }); continue; }
        if (name === 'state' || this.fields.length) this.fail(file, f?.start ?? w[i].start, `the state has no \`${f?.text}\``, this.fields.length ? `it has ${this.fields.join(', ')}; add a line for \`${f?.text}\` to \`state { ... }\`` : 'add `state { ... }` with a line for it');
        continue;
      }
      let k = i + 3, item = null;
      if (w[k]?.text === '[') {
        const e = this.close(file, w[k].start), inside = words(file, w[k].end, e - 1);
        if (!inside.some((t) => t.text === '..' || t.text === '..=')) item = { start: w[k].end, end: e - 1, names: inside.filter((t, q) => t.kind === 'name' && inside[q - 1]?.text !== '.' && !KEYWORDS.has(t.text)).map((t) => t.text), simple: inside.every((t) => t.kind === 'name' || t.kind === 'number' || /^[.+\-*()]$/.test(t.text)) };
      }
      let method = null;
      for (;;) {
        if (w[k]?.text === '[') { const e = this.close(file, w[k].start); while (w[k] && w[k].start < e) k++; continue; }
        if (w[k]?.text === '.' && w[k + 1]?.kind === 'name') { if (w[k + 2]?.text === '(' || w[k + 2]?.text === '{') { method = w[k + 1].text; break; } k += 2; continue; }
        if (w[k]?.text === '.' && w[k + 1]?.kind === 'number') { k += 2; continue; }
        break;
      }
      const set = !method && (/^([-+*/%]?=)$/.test(w[k]?.text ?? '') || (/^[|&^]$|^<<$|^>>$/.test(w[k]?.text ?? '') && w[k + 1]?.text === '=' && w[k + 1].start === w[k].end));
      const writes = changes || set || (method !== null && (!LOOKS.has(method) || this.changers.has(method)));
      const size = !item && (method === 'len' || method === 'is_empty') && k === i + 3;
      out.push({ at: w[i].start, reads: size || item ? [] : [n], size: size ? [n] : [], item: item && { ...item, field: n }, writes: writes && !item ? [n] : [], itemWrite: writes && !!item, closure: w.slice(0, i).some((t) => t.text === '=>' || t.text === '|') });
    }
    // In a function, one item counts as the whole list.
    if (inFunction) for (const h of out) if (h.item) { h.reads = [h.item.field]; if (h.itemWrite) h.writes = [h.item.field]; }
    return out;
  }

  /** Code that runs on an event, with a note for each item it changes. Returns the fields it changes. */
  changes(file, range, out) {
    const hits = this.hits(file, range), set = new Set(hits.flatMap((h) => h.writes));
    let from = range.start;
    for (const h of hits.filter((h) => h.itemWrite).sort((a, b) => a.item.start - b.item.start)) {
      if (h.closure || h.item.start < from) { set.add(h.item.field); continue; }
      out.src(file, from, h.item.start).glue(`${V}.changed_item(${h.item.field}, `, file, h.item.start).src(file, h.item.start, h.item.end).glue(')', file, h.item.end);
      from = h.item.end;
    }
    out.src(file, from, range.end);
    return [...set].sort((a, b) => a - b);
  }

  /**
   * `let`, patterns, loops and a component's values give copies. Changing one and never looking at it
   * again does nothing, so it's a mistake: the state was meant.
   */
  refuseLostChanges(file, range, around = []) {
    const w = words(file, range.start, range.end), names = new Set(around);
    for (let i = 0; i < w.length; i++) {
      if (w[i].text === 'let') { let j = i + 1; while (w[j] && w[j].text !== '=') j++; for (const n of patternNames(w.slice(i + 1, j))) names.add(n); }
      if (w[i].text === 'is') { let j = i + 1, d = 0; while (w[j] && !(d === 0 && ['&&', '||', ')', '{'].includes(w[j].text) && j > i + 2)) { if ('(['.includes(w[j].text)) d++; if (')]'.includes(w[j].text)) d--; j++; } for (const n of patternNames(w.slice(i + 1, j))) names.add(n); }
      if (w[i].text === 'for') { let j = i + 1; while (w[j] && w[j].text !== 'in') j++; for (const n of patternNames(w.slice(i + 1, j))) if (w[j + 1]?.text === 'mut') names.delete(n); }
    }
    // Functions such as `{ r => r.id == 1 }` have their own names.
    const inner = w.flatMap((t, i) => { if (t.text !== '{' || t.kind !== 'punct' || !opensFunction(file, t.start)) return []; let j = i + 1; while (w[j].text !== '=>') j++; return [{ from: t.start, to: this.close(file, t.start), names: patternNames(w.slice(i + 1, j)) }]; });
    for (const n of names) {
      let lost = null, used = false;
      for (let i = 0; i < w.length && !used; i++) {
        if (inner.some((f) => w[i].start > f.from && w[i].start < f.to && f.names.includes(n))) continue;
        if (w[i].text !== n || !isName(w, i)) continue;
        if (w[i - 1]?.text === 'let' || (w[i - 1]?.text === '(' && w[i + 1]?.text === ')' && w[i - 3]?.text === '.' && (w[i - 4]?.text === 'is'))) continue;
        let k = i + 1, method = null;
        for (;;) {
          if (w[k]?.text === '[') { const e = this.close(file, w[k].start); while (w[k] && w[k].start < e) k++; continue; }
          if (w[k]?.text === '.' && w[k + 1]?.kind === 'name') { if (['(', '{'].includes(w[k + 2]?.text)) { method = w[k + 1].text; break; } k += 2; continue; }
          break;
        }
        if (k > i + 1 && !method && /^[-+*/%]?=$/.test(w[k]?.text ?? '')) lost ??= { t: w[i], path: file.text.slice(w[i].end, w[k].start).trim() };
        else if (method && CHANGES.has(method)) lost ??= { t: w[i], path: file.text.slice(w[i].end, w[k].start).trim(), method };
        else used = true;
      }
      if (lost && !used) this.fail(file, lost.t.start, `\`${n}\` is a copy, so this changes nothing on the page`, `change the item in the state: \`for x in mut state.LIST { if x.id == ${n}.id { x${lost.path}${lost.method ? `.${lost.method}(...)` : ' = ...'} } }\`, or \`state.LIST[i]${lost.path}${lost.method ? `.${lost.method}(...)` : ' = ...'}\``);
    }
  }

  // ---- Components -------------------------------------------------------------------------

  component(o, file, p) {
    const x = { file, p, out: new Out(), handlers: new Out(), reads: new Set(), sizes: new Set(), n: 0 };
    o.glue(`priv fn flinch_draw_${p.name}(state: State`, file, p.at);
    for (const a of p.params) o.glue(', ', file, a.at).src(file, a.at, a.at + a.name.length).glue(': ', file, a.at).src(file, a.type.start, a.type.end);
    o.glue(`, mut ${V}: live.Page<FlinchPart>) {\n`, file, p.at);
    const top = o.later(file, p.at);
    o.add(x.out);
    const scope = { list: p.params.map((a) => ({ kind: 'param', names: [a.name] })), blocks: 0, loops: [], key: null };
    const inner = this.lets(x, p.lets, scope);
    const t = this.template(x, p.root, inner);
    p.shape = { template: t.id, slots: t.slots };
    this.components.get(p.name).shape = p.shape;
    top.text = [...x.reads].sort((a, b) => a - b).map((f) => `    ${V}.reads(${f})\n`).join('') + [...x.sizes].filter((f) => !x.reads.has(f)).map((f) => `    ${V}.reads_size(${f})\n`).join('');
    o.glue('}\n', file, p.end - 1).add(x.handlers);
  }

  /** Notes what a stretch of drawing code reads. Reads of one item go in front of it. */
  look(x, range, scope) {
    const known = new Set(scope.list.flatMap((s) => s.names)), put = [];
    for (const h of this.hits(x.file, range)) {
      for (const f of h.reads) x.reads.add(f);
      for (const f of h.size) x.sizes.add(f);
      if (h.itemWrite || h.writes.length) this.fail(x.file, h.at, 'showing the page can\'t change the state', 'change it in an event, such as onclick={state.count += 1}, or in a function that an event calls');
      if (!h.item) continue;
      if (h.closure || !h.item.simple || !h.item.names.every((n) => known.has(n) || this.isState(n))) { x.reads.add(h.item.field); continue; }
      const v = `flinch_i${x.n++}`;
      x.out.glue(`let ${v} = ${V}.item(${h.item.field}, `, x.file, h.item.start).src(x.file, h.item.start, h.item.end).glue(')\n', x.file, h.item.end);
      put.push({ start: h.item.start, end: h.item.end, text: v });
    }
    return (out = x.out) => { let from = range.start; for (const q of put) if (q.start >= from) { out.src(x.file, from, q.start).glue(q.text, x.file, q.start); from = q.end; } out.src(x.file, from, range.end); };
  }
  isState(n) { return n === 'state'; }

  lets(x, lets, scope) {
    let s = scope;
    for (const l of lets) {
      const write = this.look(x, l, s); write(); x.out.glue('\n', x.file, l.end);
      const w = words(x.file, l.start, l.end);
      if (w[1]?.text === 'mut') this.fail(x.file, w[1].start, '`let mut` isn\'t needed', 'write `let`');
      const eq = w.findIndex((t) => t.text === '='), names = eq > 0 ? patternNames(w.slice(1, eq)) : [];
      s = { ...s, list: [...s.list, { kind: 'let', names, range: l, w, eq }] };
    }
    return s;
  }

  template(x, el, scope) {
    const t = { id: this.templates.length, slots: 1 };
    this.templates.push(null);
    this.templates[t.id] = el.kind === 'words' ? el.text : el.kind === 'text' ? this.textSlot(x, el, scope, t) : this.element(x, el, scope, t, false);
    return t;
  }

  textSlot(x, n, scope, t) {
    const slot = t.slots++, write = this.look(x, n, scope);
    x.out.glue(`${V}.text(${slot}, `, x.file, n.start); write(); x.out.glue(')\n', x.file, n.end);
    return slot;
  }

  /** [tag, attributes, children, [slot, attribute]..., [site, event]...]: numbers among the children are slots. */
  element(x, el, scope, t, svg) {
    const { file } = x, fixed = {}, slots = [], sites = [], children = [], late = [];
    svg = (svg && el.tag !== 'foreignObject') || SVG.has(el.tag) && el.tag !== 'text' && el.tag !== 'use';
    for (const a of el.attrs) {
      if (a.kind === 'static') fixed[a.name] = a.value;
      else if (a.kind === 'bare') fixed[a.name] = '';
      else if (a.name.startsWith('on')) sites.push([this.handler(x, a, scope), a.name.slice(2)]);
      else late.push(a);
    }
    const set = (a) => { const slot = t.slots++, write = this.look(x, a, scope); slots.push([slot, a.name]); x.out.glue(`${V}.attr(${slot}, `, file, a.start); write(); x.out.glue(')\n', file, a.end); };
    const after = el.tag === 'select' ? late.filter((a) => a.name === 'value') : [];
    for (const a of late) if (!after.includes(a)) set(a);
    for (const c of flat(el.children)) {
      if (c.kind === 'words') children.push(c.text);
      else if (c.kind === 'element') children.push(this.element(x, c, scope, t, svg));
      else if (c.kind === 'text') children.push(this.textSlot(x, c, scope, t));
      else {
        const slot = t.slots++;
        children.push(-slot);
        x.out.glue(`${V}.begin(${slot})\n`, file, c.start);
        this.nodes(x, [c], { ...scope, loops: [], key: null, loop: null }, svg);
        x.out.glue(`${V}.end()\n`, file, c.end);
      }
    }
    for (const a of after) set(a);
    const json = [svg ? 'svg:' + el.tag : el.tag, fixed, children];
    if (slots.length || sites.length) json.push(slots); if (sites.length) json.push(sites);
    return json;
  }

  // ---- What a region holds ----------------------------------------------------------------

  nodes(x, list, scope, svg) {
    const { file } = x;
    list = flat(list);
    // Side by side in a loop, one key counts for all.
    const keyed = list.find((n) => n.key);
    let key = scope.key;
    if (scope.loop) {
      const base = scope.key ?? '0', v = `flinch_k${x.n++}`;
      if (keyed) { const write = this.look(x, keyed.key, scope); x.out.glue(`let ${v} = live.key(${base}, `, file, keyed.key.start); write(); x.out.glue(')\n', file, keyed.key.end); key = v; }
      else if (list.some((n) => n.kind === 'element' || n.kind === 'use')) {
        if (!scope.loop.range && !scope.loop.keyed) { const n = list.find((n) => n.kind === 'element' || n.kind === 'use'); this.fail(file, n.start, `<${n.tag}> is repeated and has no key`, `add key={...} with something that is different for each one and stays the same, such as <${n.tag} key={${scope.loop.name}.id}>`); }
        x.out.glue(`let ${v} = live.key(${base}, ${scope.loop.count})\n`, file, scope.loop.at); key = v;
      }
    } else if (keyed && keyed.key) { const v = `flinch_k${x.n++}`, write = this.look(x, keyed.key, scope); x.out.glue(`let ${v} = live.key(${scope.key ?? '0'}, `, file, keyed.key.start); write(); x.out.glue(')\n', file, keyed.key.end); key = v; }
    for (const n of list) {
      const site = `0x${((BigInt(++this.sites) * 0x9e3779b97f4a7c15n) & 0xffffffffffffffffn).toString(16)}`, k = key ? `${key} ^ ${site}` : site;
      if (n.kind === 'use') this.use(x, n, k, scope);
      else if (n.kind === 'element' || n.kind === 'text' || n.kind === 'words') {
        const turns = [0, 1, 2].map((i) => scope.loops[i]?.count ?? '0');
        x.out.glue(`${V}.enter(${k}, `, file, n.start);
        const size = x.out.later(file, n.start);
        x.out.glue(`, [${turns.join(', ')}])\n`, file, n.start);
        const t = svg && n.kind === 'element' ? this.inSvg(x, n, scope) : this.template(x, n, { ...scope, blocks: scope.blocks + 1, loops: [], key: null, loop: null });
        size.text = `${t.id}, ${t.slots}`;
        x.out.glue(`${V}.leave()\n`, file, n.end);
      } else if (n.kind === 'if') {
        const writes = n.branches.map((b) => this.look(x, b.cond, scope));
        n.branches.forEach((b, i) => {
          x.out.glue(i ? ' else if ' : 'if ', file, b.cond.start); writes[i](); x.out.glue(' {\n', file, b.cond.end);
          this.body(x, b.body, { ...scope, list: [...scope.list, { kind: 'if', names: isNames(file, b.cond), cond: b.cond }], key, loop: scope.loop && { ...scope.loop, keyed: scope.loop.keyed || !!keyed } }, svg);
          x.out.glue('}', file, b.body.end - 1);
        });
        if (n.other) { x.out.glue(' else {\n', file, n.other.end - 1); this.body(x, n.other, { ...scope, key }, svg); x.out.glue('}', file, n.other.end - 1); }
        x.out.glue('\n', file, n.end);
      } else if (n.kind === 'match') {
        const write = this.look(x, n.subject, scope);
        x.out.glue('match ', file, n.start); write(); x.out.glue(' {\n', file, n.subject.end);
        for (const a of n.arms) {
          const w = words(file, a.pat.start, a.pat.end), g = w.findIndex((t) => t.text === 'if');
          x.out.src(file, a.pat.start, a.pat.end).glue(' => {\n', file, a.pat.end);
          this.body(x, a.body, { ...scope, list: [...scope.list, { kind: 'arm', names: patternNames(g < 0 ? w : w.slice(0, g)), subject: n.subject, pat: a.pat }], key }, svg);
          x.out.glue('}\n', file, a.body.end - 1);
        }
        x.out.glue('}\n', file, n.end - 1);
      } else if (n.kind === 'for') this.loop(x, n, { ...scope, key }, svg);
    }
  }
  inSvg(x, n, scope) { const t = { id: this.templates.length, slots: 1 }; this.templates.push(null); this.templates[t.id] = this.element(x, n, { ...scope, blocks: scope.blocks + 1, loops: [], key: null, loop: null }, t, true); return t; }

  body(x, b, scope, svg) { this.nodes(x, b.nodes, this.lets(x, b.lets, scope), svg); }

  loop(x, n, scope, svg) {
    const { file } = x;
    if (scope.loops.length === LOOPS) this.fail(file, n.start, `more than ${LOOPS} loops in one another`, 'put an element or a component around the inner ones');
    const count = `flinch_n${x.n++}`, src = words(file, n.src.start, n.src.end), names = patternNames(words(file, n.pat.start, n.pat.end));
    if (src[0]?.text === 'mut' || src[0]?.text === 'move') this.fail(file, src[0].start, 'showing a list doesn\'t change it', `delete \`${src[0].text}\``);
    const write = this.look(x, n.src, scope);
    x.out.glue(`let ${count}: u32 = 0\nfor `, file, n.start).src(file, n.pat.start, n.pat.end).glue('in ', file, n.src.start); write(); x.out.glue(' {\n', file, n.src.end);
    const loop = { count, at: n.start, name: names[0] ?? 'item', range: src.some((t) => t.text === '..' || t.text === '..='), keyed: false };
    this.body(x, n.body, { ...scope, list: [...scope.list, { kind: 'for', names, n, turn: scope.blocks * LOOPS + scope.loops.length }], loops: [...scope.loops, loop], loop }, svg);
    x.out.glue(`${count} += 1\n}\n`, file, n.end - 1);
  }

  /** <Row todo={todo} /> */
  use(x, n, key, scope) {
    const { file } = x, c = this.components.get(n.tag);
    if (!c) this.fail(file, n.start, `there is no component ${n.tag}`, `write \`component ${n.tag}(...) { ... }\`${this.components.size ? `; there are ${[...this.components.keys()].join(', ')}` : ''}`);
    const takes = c.params.map((p) => `${p.name}: ${c.file.text.slice(p.type.start, p.type.end)}`).join(', ');
    for (const a of n.attrs) if (!c.params.some((p) => p.name === a.name)) this.fail(file, a.at, `${n.tag} has no value called ${a.name}`, EVENTS.includes(a.name) ? 'put the event on an element inside the component' : takes ? `it takes ${takes}` : 'it takes none');
    const missing = c.params.filter((p) => !n.attrs.some((a) => a.name === p.name));
    if (missing.length) this.fail(file, n.start, `<${n.tag}> is missing ${missing.map((p) => p.name).join(', ')}`, `write <${n.tag} ${c.params.map((p) => `${p.name}={...}`).join(' ')} />; it takes ${takes}`);
    if (!c.params.length) { x.out.glue(`${V}.show(${key}, FlinchPart.${n.tag})\n`, file, n.start); return; }
    const values = c.params.map((p) => { const a = n.attrs.find((b) => b.name === p.name); return { p, a, write: a.kind === 'code' ? this.look(x, a, scope) : () => x.out.glue(a.kind === 'bare' ? 'true' : JSON.stringify(a.value).replace(/\$/g, '$$$$'), file, a.at) }; });
    x.out.glue(`${V}.show(${key}, FlinchPart.${n.tag} { `, file, n.start);
    values.forEach(({ p, a, write }, i) => {
      const w = a.kind === 'code' ? words(file, a.start, a.end) : [], own = a.kind === 'static' || (w[0]?.kind === 'name' && !['if', 'match'].includes(w[0].text)) || w[0]?.kind === 'string';
      x.out.glue(`${i ? ', ' : ''}${p.name}: ${own ? 'live.own(' : ''}`, file, a.start ?? a.at); write(); x.out.glue(own ? ')' : '', file, a.end ?? a.at);
    });
    x.out.glue(' })\n', file, n.end);
  }

  // ---- Events -----------------------------------------------------------------------------

  /** The code of an event becomes a function. It finds again the values that the code around it had. */
  handler(x, a, scope) {
    const { file, p } = x, site = this.handlerCount = (this.handlerCount ?? 0) + 1, o = x.handlers;
    this.events.add(a.name.slice(2));
    this.refuseLostChanges(file, a, scope.list.flatMap((s) => s.names));
    const code = new Out(), set = this.changes(file, a, code);
    const need = new Set(freeNames(words(file, a.start, a.end))), steps = [];
    for (const s of [...scope.list].reverse()) {
      if (s.kind === 'param' || !s.names.some((n) => need.has(n))) continue;
      const names = s.names.filter((n) => need.has(n));
      for (const n of s.names) need.delete(n);
      steps.unshift({ s, names });
      const more = s.kind === 'let' ? [s.range] : s.kind === 'for' ? [s.n.src] : s.kind === 'if' ? [s.cond] : [s.subject, s.pat];
      for (const r of more) for (const n of freeNames(words(file, r.start, r.end))) if (!s.names.includes(n) || s.kind === 'let') need.add(n);
    }
    const used = p.params.filter((q) => need.has(q.name)), many = this.components.size > 1;
    o.glue(`priv fn flinch_on_${site}(mut state: State, flinch_part: FlinchPart, flinch_turns: [u32], move event: live.Event, mut ${V}: live.Page<FlinchPart>) {\n`, file, a.start);
    if (used.length) {
      const some = `.${p.name} { ${used.map((q) => `${q.name}`).join(', ')}${used.length < p.params.length ? ', ..' : ''} }`, own = used.map((q) => `live.own(${q.name})`);
      o.glue(`let ${tuple(used.map((q) => q.name))} = match flinch_part { ${some} => ${tuple(own)}${many ? ', _ => return' : ''} }\n`, file, a.start);
    }
    for (const { s, names } of steps) {
      const own = tuple(names.map((n) => `live.own(${n})`));
      if (s.kind === 'let') {
        const at = s.w[s.eq], value = s.w[s.eq + 1];
        if (names.length === s.names.length && names.length === 1 && s.w[2].text !== ':') o.glue(`let ${names[0]} = live.own(`, file, s.range.start).src(file, value.start, s.range.end).glue(')\n', file, s.range.end);
        else o.src(file, s.range.start, at.end).glue(' ', file, at.end).src(file, value.start, s.range.end).glue('\n', file, s.range.end);
      } else if (s.kind === 'for') o.glue(`let flinch_c${s.turn}: u32 = 0\nlet ${tuple(names)} = for `, file, s.n.start).src(file, s.n.pat.start, s.n.pat.end).glue('in ', file, s.n.src.start).src(file, s.n.src.start, s.n.src.end).glue(` { if flinch_c${s.turn} == flinch_turns[${s.turn}] { break ${own} }; flinch_c${s.turn} += 1 } else { return }\n`, file, s.n.src.end);
      else if (s.kind === 'if') o.glue(`let ${tuple(names)} = if `, file, s.cond.start).src(file, s.cond.start, s.cond.end).glue(` { ${own} } else { return }\n`, file, s.cond.end);
      else o.glue(`let ${tuple(names)} = match `, file, s.subject.start).src(file, s.subject.start, s.subject.end).glue(' { ', file, s.subject.end).src(file, s.pat.start, s.pat.end).glue(` => ${own}, _ => return }\n`, file, s.pat.end);
    }
    for (const f of set) o.glue(`${V}.changed(${f})\n`, file, a.start);
    o.add(code).glue('\n}\n', file, a.end);
    return site;
  }

  // ---- The part that is the same for every app --------------------------------------------

  shell(state) {
    const list = [...this.components.values()];
    const calls = [];
    for (let i = 1; i <= (this.handlerCount ?? 0); i++) calls.push(`        ${i} => flinch_on_${i}(mut state, part, turns, move event, mut ${V})\n`);
    return `/// Written by the Flinch compiler. What the browser calls, and which code each call reaches.
namespace app
${state ? '' : 'pub struct State {}\npriv fn flinch_first() -> State { State {} }\n'}
@derive(Eq)
pub enum FlinchPart {
${list.map((c) => `    ${c.name}${c.params.length ? ` { ${c.params.map((p) => `${p.name}: ${c.file.text.slice(p.type.start, p.type.end)}`).join(', ')} }` : ''},`).join('\n')}
}

impl live.Component for FlinchPart {
    fn shape(k: FlinchPart) -> live.Shape {
        match k {
${list.map((c) => `            .${c.name}${c.params.length ? ' { .. }' : ''} => .{ template: ${c.shape.template}, slots: ${c.shape.slots} }`).join('\n')}
        }
    }
}

priv fn flinch_draw(state: State, part: FlinchPart, mut ${V}: live.Page<FlinchPart>) {
    match part {
${list.map((c) => `        .${c.name}${c.params.length ? ` { ${c.params.map((p) => p.name).join(', ')} }` : ''} => flinch_draw_${c.name}(state, ${c.params.map((p) => p.name + ', ').join('')}mut ${V})`).join('\n')}
    }
}

priv fn flinch_on(site: u32, mut state: State, part: FlinchPart, turns: [u32], move event: live.Event, mut ${V}: live.Page<FlinchPart>) {
    match site {
${calls.join('')}        _ => {}
    }
}

priv fn flinch_told(which: u32, text: str, mut state: State, mut ${V}: live.Page<FlinchPart>) {
    match which {
${this.messages.map((m, i) => `        ${i} => flinch_told_${m.name}(mut state, text, mut ${V})\n`).join('')}        _ => {}
    }
}

pub struct FlinchApp { page: live.Page<FlinchPart>, state: State }

priv fn FlinchApp.flush(mut a: FlinchApp) {
    a.page.flush(a.state, |s: State, p: FlinchPart, mut ${V}: live.Page<FlinchPart>| { flinch_draw(s, p, mut ${V}) })
}

pub fn root() -> u32 { 1 }

@export("flinch_new")
pub fn flinch_new() -> u64 {
    let page = live.Page.new<FlinchPart>(${this.fields.length})
    page.open(.App)
    let a = FlinchApp { page: move page, state: flinch_first() }
    a.flush()
    std.hot.box_new<FlinchApp>(move a)
}

@export("flinch_free")
pub fn flinch_free(app: u64) { std.hot.box_drop<FlinchApp>(app) }

/// An event at the node whose first slot is \`first\`. \`touched\` is the slot that the browser itself
/// changed, plus one. \`flags\`: checked 1, shift 2, ctrl 4, alt 8, meta 16.
@export("flinch_event")
pub fn flinch_event(app: u64, first: u32, site: u32, touched: u32, value: [u8], key: [u8], flags: u32) {
    let a = std.hot.box_take<FlinchApp>(app)
    if touched > 0 { a.page.touched(touched - 1) }
    if site > 0 {
        if a.page.spot(first) is .Some(spot) {
            let event = live.Event {
                value: (std.text.from_utf8_slice(value) ?? "").clone(), key: (std.text.from_utf8_slice(key) ?? "").clone(),
                checked: flags & 1 != 0, shift: flags & 2 != 0, ctrl: flags & 4 != 0, alt: flags & 8 != 0, meta: flags & 16 != 0,
            }
            flinch_on(site, mut a.state, spot.kind, spot.turns, move event, mut a.page)
        }
    }
    a.flush()
    std.hot.box_put<FlinchApp>(app, move a)
}

@export("flinch_tell")
pub fn flinch_tell(app: u64, which: u32, text: [u8]) {
    let a = std.hot.box_take<FlinchApp>(app)
    flinch_told(which, std.text.from_utf8_slice(text) ?? "", mut a.state, mut a.page)
    a.flush()
    std.hot.box_put<FlinchApp>(app, move a)
}

@export("flinch_pending")
pub fn flinch_pending(app: u64, mut sizes: [u32]) {
    let a = std.hot.box_take<FlinchApp>(app)
    a.page.pending(mut sizes)
    std.hot.box_put<FlinchApp>(app, move a)
}

@export("flinch_take")
pub fn flinch_take(app: u64, mut ops: [u32], mut text: [u8]) {
    let a = std.hot.box_take<FlinchApp>(app)
    a.page.take(mut ops, mut text)
    std.hot.box_put<FlinchApp>(app, move a)
}
`;
  }
}

import { closing as closingOf } from './lex.mjs';
const tuple = (l) => (l.length === 1 ? l[0] : `(${l.join(', ')})`);
const isName = (w, i) => w[i].kind === 'name' && w[i - 1]?.text !== '.' && !KEYWORDS.has(w[i].text);
/** Names that a piece of code takes from around it (and some that it makes itself, which does no harm). */
const freeNames = (w) => w.filter((t, i) => isName(w, i)).map((t) => t.text);
/** Names that a pattern gives values to. */
function patternNames(w) { return w.filter((t, i) => isName(w, i) && /^[a-z_]/.test(t.text) && t.text !== '_' && w[i + 1]?.text !== ':' && w[i + 1]?.text !== '(').map((t) => t.text); }
/** Names from the `is` patterns of a condition. */
function isNames(file, r) {
  const w = words(file, r.start, r.end), out = [];
  for (let i = 0; i < w.length; i++) if (w[i].text === 'is' && w[i].kind === 'name') { let j = i + 1, d = 0; while (w[j] && !(d === 0 && (w[j].text === '&&' || w[j].text === '||' || w[j].text === ')'))) { if ('([{'.includes(w[j].text)) d++; if (')]}'.includes(w[j].text)) d--; j++; } out.push(...patternNames(w.slice(i + 1, j))); }
  return out;
}
