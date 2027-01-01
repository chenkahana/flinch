// Reads a .flinch file: `state`, `component`, `on` and `style` blocks. Everything else is Blood and passes through.
import { FlinchError, tokenAt, closing, words, opensFunction, addParens } from './lex.mjs';

export const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
export const EVENTS = ['onclick', 'ondblclick', 'oninput', 'onchange', 'onsubmit', 'onkeydown', 'onkeyup', 'onfocus', 'onblur', 'onmousedown', 'onmouseup', 'onmousemove', 'onmouseover', 'onmouseout', 'onpointerdown', 'onpointerup', 'onpointermove', 'onpointerover', 'onpointerout', 'onpointercancel', 'oncontextmenu', 'onscroll', 'onwheel', 'onpaste', 'ondragstart', 'ondragover', 'ondragend', 'ondrop', 'ontouchstart', 'ontouchmove', 'ontouchend', 'onload', 'onerror'];
const RENAMED = { className: 'class', htmlFor: 'for', tabIndex: 'tabindex', readOnly: 'readonly', autoFocus: 'autofocus', maxLength: 'maxlength', defaultValue: 'value', defaultChecked: 'checked', onDoubleClick: 'ondblclick' };
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', times: '×', rarr: '→', larr: '←', uarr: '↑', darr: '↓', hellip: '…', mdash: '—', ndash: '–', middot: '·', bull: '•', laquo: '«', raquo: '»', check: '✓' };

export function parseFile(file) {
  const parts = [];
  let blood = 0;
  const cut = (from, part) => { if (from > blood) parts.push({ kind: 'blood', start: blood, end: from }); parts.push(part); blood = part.end; };
  for (let at = 0, fresh = true; ;) {
    const t = tokenAt(file, at);
    if (t.kind === 'end') break;
    if (t.kind === 'name' && fresh) {
      const next = skip(file, t.end);
      if (t.text === 'state' && next.text === '{') { const p = parseState(file, t, next); cut(t.start, p); at = p.end; continue; }
      if (t.text === 'style' && next.text === '{') { const end = cssEnd(file, next.start); cut(t.start, { kind: 'style', start: t.start, end, css: file.text.slice(next.end, end - 1) }); at = end; continue; }
      if (t.text === 'component' && next.kind === 'name') { const p = parseComponent(file, t, next); cut(t.start, p); at = p.end; continue; }
      if (t.text === 'on' && next.kind === 'name') { const p = parseOn(file, t, next); cut(t.start, p); at = p.end; continue; }
      if (t.text === 'own' && next.text === '{') throw new FlinchError(file, t.start, '`own { ... }` belongs to one component', 'move it to the first line inside that component, or write `state { ... }` for what every component shares');
      if (t.text === 'namespace') throw new FlinchError(file, t.start, 'a .flinch file has no `namespace` line', 'delete it');
      if (t.text === 'import' || t.text === 'use') throw new FlinchError(file, t.start, `there is no \`${t.text}\``, 'delete it: everything in src/*.flinch can use everything else by name');
    }
    fresh = t.kind === 'newline' || t.kind === 'comment' || (fresh && t.kind === 'name' && t.text === 'pub');
    at = '{(['.includes(t.text) && t.kind === 'punct' ? closing(file, t.start) : t.end;
    if (t.text === '{') fresh = true;
  }
  if (file.text.length > blood) parts.push({ kind: 'blood', start: blood, end: file.text.length });
  return parts;
}

/** The next token that isn't a line end or a comment. */
export function skip(file, at) {
  for (;;) { const t = tokenAt(file, at); if (t.kind !== 'newline' && t.kind !== 'comment') return t; at = t.end; }
}
const expect = (file, at, text, where) => { const t = skip(file, at); if (t.text !== text) throw new FlinchError(file, t.start, `expected ${text} ${where}, and found ${t.text === '' ? 'the end of the file' : t.text}`, `add ${text}`); return t; };

