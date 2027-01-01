// Turns parsed .flinch files into Blood code, the HTML pieces the host starts from, and one style sheet.
// It writes every read and every change of the state itself, so an app can't forget one.
import { FlinchError, tokenAt, tokens, words, wrapHeads, opensFunction } from './lex.mjs';
import { flat, EVENTS } from './parse.mjs';

const V = 'flinch_v', LOG = 'flinch_log', OWNS = 'flinch_owns', LOOPS = 3;
const KEYWORDS = new Set('if else for in match is let mut move true false return break continue loop while fn pub priv struct enum and or not as'.split(' '));
// Methods that only look. Any other method called on the state in an event counts as a change.
const LOOKS = new Set(('len is_empty contains get get_view get_cloned clone to_owned starts_with ends_with find find_from trim split lines filter map any all count sum fold iter iter_view view_of items_view keys_view entries lookup is_some is_none index_of join slice first last byte chars min max upper lower to_vec to_str to_u8 to_u16 to_u32 to_u64 to_i32 to_i64 to_f64 unwrap_or for_each cmp floor ceil round abs sorted find_index map_or and_then ok_or unwrap_or_else binary_search binary_search_by partition_point rfind repeat clamp values values_view trim_start trim_end strip_prefix strip_suffix saturating_add saturating_sub saturating_mul checked_add checked_sub checked_mul checked_div wrapping_add wrapping_sub wrapping_mul rem_euclid').split(' '));
const SVG = new Set('svg g path circle ellipse rect line polyline polygon text tspan defs linearGradient radialGradient stop clipPath mask use symbol marker pattern'.split(' '));

// Methods that a list's code may call on what's around it and still be cheap to run for each row.
const CHEAP = /^(len|is_empty|is_some|is_none|to_[uif]\d+|contains|starts_with|ends_with)$/;
// Types whose values can be told apart by a number: `state.chosen == .Some(row.id)` then runs two rows.
const PICKS = /^(Option\s*<\s*)?(u8|u16|u32|u64|i32|i64|str)(\s*>)?$/;
const CHANGES = new Set('push clear retain sort sort_by sort_by_key reverse insert try_remove remove swap truncate pop try_pop'.split(' '));

