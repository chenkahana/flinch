// Reads Blood code one token at a time, only as far as the compiler needs: names, strings with the
// code inside them, brackets and comments.
export class FlinchError extends Error {
  /** `at` is an offset in the file. `fix` says what to write instead. */
  constructor(file, at, message, fix) { super(message); this.file = file; this.at = at; this.fix = fix; }
}
const NAME = /[A-Za-z_][A-Za-z0-9_]*/y, NUMBER = /[0-9][0-9A-Za-z_]*(\.[0-9][0-9A-Za-z_]*)?/y;
const PUNCT = ['..=', '=>', '->', '==', '!=', '<=', '>=', '&&', '||', '??', '+=', '-=', '*=', '/=', '%=', '..', '<<', '>>'];

/** The token at `pos`, after spaces. Kinds: name, number, string, char, punct, newline, comment, end. */
export function tokenAt(file, pos) {
  const s = file.text;
  while (s[pos] === ' ' || s[pos] === '\t' || s[pos] === '\r') pos++;
  const start = pos, c = s[pos];
  const token = (kind, end, more) => ({ kind, start, end, text: s.slice(start, end), ...more });
  if (c === undefined) return token('end', pos);
  if (c === '\n') return token('newline', pos + 1);
  if (s.startsWith('//', pos)) { let e = s.indexOf('\n', pos); if (e < 0) e = s.length; return token('comment', e); }
  if (s.startsWith('/*', pos)) { const e = s.indexOf('*/', pos + 2); if (e < 0) throw new FlinchError(file, pos, 'this comment never ends', 'close it with */'); return token('comment', e + 2); }
  const raw = /r(#*)"/y; raw.lastIndex = pos;
  const r = raw.exec(s);
  if (r) { const e = s.indexOf('"' + r[1], raw.lastIndex); if (e < 0) throw new FlinchError(file, pos, 'this text never ends', `close it with "${r[1]}`); return token('string', e + 1 + r[1].length, { holes: [] }); }
  NAME.lastIndex = pos; if (NAME.test(s)) return token('name', NAME.lastIndex);
  NUMBER.lastIndex = pos; if (NUMBER.test(s)) return token('number', NUMBER.lastIndex);
  if (c === '"') return string(file, pos, token);
  if (c === "'") { const e = s[pos + 1] === '\\' ? s.indexOf("'", pos + 3) : s.indexOf("'", pos + 2); if (e < 0 || e - pos > 12) throw new FlinchError(file, pos, "a ' in code starts a single character", 'write text with "..."'); return token('char', e + 1); }
  for (const p of PUNCT) if (s.startsWith(p, pos)) return token('punct', pos + p.length);
  return token('punct', pos + 1);
}

function string(file, pos, token) {
  const s = file.text, block = s.startsWith('"""', pos), close = block ? '"""' : '"', holes = [];
  let i = pos + close.length;
  for (;;) {
    if (i >= s.length || (!block && s[i] === '\n')) throw new FlinchError(file, pos, 'this text never ends', 'close it with " on the same line, or use """ for text over several lines');
    if (s.startsWith(close, i)) return token('string', i + close.length, { holes });
    if (s[i] === '\\') { i += 2; continue; }
    if (s[i] === '$' && s[i + 1] === '$') { i += 2; continue; }
    if (s[i] === '$' && s[i + 1] === '{') { const e = closing(file, i + 1); holes.push({ start: i + 2, end: e - 1 }); i = e; continue; }
    if (s[i] === '$') { NAME.lastIndex = i + 1; if (NAME.test(s)) { holes.push({ start: i + 1, end: NAME.lastIndex, bare: true }); i = NAME.lastIndex; continue; } }
    i++;
  }
}

const PAIRS = { '{': '}', '(': ')', '[': ']' };
/** `pos` is at an opening bracket in Blood code. Returns the place after the one that closes it. */
export function closing(file, pos) {
  const open = [];
  for (let at = pos; ;) {
    const t = tokenAt(file, at);
    if (t.kind === 'end') throw new FlinchError(file, pos, `this ${file.text[pos]} is never closed`, `add the missing ${PAIRS[file.text[pos]]}`);
    if (t.kind === 'punct') {
      if (PAIRS[t.text]) open.push(t);
      else if (t.text === '}' || t.text === ')' || t.text === ']') {
        const o = open.pop();
        if (!o || PAIRS[o.text] !== t.text) throw new FlinchError(file, t.start, `this ${t.text} doesn't match the ${o ? o.text : 'code before it'}`, 'check the brackets');
        if (!open.length) return t.end;
      }
    }
    at = t.end;
  }
}

/** All tokens of a stretch of Blood code, with the ones inside "${...}" in their place. */
export function tokens(file, start, end) {
  const out = [];
  for (let at = start; ;) {
    // What stands after the end may not be Blood, so don't read it.
    while (at < end && ' \t\r'.includes(file.text[at])) at++;
    if (at >= end) return out;
    const t = tokenAt(file, at);
    out.push(t);
    if (t.kind === 'string') for (const h of t.holes) out.push(...tokens(file, h.start, h.end).map((x) => ({ ...x, inText: true, bare: h.bare })));
    at = t.end;
  }
}
/** The same without line ends and comments. */
export const words = (file, start, end) => tokens(file, start, end).filter((t) => t.kind !== 'newline' && t.kind !== 'comment');

/** Whether the { at `at` starts a `{ x => ... }` function, and not the body of an `if`, `for` or `while`. */
export function opensFunction(file, at) {
  for (let t = tokenAt(file, at + 1); ; t = tokenAt(file, t.end)) {
    if (t.text === '=>') return true;
    if (t.kind !== 'name' && t.kind !== 'newline' && !(t.kind === 'punct' && ',():<>.[]_'.includes(t.text)) && t.text !== '->') return false;
    if (['let', 'if', 'for', 'match', 'while', 'return'].includes(t.text)) return false;
  }
}

/**
 * Blood reads the first { after `if`, `while` or `for` as its body, so `if v.any { x => x.on } { ... }`
 * needs ( ) around the condition. People and AIs leave them out, so put them there.
 */
export function wrapHeads(file, start, end) {
  const w = words(file, start, end);
  for (let i = 0; i < w.length; i++) {
    if (!['if', 'while', 'for'].includes(w[i].text) || w[i].kind !== 'name' || w[i - 1]?.text === '.') continue;
    let from = i + 1, wrap = false, j = from;
    if (w[i].text === 'for') { while (w[j] && w[j].text !== 'in') j++; from = ++j; }
    for (; w[j]; j++) {
      if (w[j].text === '=>') { wrap = false; break; }
      if (w[j].text === '(' || w[j].text === '[') { const e = closing(file, w[j].start); while (w[j + 1] && w[j + 1].start < e) j++; continue; }
      if (w[j].text !== '{' || w[j].kind !== 'punct') continue;
      if (!opensFunction(file, w[j].start)) break;
      wrap = true;
      const e = closing(file, w[j].start); while (w[j + 1] && w[j + 1].start < e) j++;
    }
    if (wrap && w[from]) addParens(file, w[from].start, w[j - 1].end);
  }
}
export function addParens(file, start, end) { file.before ??= new Map(); file.after ??= new Map(); file.before.set(start, '('); file.after.set(end, ')'); }