function cssEnd(file, open) {
  const s = file.text;
  for (let i = open, depth = 0; i < s.length; i++) {
    if (s.startsWith('/*', i)) { i = s.indexOf('*/', i + 2) + 1; if (i <= 0) break; }
    else if (s[i] === '"' || s[i] === "'") { const q = s[i++]; while (i < s.length && s[i] !== q) i += s[i] === '\\' ? 2 : 1; }
    else if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i + 1;
  }
  throw new FlinchError(file, open, 'this style block is never closed', 'add the missing }');
}

/** `name: Type = value` lines, or `name: Type, ...` in brackets. */
function parseFields(file, start, end, needValue) {
  const fields = [];
  for (let at = start; ;) {
    let t = skip(file, at);
    if (t.start >= end) return fields;
    if (t.text === ',') { at = t.end; continue; }
    if (t.kind !== 'name') throw new FlinchError(file, t.start, `expected a name, and found ${t.text}`, needValue ? 'write one `name: Type = first value` a line' : 'write `name: Type`');
    const name = t, colon = skip(file, t.end);
    if (colon.text !== ':') throw new FlinchError(file, name.start, `\`${name.text}\` has no type`, needValue ? `write \`${name.text}: Type = first value\`` : `write \`${name.text}: Type\``);
    // The type runs to `=`, a comma or the end of the line; brackets of any kind belong to it.
    let depth = 0, type = { start: skip(file, colon.end).start }, value = null;
    for (at = colon.end; ;) {
      t = tokenAt(file, at);
      if (t.start >= end || (!depth && (t.kind === 'newline' || t.text === ',' || t.text === '=' || t.kind === 'comment'))) break;
      if ('<(['.includes(t.text)) depth++; else if ('>)]'.includes(t.text)) depth--; else if (t.text === '>>') depth -= 2;
      type.end = t.end; at = t.end;
    }
    if (t.text === '=' && t.start < end) {
      value = { start: skip(file, t.end).start };
      for (at = value.start; ;) {
        t = tokenAt(file, at);
        if (t.start >= end || t.text === ',' || t.kind === 'comment') break;
        if (t.kind === 'newline') { const n = skip(file, t.end); if (n.start >= end || (n.kind === 'name' && skip(file, n.end).text === ':')) break; }
        else value.end = t.end;
        at = '{(['.includes(t.text) && t.kind === 'punct' ? (value.end = closing(file, t.start)) : t.end;
      }
    }
    if (needValue && !value) throw new FlinchError(file, name.start, `\`${name.text}\` has no first value`, `write \`${name.text}: ${file.text.slice(type.start, type.end)} = ...\`, such as \`= 0\`, \`= ""\`, \`= []\` or \`= .None\``);
    if (!needValue && value) throw new FlinchError(file, value.start, 'a component\'s value can\'t have a default', 'pass it everywhere the component is used');
    if (fields.some((f) => f.name === name.text)) throw new FlinchError(file, name.start, `\`${name.text}\` is there twice`, 'delete one');
    fields.push({ name: name.text, at: name.start, type, value });
  }
}

function parseState(file, t, open) {
  const end = closing(file, open.start);
  return { kind: 'state', start: t.start, end, fields: parseFields(file, open.end, end - 1, true) };
}

function parseOn(file, t, name) {
  const open = expect(file, name.end, '(', `after \`on ${name.text}\``), close = closing(file, open.start);
  const params = parseFields(file, open.end, close - 1, false);
  if (params.length > 1 || (params[0] && file.text.slice(params[0].type.start, params[0].type.end) !== 'str')) throw new FlinchError(file, open.start, `\`on ${name.text}\` takes one text`, `write \`on ${name.text}(text: str) { ... }\`, and turn the text into what you need`);
  const body = expect(file, close, '{', 'here'), end = closing(file, body.start);
  return { kind: 'on', start: t.start, end, name: name.text, at: name.start, param: params[0], body: { start: body.end, end: end - 1 } };
}