/** Text that remembers where it came from. */
class Out {
  constructor() { this.parts = []; }
  glue(text, file, at) { this.parts.push({ text, file, at }); return this; }
  src(file, start, end) {
    // Parentheses that Blood needs and the file doesn't have.
    const before = (m, rank) => [...(m ?? [])].filter(([at]) => at >= start && at < end).map(([at, text]) => [at, text, rank]), after = (m) => [...(m ?? [])].filter(([at]) => at > start && at <= end).map(([at, text]) => [at, text, 0]);
    const cuts = [...after(file.after), ...after(file.noteAfter), ...before(file.noteBefore, 1), ...before(file.before, 2)].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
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
  constructor(files) { this.files = files; this.fields = []; this.fns = new Map(); this.changers = new Set(); this.components = new Map(); this.templates = []; this.events = new Set(); this.sites = 0; this.messages = []; this.css = ''; this.errors = []; this.parts = []; this.picks = new Set(); this.types = []; this.structs = new Set(); this.names = []; this.asked = new Set(); }
  fail(file, at, message, fix) { throw new FlinchError(file, at, message, fix); }
  attempt(f) { try { return f(); } catch (e) { if (!(e instanceof FlinchError)) throw e; this.errors.push(e); } }

  run() {
    let state = null;
    for (const file of this.files) for (const p of file.parts) {
      if (p.kind === 'state') { if (state) this.errors.push(new FlinchError(file, p.start, 'there are two `state` blocks', 'keep one, with all the fields')); state = { ...p, file }; this.fields = p.fields.map((f) => f.name); this.types = p.fields.map((f) => file.text.slice(f.type.start, f.type.end).trim()); }
      if (p.kind === 'component') { const old = this.components.get(p.name); if (old) this.errors.push(new FlinchError(file, p.at, `there are two components called ${p.name}`, 'rename one')); this.components.set(p.name, { ...p, file }); }
      if (p.kind === 'style') this.css += p.css.trim() + '\n';
      if (p.kind === 'on') { if (this.messages.some((m) => m.name === p.name)) this.errors.push(new FlinchError(file, p.at, `there are two \`on ${p.name}\``, 'keep one')); this.messages.push({ name: p.name, text: !!p.param }); }
      if (p.kind === 'blood') this.attempt(() => this.findFunctions(file, p));
    }
    for (const file of this.files) for (const m of file.text.matchAll(/\bstruct\s+(\w+)/g)) this.structs.add(m[1]);
    // Every place that changes the state notes it, in the functions too.
    if (!this.errors.length) for (const f of this.fns.values()) if (f.param.mut) this.attempt(() => this.note(f.file, f.body, f.param.name));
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
    return { blood: [...out.map((o, i) => ({ name: this.files[i].name.replace(/\W+/g, '_') + '.blood', ...o.finish() })), { name: 'flinch_shell.blood', ...glue.finish() }], templates: this.templates, names: this.names, css: this.css, events: [...this.events], messages: this.messages };
  }

  // ---- Plain Blood ------------------------------------------------------------------------

  part(o, file, p) {
    if (p.kind === 'blood') return this.plain(o, file, p);
    if (p.kind === 'component') return this.component(o, file, p);
    if (p.kind === 'on') {
      this.refuseOwn(file, p.body);
      this.note(file, p.body);
      o.glue(`priv fn flinch_told_${p.name}(mut state: State, ${p.param ? p.param.name : '_text'}: str) {\n`, file, p.at).src(file, p.body.start, p.body.end).glue('\n}\n', file, p.end - 1);
      return;
    }
    if (p.kind === 'state') {
      o.glue('pub struct State {\n', file, p.start);
      for (const f of p.fields) o.glue('    ', file, f.at).src(file, f.at, f.at + f.name.length).glue(': ', file, f.at).src(file, f.type.start, f.type.end).glue('\n', file, f.type.end);
      o.glue(`    ${LOG}: live.Changes = live.Changes.new()\n${[...this.components.values()].some((c) => c.own) ? `    ${OWNS}: live.Owners<FlinchOwn> = live.Owners.new<FlinchOwn>()\n    ${OWNS}_changed: Vec<u32> = []\n` : ''}}\npriv fn flinch_first() -> State {\n    State {\n`, file, p.start);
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
      if (body) this.refuseOwn(file, body, w.slice(j, k));
      if (body && params.length) this.refuseLostChanges(file, body);
      if (body && params.length) this.fns.set(name, { file, param: params[0], body, uses: null });
    }
  }
  /** Only a component has its `own` state. A function gets what it needs from it. */
  refuseOwn(file, body, head = []) {
    const w = words(file, body.start, body.end);
    if (head.some((t) => t.text === 'own') || w.some((t, i) => t.text === 'own' && w[i - 1]?.text === 'let')) return;
    const i = w.findIndex((t, i) => t.text === 'own' && isName(w, i) && w[i + 1]?.text === '.'), f = w[i + 2]?.text;
    if (i >= 0) this.fail(file, w[i].start, 'only a component can use its `own` state', `give the function what it needs: \`${f}: Type\`, called with \`own.${f}\`, or \`mut ${f}: Type\` to change it, called with \`mut own.${f}\``);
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
  hits(file, range, name = 'state', inFunction = false, own = null) {
    wrapHeads(file, range.start, range.end);
    const fields = own ? own.names : this.fields, types = own ? own.types : this.types;
    const w = words(file, range.start, range.end), out = [], all = fields.map((_, i) => i);
    for (let i = 0; i < w.length; i++) {
      if (w[i].text !== name || w[i].kind !== 'name' || w[i - 1]?.text === '.') continue;
      const changes = w[i - 1]?.text === 'mut';
      if (w[i + 1]?.text !== '.') {
        if (w[i + 1]?.text === ':' ) continue;
        if (own) this.fail(file, w[i].start, '`own` isn\'t a value by itself', `use its fields one by one, such as own.${fields[0]}; a function can take one, or change it with \`mut own.${fields[0]}\``);
        if (w[i + 1]?.text === '=') this.fail(file, w[i].start, 'the state can\'t be replaced as a whole', `change its fields one by one${this.fields.length ? `, such as ${name}.${this.fields[0]} = ...` : ''}`);
        let k = i - 1, d = 0;
        for (; k >= 0; k--) { if (')]}'.includes(w[k].text)) d++; else if ('([{'.includes(w[k].text)) { if (d === 0) break; d--; } }
        let callee = '';
        if (w[k]?.text === '(') { let q = k - 1; while (w[q]?.kind === 'name') { callee = w[q].text + callee; if (w[q - 1]?.text !== '.') break; callee = '.' + callee; q -= 2; } }
        const known = this.fns.has(callee), uses = known ? this.usesOf(callee) : { reads: all, writes: all };
        out.push({ at: w[i].start, reads: [...uses.reads], writes: changes ? [...uses.writes] : [], size: [], noted: known });
        continue;
      }
      const f = w[i + 2], n = fields.indexOf(f?.text);
      if (n < 0) {
        if (own) this.fail(file, f?.start ?? w[i].start, `${own.of} has no \`own.${f?.text}\``, `it has ${fields.join(', ')}; add a line for \`${f?.text}\` to its \`own { ... }\``);
        const method = `State.${f?.text}`;
        if (this.fns.has(method)) { const u = this.usesOf(method); out.push({ at: w[i].start, reads: [...u.reads], writes: this.fns.get(method).param.mut ? [...u.writes] : [], size: [], noted: true }); continue; }
        if (name === 'state' || this.fields.length) this.fail(file, f?.start ?? w[i].start, `the state has no \`${f?.text}\``, this.fields.length ? `it has ${this.fields.join(', ')}; add a line for \`${f?.text}\` to \`state { ... }\`` : 'add `state { ... }` with a line for it');
        continue;
      }
      let k = i + 3, item = null;
      if (w[k]?.text === '[' && /^(Vec\s*<|\[)/.test(types[n] ?? '')) {
        const e = this.close(file, w[k].start), inside = words(file, w[k].end, e - 1);
        if (!inside.some((t) => t.text === '..' || t.text === '..=')) item = { start: w[k].end, end: e - 1, names: inside.filter((t, q) => t.kind === 'name' && inside[q - 1]?.text !== '.' && !KEYWORDS.has(t.text)).map((t) => t.text), simple: inside.every((t) => (t.kind === 'name' && t.text !== 'mut') || t.kind === 'number' || /^[.+\-*/%()]$/.test(t.text)) };
      }
      const from = k, path = this.path(file, w, k), { method, set } = path;
      k = path.k;
      // `state.rows[2] = ...`: another item in its place.
      let q = from; if (item) while (w[q] && w[q].start <= item.end) q++;
      const short = q === k;
      const writes = changes || path.writes;
      const size = !item && (method === 'len' || method === 'is_empty') && k === i + 3;
      out.push({ at: w[i].start, reads: size || item ? [] : [n], size: size ? [n] : [], item: item && { ...item, field: n }, writes: writes && !item ? [n] : [], itemWrite: writes && !!item, replaced: item && set && short && this.structs.has(itemType(types[n])), loop: changes && w[i - 2]?.text === 'in' && k === i + 3 && w[k]?.text === '{' ? w[k] : null, closure: w.slice(0, i).some((t) => t.text === '=>' || t.text === '|') });
    }
    // In a function, one item counts as the whole list.
    if (inFunction) for (const h of out) if (h.item) { h.reads = [h.item.field]; if (h.itemWrite) h.writes = [h.item.field]; }
    return out;
  }

  /** Follows what stands after a name, `.done` or `[2].tags`, up to a method or a change. */
  path(file, w, k) {
    let method = null;
    for (;;) {
      if (w[k]?.text === '[') { const e = this.close(file, w[k].start); while (w[k] && w[k].start < e) k++; continue; }
      if (w[k]?.text === '.' && w[k + 1]?.kind === 'name') { if (w[k + 2]?.text === '(' || (w[k + 2]?.text === '{' && opensFunction(file, w[k + 2].start))) { method = w[k + 1].text; break; } k += 2; continue; }
      if (w[k]?.text === '.' && w[k + 1]?.kind === 'number') { k += 2; continue; }
      break;
    }
    const set = !method && (/^([-+*/%]?=)$/.test(w[k]?.text ?? '') || (/^[|&^]$|^<<$|^>>$/.test(w[k]?.text ?? '') && w[k + 1]?.text === '=' && w[k + 1].start === w[k].end));
    return { k, method, set, writes: set || (method !== null && (!LOOKS.has(method) || this.changers.has(method))) };
  }

  /**
   * Writes a note into the code wherever it changes the state: which field, or which item of a list.
   * The note stands in front of the statement with the change, so it's made whenever the change is.
   * It may be made without a change, and then a row runs for nothing.
   */
  note(file, range, name = 'state', own = null) {
    const w = words(file, range.start, range.end), blocks = blocksOf(file, w, range);
    file.noteBefore ??= new Map(); file.noteAfter ??= new Map();
    const put = (map, at, text) => { if (!(map.get(at) ?? '').includes(text)) map.set(at, (map.get(at) ?? '') + text); };
    const block = (at, within = range) => blocks.filter((b) => b.start <= at && at < b.end && b.start >= within.start).reduce((a, b) => (b.start > a.start ? b : a), within);
    const place = (at, within) => statementAt(file, block(at, within), at);
    const all = (field, at) => put(file.noteBefore, place(at), own ? ` state.${OWNS}_changed.push(${field})\n` : ` ${name}.${LOG}.all(${field})\n`);
    if (own) { for (const h of this.hits(file, range, name, true, own)) for (const f of h.writes) all(f, h.at); return; }
    for (const h of this.hits(file, range, name)) {
      if (h.noted) continue;
      if (h.itemWrite) {
        if (!h.item.simple || blocks.functions.some((f) => f.start < h.at && h.at < f.end)) { all(h.item.field, h.at); continue; }
        put(file.noteBefore, h.item.start, `${name}.${LOG}.${h.replaced ? 'replaced' : 'item'}(${h.item.field}, `); put(file.noteAfter, h.item.end, ')');
      } else if (h.loop && this.noteLoop(file, w, h, name, place, put, blocks)) continue;
      else for (const f of h.writes) all(f, h.at);
    }
  }

  /** `for x in mut state.rows { ... }`: counts the turns, and notes the ones that change their item. */
  noteLoop(file, w, h, name, place, put, blocks) {
    let i = w.findIndex((t) => t.start === h.at);
    const field = h.writes[0], body = { start: h.loop.end, end: this.close(file, h.loop.start) - 1 };
    if (w[i - 4]?.text !== 'for' || w[i - 3].kind !== 'name' || !/^(Vec\s*<|\[)/.test(this.types[field]) || blocks.functions.some((f) => f.start < h.at && h.at < f.end)) return false;
    if (w.find((t) => t.start > body.end)?.text === 'else') return false;
    const n = this.noted = (this.noted ?? 0) + 1, item = w[i - 3].text, names = new Set([item]), notes = [];
    for (i = w.findIndex((t) => t.start >= body.start); w[i] && w[i].start < body.end; i++) {
      if (!names.has(w[i].text) || !isName(w, i)) continue;
      const p = this.path(file, w, i + 1);
      // A loop over a list in the item: what changes there changes the item.
      if (w[i - 1]?.text === 'mut' && w[i - 2]?.text === 'in' && w[i - 4]?.text === 'for' && !p.method && w[p.k]?.text === '{') { names.add(w[i - 3].text); continue; }
      if (w[i - 1]?.text === 'mut' || p.writes) notes.push([place(w[i].start, body), w[i].text === item && p.set && p.k === i + 1 && this.structs.has(itemType(this.types[field])) ? `let _ = ${name}.${LOG}.replaced` : `${name}.${LOG}.note`]);
    }
    put(file.noteBefore, w[w.findIndex((t) => t.start === h.at) - 4].start, `{ let flinch_t${n}: u64 = 0\n`);
    put(file.noteBefore, body.start, ` flinch_t${n} += 1\n`);
    for (const [at, call] of notes) put(file.noteBefore, at, ` ${call}(${field}, flinch_t${n} - 1)\n`);
    put(file.noteAfter, body.end + 1, ' }');
    return true;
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
      let lost = null, used = false, own = 0;
      for (let i = 0; i < w.length && !used; i++) {
        // `x.done = !x.done` looks at the copy only to change it.
        if (w[i].start < own) continue;
        if (inner.some((f) => w[i].start > f.from && w[i].start < f.to && f.names.includes(n))) continue;
        if (w[i].text !== n || !isName(w, i)) continue;
        if (w[i - 1]?.text === 'let' || (w[i - 1]?.text === '(' && w[i + 1]?.text === ')' && w[i - 3]?.text === '.' && (w[i - 4]?.text === 'is'))) continue;
        let k = i + 1, method = null;
        for (;;) {
          if (w[k]?.text === '[') { const e = this.close(file, w[k].start); while (w[k] && w[k].start < e) k++; continue; }
          if (w[k]?.text === '.' && w[k + 1]?.kind === 'name') { if (['(', '{'].includes(w[k + 2]?.text)) { method = w[k + 1].text; break; } k += 2; continue; }
          break;
        }
        if ((k > i + 1 || around.includes(n)) && !method && /^[-+*/%]?=$/.test(w[k]?.text ?? '')) { lost ??= { t: w[i], path: file.text.slice(w[i].end, w[k].start).trim() }; own = lineEnd(file, w[k].end, range.end); }
        else if (method && CHANGES.has(method)) lost ??= { t: w[i], path: file.text.slice(w[i].end, w[k].start).trim(), method };
        else used = true;
      }
      // `open = !open`: a value by itself, and not a part of an item.
      if (lost && !used && !lost.path && !lost.method && around.includes(n)) this.fail(file, lost.t.start, `\`${n}\` is a copy, so this changes nothing on the page`, `keep it in \`own { ${n}: Type = first value }\` on the component's first line, for each copy of the component, or in \`state { ... }\`, for all of them. Then change \`own.${n}\` or \`state.${n}\``);
      if (lost && !used) this.fail(file, lost.t.start, `\`${n}\` is a copy, so this changes nothing on the page`, `change the item in the state: \`for x in mut state.LIST { if x.id == ${n}.id { x${lost.path}${lost.method ? `.${lost.method}(...)` : ' = ...'} } }\`, or \`state.LIST[i]${lost.path}${lost.method ? `.${lost.method}(...)` : ' = ...'}\``);
    }
  }

  // ---- Components -------------------------------------------------------------------------

  component(o, file, p) {
    const x = { file, p, out: new Out(), handlers: new Out(), reads: new Set(), sizes: new Set(), lists: new Set(), owns: new Set(), n: 0 };
    if (p.own) this.own(o, x);
    o.glue(`priv fn flinch_draw_${p.name}(state: State${ownParam(p)}`, file, p.at);
    for (const a of p.params) o.glue(', ', file, a.at).src(file, a.at, a.at + a.name.length).glue(': ', file, a.at).src(file, a.type.start, a.type.end);
    o.glue(`, mut ${V}: live.Page<FlinchPart>) {\n`, file, p.at);
    const top = o.later(file, p.at);
    o.add(x.out);
    const scope = { list: p.params.map((a) => ({ kind: 'param', names: [a.name] })), blocks: 0, loops: [], key: null };
    const inner = this.lets(x, p.lets, scope);
    const t = this.template(x, p.root, inner);
    p.shape = { template: t.id, slots: t.slots };
    this.components.get(p.name).shape = p.shape;
    top.text = this.readsOf(x);
    o.glue('}\n', file, p.end - 1).add(x.handlers);
  }

  /** What each copy of a component has for itself: its type, and the function that makes its first values. */
  own(o, x) {
    const { file, p } = x, later = new Set(p.lets.flatMap((l) => { const w = words(file, l.start, l.end), eq = w.findIndex((t) => t.text === '='); return eq > 0 ? patternNames(w.slice(1, eq)) : []; }));
    p.own.names = p.own.fields.map((f) => f.name);
    p.own.types = p.own.fields.map((f) => file.text.slice(f.type.start, f.type.end).trim());
    p.own.of = p.name;
    o.glue(`pub struct FlinchOwn${p.name} {\n`, file, p.own.start);
    for (const f of p.own.fields) o.src(file, f.at, f.at + f.name.length).glue(': ', file, f.at).src(file, f.type.start, f.type.end).glue('\n', file, f.type.end);
    o.glue(`}\npriv fn flinch_own_${p.name}(state: State`, file, p.own.start);
    for (const a of p.params) o.glue(', ', file, a.at).src(file, a.at, a.at + a.name.length).glue(': ', file, a.at).src(file, a.type.start, a.type.end);
    o.glue(`) -> FlinchOwn${p.name} {\n    FlinchOwn${p.name} {\n`, file, p.own.start);
    for (const f of p.own.fields) {
      const w = words(file, f.value.start, f.value.end);
      for (let i = 0; i < w.length; i++) {
        if (!isName(w, i)) continue;
        if (w[i].text === 'own' && w[i + 1]?.text === '.') this.fail(file, w[i].start, 'a first value can\'t use the others', 'use the component\'s values, or `state`');
        if (later.has(w[i].text) && !p.params.some((q) => q.name === w[i].text)) this.fail(file, w[i].start, `\`${w[i].text}\` isn't there yet when a component starts`, 'use the component\'s values, or `state`, or call a function');
      }
      if (this.hits(file, f.value).some((h) => h.itemWrite || h.writes.length)) this.fail(file, f.value.start, 'a first value can\'t change the state', 'change it in an event');
      // A value of the component's, or a piece of the state, is copied.
      const copy = w[0].text === 'state' || p.params.some((q) => q.name === w[0].text);
      o.glue(`${f.name}: ${copy ? 'live.own(' : ''}`, file, f.at).src(file, f.value.start, f.value.end).glue(`${copy ? ')' : ''},\n`, file, f.value.end);
    }
    o.glue('    }\n}\n', file, p.own.end - 1);
  }
  /** What a stretch of a component's code does with the component's own state. */
  ownHits(x, range, names) {
    const { file, p } = x;
    if (p.own) return this.hits(file, range, 'own', true, p.own);
    const w = words(file, range.start, range.end), i = names.has('own') ? -1 : w.findIndex((t, i) => t.text === 'own' && isName(w, i) && w[i + 1]?.text === '.');
    if (i >= 0) this.fail(file, w[i].start, `${p.name} has no state of its own`, `write \`own { ${w[i + 2]?.text}: Type = first value }\` on the first line of ${p.name}. A component can't use another one's: what they share is in \`state\``);
    return [];
  }

  readsOf(x) {
    const of = (set, call) => [...set].sort((a, b) => a - b).map((f) => `    ${V}.${call}(${f})\n`).join('');
    return of(x.reads, 'reads') + of(x.lists, 'reads_list') + of(new Set([...x.sizes].filter((f) => !x.reads.has(f) && !x.lists.has(f))), 'reads_size') + [...x.owns].sort((a, b) => a - b).map((f) => `    ${V}.reads_own(own_at + ${f})\n`).join('');
  }

  // ---- Lists and rows ---------------------------------------------------------------------

  /**
   * The `let`s around a stretch of code that it needs, or null if it needs something that can't be
   * had again cheaply: a value of a loop, a pattern, or a `let` that does real work.
   */
  around(x, ranges, scope, own = []) {
    const need = new Set(ranges.flatMap((r) => freeNames(words(x.file, r.start, r.end)))), lets = [];
    for (const n of own) need.delete(n);
    let params = false;
    for (const s of [...scope.list].reverse()) {
      if (!s.names.some((n) => need.has(n))) continue;
      if (s.kind === 'param') { params = true; continue; }
      if (s.kind !== 'let' || !cheap(x.file, s.range)) return null;
      lets.unshift(s.range);
      for (const n of s.names) need.delete(n);
      for (const n of freeNames(words(x.file, s.range.start, s.range.end))) if (!s.names.includes(n)) need.add(n);
    }
    return { lets, params };
  }

  /** Writes a function that shows a list or a row by itself. */
  piece(x, n, scope, lets, row, fill) {
    const { file, p } = x, code = this.parts.length + 1, y = { ...x, out: new Out(), reads: new Set(), sizes: new Set(), lists: new Set(), owns: new Set() };
    const params = p.params.filter((q) => q.name !== row?.name), o = new Out();
    this.parts.push({ of: p, params, row });
    o.glue(`priv fn flinch_part_${code}(state: State, `, file, n.start);
    if (row) o.glue(`${row.name}: ${row.type}, ${row.count}: u32, `, file, n.start);
    if (p.own) o.glue(ownParam(p).slice(2) + ', ', file, n.start);
    for (const a of params) o.src(file, a.at, a.at + a.name.length).glue(': ', file, a.at).src(file, a.type.start, a.type.end).glue(', ', file, a.type.end);
    o.glue(`mut ${V}: live.Page<FlinchPart>) {\n`, file, n.start);
    if (row) o.glue(`    ${V}.reads_item(${row.field}, ${row.count})\n`, file, n.start);
    const top = o.later(file, n.start);
    o.add(y.out);
    this.lets(y, lets, { ...scope, list: scope.list.filter((s) => s.kind === 'param') });
    fill(y);
    top.text = this.readsOf(y);
    o.glue('}\n', file, n.end);
    x.handlers.add(o);
    return code;
  }

  /** Notes what a stretch of drawing code reads. Reads of one item go in front of it. */
  look(x, range, scope) {
    const known = new Set(scope.list.flatMap((s) => s.names)), put = [], hits = this.hits(x.file, range);
    for (const h of this.ownHits(x, range, known)) {
      if (h.writes.length) this.fail(x.file, h.at, 'showing the page can\'t change the state', 'change it in an event, such as onclick={own.open = true}');
      for (const f of [...h.reads, ...h.size]) x.owns.add(f);
    }
    for (const h of hits) {
      const same = this.sameAs(x.file, range, h, hits, known);
      if (same) { this.picks.add(h.reads[0]); x.out.glue(`${V}.reads_if(${h.reads[0]}, state.${this.fields[h.reads[0]]}, `, x.file, same.start).src(x.file, same.start, same.end).glue(')\n', x.file, same.end); continue; }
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
  /** In `state.chosen == .Some(row.id)`, the `.Some(row.id)`: something that isn't the same for every row. */
  sameAs(file, range, h, hits, known) {
    if (h.item || h.reads.length !== 1 || h.size.length || h.closure || !PICKS.test(this.types[h.reads[0]] ?? '')) return null;
    const w = words(file, range.start, range.end), i = w.findIndex((t) => t.start === h.at), stop = (t) => !t || ['&&', '||', ')', '(', '{', '}', ',', ';', '=', 'if', 'else', 'match', 'return'].includes(t.text), is = (t) => t?.text === '==' || t?.text === '!=';
    if (w[i].inText || w[i + 1]?.text !== '.' || w[i + 2]?.text !== this.fields[h.reads[0]]) return null;
    let from, to;
    if (stop(w[i - 1]) && is(w[i + 3])) { from = to = i + 4; while (w[to] && !['&&', '||', ')', '{', '}', ',', ';'].includes(w[to].text)) { if (w[to].text === '(') { const e = this.close(file, w[to].start); while (w[to + 1] && w[to + 1].start < e) to++; } to++; } }
    else if (is(w[i - 1]) && stop(w[i + 3])) { to = i - 1; from = to; while (w[from - 1] && (!stop(w[from - 1]) || w[from - 1].text === ')')) { from--; if (w[from].text === ')') { let d = 1; while (d && w[from - 1]) { from--; if (w[from].text === ')') d++; if (w[from].text === '(') d--; } } } }
    const x = w.slice(from, to), names = x.filter((t, q) => isName(x, q));
    if (!x.length || !names.length || !x.every((t) => !t.inText && (t.kind === 'name' || t.kind === 'number' || /^[.()]$/.test(t.text))) || !names.every((t) => known.has(t.text)) || file.text.slice(x[0].start, x[x.length - 1].end).includes('\n')) return null;
    return { start: x[0].start, end: x[x.length - 1].end };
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

  /** An attribute's place in the list that the host gets. */
  nameOf(name) { const i = this.names.indexOf(name); return i < 0 ? this.names.push(name) - 1 : i; }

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
    const set = (a) => { const slot = t.slots++, write = this.look(x, a, scope); slots.push([slot, a.name]); x.out.glue(`${V}.${a.name === 'class' ? 'class' : 'attr'}(${slot}, ${this.nameOf(a.name)}, `, file, a.start); write(); x.out.glue(')\n', file, a.end); };
    const after = el.tag === 'select' ? late.filter((a) => a.name === 'value') : [];
    for (const a of late) if (!after.includes(a)) set(a);
    for (const c of flat(el.children)) {
      if (c.kind === 'words') children.push(c.text);
      else if (c.kind === 'element') children.push(this.element(x, c, scope, t, svg));
      else if (c.kind === 'text') children.push(this.textSlot(x, c, scope, t));
      else {
        const slot = t.slots++;
        children.push(-slot);
        const inner = { ...scope, loops: [], key: null, loop: null }, own = hasLoop(c) ? this.around(x, codeIn(c), scope) : null;
        if (own) x.out.glue(`${V}.list(${slot}, ${this.piece(x, c, scope, own.lets, null, (y) => this.nodes(y, [c], inner, svg))}, ${own.params})\n`, file, c.start);
        else {
          x.out.glue(`${V}.begin(${slot})\n`, file, c.start);
          this.nodes(x, [c], inner, svg);
          x.out.glue(`${V}.end()\n`, file, c.end);
        }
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
    const loop = { count, at: n.start, name: names[0] ?? 'item', range: src.some((t) => t.text === '..' || t.text === '..='), keyed: false };
    const inner = { ...scope, list: [...scope.list, { kind: 'for', names, n, turn: scope.blocks * LOOPS + scope.loops.length }], loops: [...scope.loops, loop], loop };
    // A loop over a list in the state: each row runs by itself when its item changes.
    const field = src.length === 3 && src[0].text === 'state' && src[1].text === '.' ? this.fields.indexOf(src[2].text) : -1, type = field < 0 ? null : itemType(this.types[field]);
    const own = type && !scope.loops.length && !scope.key && names.length === 1 && words(file, n.pat.start, n.pat.end).length === 1 ? this.around(x, codeIn(n.body), scope, names) : null;
    if (own) {
      const code = this.piece(x, n, scope, own.lets, { name: names[0], type, count, field }, (y) => this.body(y, n.body, inner, svg));
      x.lists.add(field);
      x.out.glue(`for flinch_i in 0..state.${this.fields[field]}.len() {\n${V}.row(${code}, flinch_i.to_u32())\nflinch_part_${code}(state, state.${this.fields[field]}[flinch_i], flinch_i.to_u32(), ${x.p.own ? 'own, own_at, ' : ''}${this.parts[code - 1].params.map((q) => q.name + ', ').join('')}mut ${V})\n${V}.row_end()\n}\n`, file, n.start);
      return;
    }
    const write = this.look(x, n.src, scope);
    x.out.glue(`let ${count}: u32 = 0\nfor `, file, n.start).src(file, n.pat.start, n.pat.end).glue('in ', file, n.src.start); write(); x.out.glue(' {\n', file, n.src.end);
    this.body(x, n.body, inner, svg);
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
    // What the app never asks of an event isn't read, and its code isn't in the download.
    words(file, a.start, a.end).forEach((t, i, w) => { if (t.text === 'event' && w[i - 1]?.text !== '.') for (const f of w[i + 1]?.text === '.' ? [w[i + 2].text] : ['value', 'key']) this.asked.add(f); });
    this.refuseLostChanges(file, a, scope.list.flatMap((s) => s.names));
    this.note(file, a);
    this.ownHits(x, a, new Set(scope.list.flatMap((s) => s.names)));
    if (p.own) this.note(file, a, 'own', p.own);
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
    this.sitesOwn ??= new Map();
    if (p.own && need.has('own')) this.sitesOwn.set(site, p.name);
    o.glue(`priv fn flinch_on_${site}(mut state: State, ${this.sitesOwn.has(site) ? `mut own: FlinchOwn${p.name}, ` : ''}flinch_part: FlinchPart, flinch_turns: [u32], move event: live.Event) {\n`, file, a.start);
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
    o.src(file, a.start, a.end).glue('\n}\n', file, a.end);
    return site;
  }

  // ---- The part that is the same for every app --------------------------------------------

  tell() {
    return `
priv fn flinch_told(which: u32, text: str, mut state: State) {
    match which {
${this.messages.map((m, i) => `        ${i} => flinch_told_${m.name}(mut state, text)\n`).join('')}        _ => {}
    }
}

@export("flinch_tell")
pub fn flinch_tell(app: u64, which: u32, text: [u8]) needs { live.Host } {
    let a = std.hot.box_take<FlinchApp>(app)
    a.page.next()
    flinch_told(which, live.text_of(text), mut a.state)
    a.flush()
    std.hot.box_put<FlinchApp>(app, move a)
}
`;
  }

  shell(state) {
    const list = [...this.components.values()];
    const calls = [], owners = list.filter((c) => c.own), any = owners.length > 0;
    for (let i = 1; i <= (this.handlerCount ?? 0); i++) {
      const own = this.sitesOwn?.get(i);
      // The component's own state is taken out while its event runs, so that the event can change both.
      calls.push(own ? `        ${i} => match std.mem.take(mut state.${OWNS}.values[own - 1]) {
            .Some(.${own}(x)) => { flinch_on_${i}(mut state, mut x, part, turns, move event); state.${OWNS}.values[own - 1] = .Some(.${own}(move x)) }
            _ => {}
        }\n` : `        ${i} => flinch_on_${i}(mut state, part, turns, move event)\n`);
    }
    /** A call that gets the component's own state in `own`, and where its sources start in `own_at`. */
    const withOwn = (c, call, place) => (c.own ? `{
            let place = ${place}
            let own_at = state.${OWNS}.at(place)
            if state.${OWNS}.values[place] is .Some(.${c.name}(own)) { ${call} }
        }` : call);
    const first = (c) => `state.${OWNS}.place(mut ${V}, ${c.own?.fields.length})
            if state.${OWNS}.values[place] is .None { state.${OWNS}.values[place] = .Some(.${c.name}(flinch_own_${c.name}(state${c.params.map((p) => ', ' + p.name).join('')}))) }`;
    return `/// Written by the Flinch compiler. What the browser calls, and which code each call reaches.
namespace app
${state ? '' : `pub struct State { ${LOG}: live.Changes = live.Changes.new()${any ? `, ${OWNS}: live.Owners<FlinchOwn> = live.Owners.new<FlinchOwn>(), ${OWNS}_changed: Vec<u32> = []` : ''} }\npriv fn flinch_first() -> State { State {} }\n`}
@derive(Eq)
pub enum FlinchPart {
${list.map((c) => `    ${c.name}${c.params.length ? ` { ${c.params.map((p) => `${p.name}: ${c.file.text.slice(p.type.start, p.type.end)}`).join(', ')} }` : ''},`).join('\n')}
}

${any ? `/// What each copy of a component has for itself.
pub enum FlinchOwn { ${owners.map((c) => `${c.name}(FlinchOwn${c.name})`).join(', ')} }

` : ''}impl live.Component for FlinchPart {
    fn shape(k: FlinchPart) -> live.Shape {
        match k {
${list.map((c) => `            .${c.name}${c.params.length ? ' { .. }' : ''} => .{ template: ${c.shape.template}, slots: ${c.shape.slots} }`).join('\n')}
        }
    }
    fn owns() -> bool { ${any} }
}

priv fn flinch_draw(mut state: State, part: FlinchPart, mut ${V}: live.Page<FlinchPart>) {
    match part {
${list.map((c) => `        .${c.name}${c.params.length ? ` { ${c.params.map((p) => p.name).join(', ')} }` : ''} => ${withOwn(c, `flinch_draw_${c.name}(state, ${c.own ? 'own, own_at, ' : ''}${c.params.map((p) => p.name + ', ').join('')}mut ${V})`, first(c))}`).join('\n')}
    }
}

priv fn flinch_draw_part(which: u32, turn: u32, state: State, part: FlinchPart, mut ${V}: live.Page<FlinchPart>) {
    match which {
${this.parts.map(({ of, params, row }, i) => {
  const names = params.map((q) => q.name), given = of.params.length ? ` { ${names.join(', ')}${names.length < of.params.length ? `${names.length ? ', ' : ''}..` : ''} }` : '', list = row && `state.${this.fields[row.field]}`;
  const call = `flinch_part_${i + 1}(state, ${row ? `${list}[turn.to_u64()], turn, ` : ''}${of.own ? 'own, own_at, ' : ''}${names.map((q) => q + ', ').join('')}mut ${V})`;
  return `        ${i + 1} => match part { .${of.name}${given} => { ${row ? `if turn.to_u64() < ${list}.len() { ${withOwn(of, call, `${V}.owner()`)} }` : withOwn(of, call, `${V}.owner()`)} }${this.components.size > 1 ? ', _ => {}' : ''} }\n`;
}).join('')}        _ => {}
    }
}

priv fn flinch_on(site: u32, mut state: State, ${any ? 'own: u64, ' : ''}part: FlinchPart, turns: [u32], move event: live.Event) {
    match site {
${calls.join('')}        _ => {}
    }
}

pub struct FlinchApp { page: live.Page<FlinchPart>, state: State }

priv fn FlinchApp.flush(mut a: FlinchApp) needs { live.Host } {
${[...this.picks].map((f) => `    if a.state.${LOG}.has(${f}) { a.page.picked(${f}, a.state.${this.fields[f]}) }\n`).join('')}    a.page.follow(mut a.state.${LOG})
    a.page.flush(mut a.state, |mut s: State, p: FlinchPart, mut ${V}: live.Page<FlinchPart>| { flinch_draw(mut s, p, mut ${V}) },
        |s: State, p: FlinchPart, which: u32, turn: u32, mut ${V}: live.Page<FlinchPart>| { flinch_draw_part(which, turn, s, p, mut ${V}) })
${any ? `    a.state.${OWNS}.sweep(mut a.page)\n` : ''}    a.page.hand_over()
}

pub fn root() -> u32 { 1 }

@export("flinch_new")
pub fn flinch_new() -> u64 needs { live.Host } {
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
pub fn flinch_event(app: u64, first: u32, site: u32, touched: u32, value: [u8], key: [u8], flags: u32, x: f64, y: f64) needs { live.Host } {
    let a = std.hot.box_take<FlinchApp>(app)
    a.page.next()
    if touched > 0 { a.page.touched(touched - 1) }
    if site > 0 {
        if a.page.spot(first) is .Some(spot) {
            let event = live.Event {
                value: ${this.asked.has('value') ? 'live.text_of(value)' : '""'}, key: ${this.asked.has('key') ? 'live.text_of(key)' : '""'},
                checked: flags & 1 != 0, shift: flags & 2 != 0, ctrl: flags & 4 != 0, alt: flags & 8 != 0, meta: flags & 16 != 0, x, y,
            }
${any ? '            let own = a.page.owner_at(first)\n' : ''}            flinch_on(site, mut a.state, ${any ? 'own, ' : ''}spot.kind, spot.turns, move event)
${any ? `            if own > 0 { a.state.${OWNS}.follow(own - 1, mut a.state.${OWNS}_changed, mut a.page) }\n` : ''}        }
    }
    a.flush()
    std.hot.box_put<FlinchApp>(app, move a)
}
${this.messages.length ? this.tell() : ''}`;
  }
}

import { closing as closingOf } from './lex.mjs';
/** `Row` for `Vec<Row>`. */
const itemType = (t) => /^Vec\s*<([\s\S]+)>$/.exec(t ?? '')?.[1].trim() ?? null;
/** Whether code costs so little that every row can run it again. */
function cheap(file, r) {
  const w = words(file, r.start, r.end);
  return w.every((t, i) => (t.text !== '{' || !opensFunction(file, t.start)) && !['for', 'while', 'loop', 'match'].includes(t.text)
    && (t.text !== '(' || w[i - 1]?.kind !== 'name' || KEYWORDS.has(w[i - 1].text) || (w[i - 2]?.text === '.' && (CHEAP.test(w[i - 1].text) || /^[A-Z]/.test(w[i - 1].text)))));
}
/** Whether what a region holds has a loop that isn't inside an element. */
const hasLoop = (n) => n.kind === 'for' || (n.kind === 'if' && [...n.branches.map((b) => b.body), ...(n.other ? [n.other] : [])].some((b) => flat(b.nodes).some(hasLoop))) || (n.kind === 'match' && n.arms.some((a) => flat(a.body.nodes).some(hasLoop)));
/** All the code that shows a piece of markup. Events aren't in it. */
function codeIn(n) {
  if (n.nodes) return [...(n.lets ?? []), ...n.nodes.flatMap(codeIn)];
  const key = n.key ? [n.key] : [];
  if (n.kind === 'text') return [...key, n];
  if (n.kind === 'element' || n.kind === 'use') return [...key, ...n.attrs.filter((a) => a.kind === 'code' && (n.kind === 'use' || !a.name.startsWith('on'))), ...(n.children ?? []).flatMap(codeIn)];
  if (n.kind === 'for') return [...key, n.src, ...codeIn(n.body)];
  if (n.kind === 'if') return [...key, ...n.branches.flatMap((b) => [b.cond, ...codeIn(b.body)]), ...(n.other ? codeIn(n.other) : [])];
  if (n.kind === 'match') return [...key, n.subject, ...n.arms.flatMap((a) => [a.pat, ...codeIn(a.body)])];
  return key;
}
/** Where the statement around `at` starts, in a block that `at` stands directly in. */
function statementAt(file, block, at) {
  let start = block.start, depth = 0, last = null, fresh = false;
  for (const t of tokens(file, block.start, block.end)) {
    if (t.start > at) break;
    if (t.inText || t.kind === 'comment') continue;
    if (t.kind === 'newline' || t.text === ';') { if (!depth) fresh = true; continue; }
    // A line goes on from the one before if either of them says so.
    if (fresh && (!last || last.kind !== 'punct' || ')]}'.includes(last.text)) && !(t.kind === 'punct' && !'([{'.includes(t.text)) && !['else', 'is', 'catch', 'as', 'in'].includes(t.text)) start = t.start;
    fresh = false; last = t;
    if (t.kind === 'punct' && '([{'.includes(t.text)) depth++;
    if (t.kind === 'punct' && ')]}'.includes(t.text)) depth--;
  }
  return start;
}
/** Where the line of code around `at` ends, with everything in its brackets. */
function lineEnd(file, at, end) {
  while (at < end) {
    const t = tokenAt(file, at);
    if (t.kind === 'newline' || t.kind === 'end' || t.text === ';' || t.text === '}') break;
    at = t.kind === 'punct' && '([{'.includes(t.text) ? closingOf(file, t.start) : t.end;
  }
  return at;
}
/** The blocks of a stretch of code where a line can be added in front, and its `{ x => ... }` functions. */
function blocksOf(file, w, range) {
  const heads = new Map(), out = [], functions = [];
  for (let i = 0; i < w.length; i++) {
    if (w[i].kind !== 'name' || w[i].inText || w[i - 1]?.text === '.') continue;
    let j = i + 1;
    if (w[i].text === 'else' || w[i].text === 'loop') { if (w[j]?.text === '{') heads.set(w[j].start, true); continue; }
    if (!['if', 'while', 'for', 'match'].includes(w[i].text)) continue;
    if (w[i].text === 'for') while (w[j] && w[j].text !== 'in') j++;
    for (; w[j]; j++) {
      if (w[j].text === '(' || w[j].text === '[') { const e = closingOf(file, w[j].start); while (w[j + 1] && w[j + 1].start < e) j++; continue; }
      if (w[j].text !== '{') continue;
      if (w[i].text !== 'match' && opensFunction(file, w[j].start)) { const e = closingOf(file, w[j].start); while (w[j + 1] && w[j + 1].start < e) j++; continue; }
      heads.set(w[j].start, w[i].text !== 'match'); break;
    }
  }
  for (let i = 0; i < w.length; i++) {
    if (w[i].text !== '{' || w[i].kind !== 'punct') continue;
    const b = { start: w[i].end, end: closingOf(file, w[i].start) - 1 }, head = heads.get(w[i].start);
    if (head === false) continue;
    if (head || (w[i - 1]?.text === '=>' && !opensFunction(file, w[i].start))) out.push(b);
    else if (opensFunction(file, w[i].start)) functions.push(b);
  }
  return Object.assign(out.filter((b) => !functions.some((f) => f.start <= b.start && b.end <= f.end)), { functions });
}
const ownParam = (p) => (p.own ? `, own: FlinchOwn${p.name}, own_at: u32` : '');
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
