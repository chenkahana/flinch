// Puts the Blood compiler's messages at the right place in the .flinch file.
const strip = (m) => m.replace(/^\[[a-z]+\] (rejected|error) [a-z_]+: /, '').replace(/ \([\w.:<>, -]+\) at \S+:\d+:\d+( \(expr \d+\))?/g, '').replace(/ at \S+\.blood:\d+:\d+( \(expr \d+\))?/g, '');

export function explain(json, rest, blood, say) {
  let list = [];
  const start = json.indexOf('{');
  if (start >= 0) try { list = JSON.parse(json.slice(start)).diagnostics ?? []; } catch { /* not JSON: show it as it is */ }
  if (!list.length) list = (json + rest).split(/\n(?=\[)/).filter((d) => d.trim());
  // What couldn't be read leaves its names unknown everywhere else. Only the first is a mistake.
  if (list.some((d) => /syntax_error/.test(d))) list = list.filter((d) => /syntax_error/.test(d));
  const out = [], seen = new Set();
  for (const d of list) {
    const place = /-->\s*(?:\S*\/)?([\w-]+\.blood):(\d+):(\d+)/.exec(d) ?? /(?:at|in) (?:\S*\/)?([\w-]+\.blood):(\d+):(\d+)/.exec(d);
    const f = place && blood.find((b) => b.name === place[1]);
    const lines = d.split('\n'), hint = lines.filter((l) => /^\s*(hint|help|fix|note):/.test(l)).map((l) => l.trim().replace(/^(hint|help|fix):\s*/, ''));
    const code = /rejected ([a-z_]+)/.exec(d)?.[1] ?? '';
    if (!f) { out.push(d.trim()); continue; }
    const at = offset(f.text, +place[2], +place[3]), s = f.map.find((m) => at >= m.from && at < m.to) ?? f.map[f.map.length - 1];
    const spot = s.exact ? s.at + (at - s.from) : s.at;
    const message = clean(strip(lines[0]));
    const more = advice(code, message, d);
    const text = say({ file: s.file, at: spot, message: more?.message ?? message, fix: more?.fix ?? (hint.join(' ') || undefined) });
    if (!seen.has(text)) { seen.add(text); out.push(text); }
  }
  return out;
}
const offset = (text, line, col) => { let at = 0; for (let i = 1; i < line; i++) at = text.indexOf('\n', at) + 1; return at + Buffer.from(text.slice(at, text.indexOf('\n', at) < 0 ? undefined : text.indexOf('\n', at))).subarray(0, col - 1).toString().length; };
/** The names that only the compiler's own code uses mean nothing to the person who wrote the app. */
const clean = (m) => m.replace(/app\.(flinch_draw_)?/g, '').replace(/FlinchPart\./g, '').replace(/live\.own/g, 'a copy').replace(/ \((app|live)\/\w+\.blood\)/g, '');

/** Blood's words for mistakes that mean something particular here. */
function advice(code, message) {
  if (code === 'cannot_mutate_immutable_borrow') return { message: 'this can\'t change what it was only given to read', fix: 'write `mut` before the parameter, here and where it\'s called: `fn add(mut state: State)` and `add(mut state)`. Only an event can call it: a component shows the state and never changes it' };
  return null;
}