function parseComponent(file, t, name) {
  if (!/^[A-Z]/.test(name.text)) throw new FlinchError(file, name.start, `a component's name starts with a capital`, `call it ${name.text[0].toUpperCase() + name.text.slice(1)}`);
  let params = [], at = name.end;
  const open = skip(file, at);
  if (open.text === '(') { at = closing(file, open.start); params = parseFields(file, open.end, at - 1, false); }
  const body = expect(file, at, '{', `after \`component ${name.text}\``);
  // State that belongs to each copy of the component.
  let own = null, from = body.end;
  const word = skip(file, from), brace = word.text === 'own' ? skip(file, word.end) : null;
  if (brace?.text === '{') {
    from = closing(file, brace.start);
    const fields = parseFields(file, brace.end, from - 1, true), taken = params.find((q) => q.name === 'own');
    if (taken) throw new FlinchError(file, taken.at, `${name.text} has a value called own, and \`own { ... }\` too`, 'rename the value');
    if (fields.length) own = { start: word.start, end: from, fields };
  }
  const p = new Markup(file), b = p.body(from);
  const nodes = flat(b.nodes);
  if (!nodes.length) throw new FlinchError(file, name.start, `${name.text} shows nothing`, `end it with an element, such as <div>...</div>`);
  if (nodes.length > 1 || nodes[0].kind !== 'element') throw new FlinchError(file, (nodes[1] ?? nodes[0]).start, `${name.text} must end with exactly one element`, `put everything it shows in one <div>...</div>`);
  return { kind: 'component', start: t.start, end: b.end, name: name.text, at: name.start, params, own, lets: b.lets, root: nodes[0] };
}

/** Where the statement at `at` ends. */
export const statementEnd = (file, at) => new Markup(file).statement(at);

export const flat = (nodes) => nodes.flatMap((n) => (n.kind === 'group' ? flat(n.nodes) : [n]));

class Markup {
  constructor(file) { this.file = file; this.s = file.text; }
  fail(at, message, fix) { throw new FlinchError(this.file, at, message, fix); }
  isTag(at) { return this.s[at] === '<' && /[A-Za-z>]/.test(this.s[at + 1] ?? ''); }

  /** Code between { and }: `let` lines, then what to show. `at` is after the {. */
  body(at) {
    const lets = [], nodes = [];
    for (;;) {
      const t = skip(this.file, at);
      if (t.text === '}') return { lets, nodes, end: t.end };
      if (t.kind === 'end') this.fail(at, 'this { is never closed', 'add the missing }');
      if (t.text === ';' || t.text === ',') { at = t.end; continue; }
      if (this.isTag(t.start)) { const n = this.element(t.start); nodes.push(n); at = n.end; continue; }
      if (t.text === '{') { const n = this.braces(t.start); if (n) nodes.push(n); at = n ? n.end : closing(this.file, t.start); continue; }
      if (['if', 'for', 'match'].includes(t.text)) {
        const n = this.control(t);
        nodes.push(n); at = n.end; continue;
      }
      if (t.text === 'return') { const n = skip(this.file, t.end); this.fail(t.start, 'there is no `return` before what a component shows', n.text === '(' ? 'delete `return (` and the `)` that closes it' : 'delete `return`'); }
      if ((t.text === 'own' || t.text === 'state') && skip(this.file, t.end).text === '{') {
        if (t.text === 'own') this.fail(t.start, '`own { ... }` comes first in a component, and only once', 'move it, or its fields, to the first line of the component');
        this.fail(t.start, '`state { ... }` stands outside the components, and they all share it', 'for state that each copy of this component has for itself, write `own { ... }` on its first line, and `own.name` to use it');
      }
      const end = this.statement(t.start);
      if (t.text === 'let') {
        const w = words(this.file, t.start, end), hook = w.find((x, i) => (/^(useState|useReducer|useRef|useSignal|createSignal)$/.test(x.text) && w[i + 1]?.text === '(') || (x.text === '$' && w[i + 1]?.text === 'state'));
        if (hook) this.fail(hook.start, `there is no ${hook.text === '$' ? '$state' : hook.text}`, 'write `own { open: bool = false }` on the component\'s first line, read it as `own.open`, and change it in an event: `onclick={own.open = true}`');
        if (nodes.length) this.fail(t.start, '`let` comes before what is shown', 'move it above the first element');
        lets.push({ start: t.start, end });
      } else nodes.push({ kind: 'text', start: t.start, end, at: t.start });
      at = end;
    }
  }

