// Mistakes that people and AIs make. Each must be refused, at the right line, with words that say what to write.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from '../build.mjs';
const APP = `struct Row { id: u32, name: str }
state {
    rows: Vec<Row> = [Row { id: 1, name: "a" }]
    q: str = ""
    n: u32 = 0
}
fn add(mut state: State) { state.n += 1 }
component App() {
    <main>
        <button onclick={add(mut state)}>{state.n}</button>
        {for r in state.rows { <Line key={r.id} row={r} /> }}
    </main>
}
component Line(row: Row) { <p>{row.name}</p> }
`;
const cases = [
  ['a component changes the state', '<p>{row.name}</p>', '<p>{state.n += 1}</p>', 'showing the page can\'t change the state', 'onclick='],
  ['a component calls what changes the state', '<p>{row.name}</p>', '<p>{add(mut state)}</p>', 'showing the page can\'t change the state', 'event'],
  ['a function changes what it only reads', 'fn add(mut state: State)', 'fn add(state: State)', 'state', 'mut'],
  ['a field that isn\'t there', '{state.n}', '{state.total}', 'the state has no `total`', 'it has rows, q, n'],
  ['no first value', 'n: u32 = 0', 'n: u32', '`n` has no first value', 'n: u32 = ...'],
  ['no key', '<Line key={r.id} row={r} />', '<Line row={r} />', 'repeated and has no key', '<Line key={r.id}>'],
  ['a missing value', '<Line key={r.id} row={r} />', '<Line key={r.id} />', '<Line> is missing row', 'row: Row'],
  ['an unknown value', 'row={r} />', 'row={r} on={true} />', 'Line has no value called on', 'it takes row: Row'],
  ['a value of the wrong type', 'row={r} />', 'row={r.id} />', 'Row', ''],
  ['an unknown component', '<Line key', '<Lime key', 'there is no component Lime', 'App, Line'],
  ['a tag left open', '</button>', '', "</main> doesn't close <button>", '</button> first'],
  ['a brace left open', '{row.name}</p>', '{row.name</p>', '{', ''],
  ['React: className', '<p>', '<p className="x">', 'there is no className', 'class='],
  ['React: onClick', 'onclick={add(mut state)}', 'onClick={add(mut state)}', 'there is no onClick', 'onclick='],
  ['React: an arrow function', 'onclick={add(mut state)}', 'onclick={() => add(mut state)}', 'not as a function', 'event'],
  ['React: return', '    <main>', '    return (\n    <main>', 'there is no `return`', 'delete'],
  ['Svelte: on:click', 'onclick={add', 'on:click={add', 'there is no on:click', 'onclick='],
  ['Svelte: bind', '{state.n}</button>', '{state.n}</button><input bind:value={state.q} />', 'there is no bind:value', 'bind={state.q}'],
  ['Vue: @click', 'onclick={add', '@click={add', 'there is no @click', 'onclick='],
  ['class with a hole in plain text', '<p>', '<p class="row {row.name}">', 'plain text here', 'class={"row ${row.name}"}'],
  ['an input nobody can type in', '{state.n}</button>', '{state.n}</button><input value={state.q} />', 'nobody could type', 'bind={state.q}'],
  ['onchange on a text input', '{state.n}</button>', '{state.n}</button><input onchange={state.q = event.value} />', 'only when it loses focus', 'oninput='],
  ['two outer elements', '<p>{row.name}</p>', '<p>a</p><p>b</p>', 'exactly one element', '<div>'],
  ['no App', 'component App()', 'component Page()', 'there is no component App', 'component App()'],
  ['let mut', '    <main>', '    let mut x = 1\n    <main>', '`let mut`', '`let`'],
  ['children', '<Line key={r.id} row={r} />', '<Line key={r.id} row={r}>x</Line>', "can't have anything inside", '/>'],
  ['+ on text', '{row.name}', '{"a" + row.name}', '', ''],
  ['numbers that don\'t mix', '{state.n}', '{state.n + state.rows.len()}', 'u32', ''],
  ['a method that isn\'t there', '{row.name}', '{row.name.toUpperCase()}', 'toUpperCase', ''],
  ['a match that misses a case', '{row.name}', '{match row.id == 1 { true => <b>x</b> }}', '', ''],
  ['an import', 'struct Row', 'import x\nstruct Row', 'there is no `import`', 'delete'],
  ['an item that isn\'t in the state is changed', '{for r in state.rows { <Line key={r.id} row={r} /> }}', '{for r in [Row { id: 1, name: "" }] { <a key={r.id} onclick={r.name = "b"}>x</a> }}', '`r` is a copy', 'x.name = ...'],
  ['an item\'s key is changed', '<p>{row.name}</p>', '<p onclick={row.id = 9}>{row.name}</p>', 'says which item this is', 'state.rows'],
  ['bind and value', '{state.n}</button>', '{state.n}</button><input value="x" bind={state.q} />', 'bind does what value is for', 'delete value'],
  ['bind on what isn\'t an input', '<p>{row.name}</p>', '<p bind={state.q}>{row.name}</p>', '<p> has nothing to bind', 'an input'],
  ['bind on a number', '{state.n}</button>', '{state.n}</button><input bind={state.n} />', 'u32', ''],
  ['a function changes a copy', 'state.n += 1 }', 'let r = state.rows[0]\n    r.name = "b" }', '`r` is a copy', 'state.LIST[i].name = ...'],
  ['a function changes what `find` found', 'state.n += 1 }', 'if state.rows.find { r => r.id == 1 } is .Some(r) { r.name = "b" } }', '`r` is a copy', 'for x in mut state.LIST'],
  ['the whole state replaced', 'state.n += 1 }', 'state = State { rows: [] } }', 'can\'t be replaced as a whole', 'state.rows = ...'],
  ['two states', 'component Line', 'state { z: u32 = 0 }\ncomponent Line', 'two `state` blocks', 'keep one'],
];
const dir = mkdtempSync(path.join(tmpdir(), 'flinch-mistakes-')); mkdirSync(dir + '/src');
const attempt = (text) => { writeFileSync(dir + '/src/app.flinch', text); return build(dir, { checkOnly: true }); };
let bad = 0;
const base = attempt(APP); if (!base.ok) { console.log(base.errors.join('\n\n')); process.exit(1); }
for (const [name, from, to, message, fix] of cases) {
  const at = APP.indexOf(from); if (at < 0) throw new Error(`"${from}" isn't in the app`);
  const text = APP.replace(from, () => to), r = attempt(text), said = r.errors[0] ?? '';
  let same = 0; while (APP[same] === text[same]) same++;
  const line = text.slice(0, same).split('\n').length, near = [...said.matchAll(/^src\/app\.flinch:(\d+)/gm)].some((m) => Math.abs(m[1] - line) <= 2) || name === 'no App';
  const ok = !r.ok && said.includes(message) && said.includes(fix) && near && !/flinch_|FlinchPart|\.blood/.test(said);
  if (!ok) { bad++; console.log(`FAIL ${name} (line ${line})\n${r.ok ? '  it was accepted' : said.replace(/^/gm, '  ')}`); }
  else if (process.argv[2] === 'show') console.log(`${name}\n${said.replace(/^/gm, '  ')}\n`);
}
console.log(bad ? `${bad} of ${cases.length} failed` : `ok   ${cases.length} mistakes are refused, each at its line`);
process.exit(bad ? 1 : 0);