  /** Where a statement ends: the end of its line, unless the code plainly goes on. */
  statement(at) {
    let last = null;
    for (;;) {
      const t = tokenAt(this.file, at);
      if (t.kind === 'end' || t.text === '}' || t.text === ';' || (t.text === ',' && last)) return last ? last.end : at;
      if (t.kind === 'newline' || t.kind === 'comment') {
        const n = skip(this.file, t.end);
        const goesOn = last && (/^(=|\+|-|\*|\/|%|&&|\|\||\?\?|==|!=|<=?|>=?|\.\.|,|=>)$/.test(last.text) || /^(\.|&&|\|\||\?\?|==|!=)$/.test(n.text) || n.text === 'else');
        if (!goesOn) return last ? last.end : at;
        at = n.start; continue;
      }
      if ('{(['.includes(t.text) && t.kind === 'punct') { at = closing(this.file, t.start); last = { text: ')', end: at }; continue; }
      last = t; at = t.end;
    }
  }

  /** Up to the { that opens a body, for `if`, `for` and `match`. */
  head(at, what) {
    const start = skip(this.file, at).start;
    let inner = null;
    for (let end = start; ;) {
      const t = tokenAt(this.file, at);
      if (t.text === '{' && t.kind === 'punct' && what !== '`match`' && opensFunction(this.file, t.start)) {
        inner ??= what === '`for`' ? this.source : start; at = end = closing(this.file, t.start); continue;
      }
      if (t.text === '{' && t.kind === 'punct') { if (inner !== null) addParens(this.file, inner, end); return { start, end, open: t }; }
      if (t.text === 'in' && what === '`for`' && t.kind === 'name') { const n = skip(this.file, t.end); inner = null; this.source = n.start; }
      if (t.kind === 'end') this.fail(start, `this ${what} has no { ... }`, 'add its body');
      if (t.kind !== 'newline' && t.kind !== 'comment') end = t.end;
      at = '(['.includes(t.text) && t.kind === 'punct' ? (end = closing(this.file, t.start)) : t.end;
    }
  }

  control(t) {
    if (t.text === 'if') {
      const branches = []; let other = null, end;
      for (let at = t.end; ;) {
        const cond = this.head(at, '`if`'), body = this.body(cond.open.end);
        branches.push({ cond, body }); end = body.end;
        const e = skip(this.file, end);
        if (e.text !== 'else') break;
        const n = skip(this.file, e.end);
        if (n.text === 'if') { at = n.end; continue; }
        if (n.text !== '{') this.fail(n.start, 'expected { after `else`', 'add it');
        other = this.body(n.end); end = other.end; break;
      }
      return { kind: 'if', start: t.start, end, branches, other };
    }
    if (t.text === 'for') {
      const h = this.head(t.end, '`for`');
      let at = h.start, mid = null;
      while (at < h.end) { const x = tokenAt(this.file, at); if (x.text === 'in' && x.kind === 'name') { mid = x; break; } at = '([{'.includes(x.text) && x.kind === 'punct' ? closing(this.file, x.start) : x.end; }
      if (!mid) this.fail(t.start, 'this `for` has no `in`', 'write `for item in state.items { ... }`');
      const body = this.body(h.open.end);
      return { kind: 'for', start: t.start, end: body.end, pat: { start: h.start, end: mid.start }, src: { start: skip(this.file, mid.end).start, end: h.end }, body };
    }
    const subject = this.head(t.end, '`match`'), arms = [];
    for (let at = subject.open.end; ;) {
      const p = skip(this.file, at);
      if (p.text === '}') return { kind: 'match', start: t.start, end: p.end, subject, arms };
      if (p.text === ',') { at = p.end; continue; }
      let q = p.start, x;
      for (;;) { x = tokenAt(this.file, q); if (x.text === '=>') break; if (x.kind === 'end' || x.text === '}') this.fail(p.start, 'expected `=>` after this case', 'write `.Name => <p>...</p>`'); q = '([{'.includes(x.text) && x.kind === 'punct' ? closing(this.file, x.start) : x.end; }
      const pat = { start: p.start, end: q }, b = skip(this.file, x.end);
      let body;
      if (b.text === '{') body = this.body(b.end);
      else if (this.isTag(b.start)) { const n = this.element(b.start); body = { lets: [], nodes: [n], end: n.end }; }
      else { const end = this.statement(b.start); body = { lets: [], nodes: end > b.start ? [{ kind: 'text', start: b.start, end, at: b.start }] : [], end }; }
      arms.push({ pat, body }); at = body.end;
    }
  }

  /** `{...}` among elements: a value to show, or code with elements in it. */
  braces(at) {
    const first = skip(this.file, at + 1);
    if (first.text === '}') { const only = /^\{\s*(\/\*|\/\/|\})/.test(this.s.slice(at)); if (only) return { kind: 'group', nodes: [], start: at, end: first.end }; }
    const b = this.body(at + 1);
    // A lone `if` or `match` without elements is a plain value.
    const whole = (n) => n.kind === 'match' || n.other || n.branches.every((x) => x.body.nodes[0]?.kind === 'text' && this.s[x.body.nodes[0].start] === '"');
    if (b.nodes.length === 1 && !b.lets.length && ['if', 'match'].includes(b.nodes[0].kind) && !hasMarkup(b.nodes[0]) && whole(b.nodes[0])) return { kind: 'text', start: b.nodes[0].start, end: b.nodes[0].end, at, braces: b.end };
    if (b.lets.length) this.fail(b.lets[0].start, '`let` can\'t stand in { } between elements', 'move it above the element, or into the if, for or match');
    return { kind: 'group', nodes: b.nodes, start: at, end: b.end };
  }

  element(at) {
    const start = at, s = this.s;
    if (s[at + 1] === '>') { const nodes = []; const end = this.children(at + 2, '', nodes, start); return { kind: 'group', nodes, start, end }; }
    const name = /[A-Za-z][A-Za-z0-9-]*/y; name.lastIndex = at + 1;
    const tag = name.exec(s)[0], el = { kind: /^[A-Z]/.test(tag) ? 'use' : 'element', tag, start, attrs: [], children: [] };
    at += 1 + tag.length;
    for (;;) {
      while (/\s/.test(s[at] ?? '')) at++;
      if (s.startsWith('/>', at)) { el.end = at + 2; return this.done(el); }
      if (s[at] === '>') { at++; break; }
      if (s[at] === '{') this.fail(at, 'attributes are written one by one', 'write name={value}');
      const n = /[A-Za-z_@:][A-Za-z0-9_:.-]*/y; n.lastIndex = at;
      const m = n.exec(s);
      if (!m) this.fail(at, `can't read this in <${tag}>`, s[at] === undefined ? 'close the tag with >' : 'write attributes as name="text" or name={value}');
      const a = { name: m[0], at, kind: 'bare' };
      at += m[0].length;
      while (/\s/.test(s[at] ?? '') && /^\s*=/.test(s.slice(at))) at++;
      if (s[at] === '=') {
        at++; while (/\s/.test(s[at] ?? '')) at++;
        if (s[at] === '"' || s[at] === "'") {
          const e = s.indexOf(s[at], at + 1);
          if (e < 0) this.fail(at, 'this attribute never ends', `close it with ${s[at]}`);
          a.kind = 'static'; a.value = s.slice(at + 1, e);
          if (/\$\{|\$[a-z]|\{[a-z]/.test(a.value)) this.fail(at, `"${a.value}" is plain text here, so nothing is filled in`, `write ${a.name}={"${a.value.replace(/\$?\{([^}]*)\}/g, '${$1}')}"}`);
          a.value = decode(a.value, (m) => m[0]);
          at = e + 1;
        } else if (s[at] === '{') { a.kind = 'code'; a.start = at + 1; const e = closing(this.file, at); a.end = e - 1; at = e; if (!words(this.file, a.start, a.end).length) this.fail(a.at, `${a.name} is empty`, `write ${a.name}={...}, or delete it`); }
        else this.fail(at, `${a.name}= needs a value`, `write ${a.name}="text" or ${a.name}={value}`);
      }
      this.checkAttr(el, a); el.attrs.push(a);
    }
    if (VOID.has(tag)) { el.end = at; const c = new RegExp(`^\\s*</${tag}\\s*>`).exec(s.slice(at)); if (c) el.end += c[0].length; return this.done(el); }
    el.end = this.children(at, tag, el.children, start);
    return this.done(el);
  }

  checkAttr(el, a) {
    if (el.attrs.some((b) => b.name === a.name)) this.fail(a.at, `<${el.tag}> has ${a.name} twice`, 'keep one');
    if (el.kind === 'use') return;
    const to = RENAMED[a.name] ?? (/^on[-:]?[A-Z]|^on[:]|^@/.test(a.name) ? 'on' + a.name.replace(/^(on[-:]?|@)/, '').toLowerCase() : null);
    if (to) this.fail(a.at, `there is no ${a.name}`, `write ${to}=`);
    if (a.name.startsWith('on')) {
      if (!EVENTS.includes(a.name)) this.fail(a.at, `there is no event ${a.name}`, `the events are ${EVENTS.join(', ')}`);
      if (a.kind !== 'code') this.fail(a.at, `${a.name} needs code`, `write ${a.name}={state.count += 1}`);
      const w = words(this.file, a.start, a.end), arrow = w.findIndex((t) => t.text === '=>');
      if (arrow === 0 || (w[0].text === '(' && arrow > 0) || (arrow === 1 && w[0].kind === 'name') || w[0].text === '|' || w[0].text === '||') this.fail(a.start, 'the code of an event is written directly, not as a function', `write ${a.name}={${arrow >= 0 && !this.s.slice(w[arrow].end, a.end).includes('\n') ? this.s.slice(w[arrow].end, a.end).trim() : '...'}}; what happened is in \`event\``);
      if (w[0].text === '{' && closing(this.file, w[0].start) >= w[w.length - 1].end) this.fail(a.start, 'one pair of { } is enough', `write ${a.name}={state.count += 1}`);
    }
    if (a.name.includes(':') && !/^(xlink|xml|aria|data)/.test(a.name)) this.fail(a.at, `there is no ${a.name}`, a.name.startsWith('bind:') ? `write bind={${a.kind === 'code' ? this.s.slice(a.start, a.end).trim() : 'state.x'}}` : 'write a plain attribute, such as class={if on { "row on" } else { "row" }}');
    if (a.name === 'style' && a.kind === 'code' && this.s[a.start] === '{') this.fail(a.start, 'style takes text', 'write style={"width: ${n}px"}');
  }

  done(el) {
    const k = el.attrs.find((a) => a.name === 'key');
    if (k) { if (k.kind !== 'code') this.fail(k.at, 'key needs a value', 'write key={item.id}'); el.key = k; el.attrs = el.attrs.filter((a) => a !== k); }
    if (el.kind === 'use' && flat(el.children).length) this.fail(el.start, `<${el.tag}> can't have anything inside it yet`, `write <${el.tag} ... /> and pass values, or put the element around it here`);
    const has = (n) => el.attrs.some((a) => a.name === n), type = el.attrs.find((a) => a.name === 'type')?.value ?? 'text';
    if (el.tag === 'textarea' || (el.tag === 'input' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'hidden', 'file', 'color', 'range'].includes(type))) {
      const c = el.attrs.find((a) => a.name === 'onchange');
      if (c) this.fail(c.at, 'onchange on a text input runs only when it loses focus', 'write oninput= to run on every change');
      const v = el.attrs.find((a) => a.name === 'value' && a.kind === 'code');
      if (v && !has('oninput') && !has('readonly') && !has('disabled')) this.fail(v.at, 'nobody could type in this: the page always shows the state', `write bind={${this.s.slice(v.start, v.end).trim()}} in place of value=`);
    }
    if (el.tag === 'textarea' || el.tag === 'title') for (const c of flat(el.children)) if (c.kind !== 'words') this.fail(c.start, `a <${el.tag}> shows its text through value`, `write <${el.tag} value={...} />`);
    return el;
  }

  children(at, tag, out, start) {
    const s = this.s;
    let from = at;
    const text = (to) => { const w = cleanText(s.slice(from, to), (m) => this.fail(from + m.index, `can't read ${m[0]}`, 'write the character itself')); if (w) out.push({ kind: 'words', text: w, start: from, end: to }); };
    for (;;) {
      if (at >= s.length) this.fail(start, `<${tag}> is never closed`, `add </${tag}>`);
      if (s.startsWith('<!--', at)) { text(at); const e = s.indexOf('-->', at); if (e < 0) this.fail(at, 'this comment never ends', 'close it with -->'); from = at = e + 3; continue; }
      if (s[at] === '<' && s[at + 1] === '/') {
        text(at);
        const m = /<\/\s*([A-Za-z0-9-]*)\s*>/y; m.lastIndex = at;
        const c = m.exec(s);
        if (!c || c[1] !== tag) this.fail(at, `${c ? c[0] : '</'} doesn't close <${tag}>`, `write </${tag}> first`);
        return m.lastIndex;
      }
      if (this.isTag(at)) { text(at); const n = this.element(at); out.push(n); from = at = n.end; continue; }
      if (s[at] === '{') { text(at); const n = this.braces(at); out.push(n); from = at = n.braces ?? n.end; continue; }
      if (s[at] === '}') this.fail(at, 'a } with no { before it', `to show one, write {"}"}`);
      at++;
    }
  }
}

export function hasMarkup(n) {
  if (n.kind === 'element' || n.kind === 'use' || n.kind === 'for') return true;
  const inBody = (b) => b && b.nodes.some(hasMarkup);
  if (n.kind === 'group') return n.nodes.some(hasMarkup);
  if (n.kind === 'if') return n.branches.some((b) => inBody(b.body)) || inBody(n.other);
  if (n.kind === 'match') return n.arms.some((a) => inBody(a.body));
  return false;
}

/** Text as JSX reads it: line breaks and the spaces around them go, other spaces stay. */
function cleanText(raw, bad) {
  const lines = raw.split('\n');
  const kept = lines.map((l, i) => { let x = l.replace(/\t/g, ' '); if (i > 0) x = x.replace(/^[ \r]+/, ''); if (i < lines.length - 1) x = x.replace(/[ \r]+$/, ''); return x; }).filter((l) => l !== '');
  return decode(kept.join(' '), bad);
}
export const decode = (t, bad) => t.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (m, e, index) => {
  if (e[0] === '#') return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENTITIES[e] ?? bad({ 0: m, index });
});
