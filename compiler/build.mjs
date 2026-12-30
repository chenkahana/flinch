// Builds an app: reads src/*.flinch, writes Blood, runs the Blood compiler, and says what's wrong in
// terms of the .flinch files.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { transformSync } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { FlinchError } from './lex.mjs';
import { parseFile } from './parse.mjs';
import { compile } from './emit.mjs';
import { explain } from './explain.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// In index.html, `flinch build` puts the HTML of the first page here.
const FIRST = '<!--flinch-->';
const CORE = path.join(HERE, '../core/live');
export const blood = () => process.env.BLOOD ?? [path.join(process.env.HOME ?? '', '.blood/bin/blood')].find((p) => existsSync(p)) ?? 'blood';

/** Returns { ok, errors: [text], dist }. */
export function build(dir, { release = false, test = false, checkOnly = false } = {}) {
  dir = path.resolve(dir);
  const src = path.join(dir, 'src'), work = path.join(dir, '.flinch'), dist = path.join(dir, 'dist');
  if (!existsSync(src)) return { ok: false, errors: [`There is no src folder in ${dir}. An app is src/*.flinch; \`flinch new NAME\` starts one.`] };
  const files = readdirSync(src).filter((f) => f.endsWith('.flinch')).sort((a, b) => (b === 'app.flinch') - (a === 'app.flinch') || a.localeCompare(b)).map((name) => ({ name, path: `src/${name}`, text: readFileSync(path.join(src, name), 'utf8') }));
  if (!files.length) return { ok: false, errors: ['There is no .flinch file in src. Start with src/app.flinch.'] };
  let out;
  const wrong = [];
  for (const f of files) try { f.parts = parseFile(f); } catch (e) { if (!(e instanceof FlinchError)) throw e; wrong.push(e); f.parts = []; }
  if (wrong.length) return { ok: false, errors: wrong.map(say) };
  try { out = compile(files); } catch (e) { if (!e.errors) throw e; return { ok: false, errors: e.errors.map(say) }; }

  const app = path.join(work, 'app');
  mkdirSync(app, { recursive: true });
  for (const f of readdirSync(app)) if (f.endsWith('.blood')) rmSync(path.join(app, f));
  cpSync(CORE, path.join(work, 'live'), { recursive: true, filter: (f) => !f.endsWith('_tests.blood') });
  writeFileSync(path.join(work, 'workspace.blood'), 'Workspace { members: ["live", "app"] }\n');
  // The app takes `flinch_follow` from the host, which only the linker for the browser has to know.
  const describe = (link) => writeFileSync(path.join(app, 'package.blood'), `/// Written by the Flinch compiler.\nPackage {\n    name: "app"\n    version: "0.1.0"\n    entry: "app.root"\n    deps: [Dep { name: "live", allow_ffi: true }]\n    caps: []\n    test_caps: []\n    ffi: Ffi { symbols: ["flinch_*"]${link} }\n}\n`);
  describe('');
  for (const b of out.blood) writeFileSync(path.join(app, b.name), b.text);

  const run = (args) => { const r = spawnSync(blood(), args, { cwd: work, encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.error) throw new Error(r.error.code === 'ENOENT' ? 'The Blood compiler isn\'t installed. Install version 0.0.26 from https://github.com/anomalyco/blood, or set BLOOD to its place.' : r.error.message); return r; };
  const checked = run(['check', 'app', '--json', '--all-errors']);
  if (checked.status !== 0) return { ok: false, errors: explain(checked.stdout, checked.stderr, out.blood, say) };
  if (test && files.some((f) => /^\s*test "/m.test(f.text))) {
    const t = run(['test', 'app']);
    if (t.status !== 0) return { ok: false, errors: [(t.stdout + t.stderr).trim()] };
  }
  if (checkOnly) return { ok: true, errors: [] };
  describe(', common: Link { ld_flags: ["--allow-undefined"] }');
  mkdirSync(dist, { recursive: true });
  const wasm = path.join(dist, 'app.wasm');
  const made = run(['build', 'app.root', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '-o', wasm, ...(release ? ['--opt', 'z', '--lto', 'full'] : [])]);
  if (made.status !== 0) return { ok: false, errors: explain('', made.stdout + made.stderr, out.blood, say) };
  const page = { templates: out.templates, names: out.names, css: out.css, events: out.events, messages: out.messages.map((m) => m.name) };
  const script = `// Written by the Flinch compiler. \`mount(element)\` starts the app and returns { send, close }.
${readFileSync(path.join(HERE, 'host.js'), 'utf8').replace(/^export /gm, '')}
const page = ${JSON.stringify(page)}, url = new URL('./app.wasm', import.meta.url);
async function load() {
  if (url.protocol === 'file:') return WebAssembly.compile(await (await import('node:fs/promises')).readFile(url));
  // Compiles while it downloads. A server that sends another type than application/wasm can't have that.
  return WebAssembly.compileStreaming(fetch(url)).catch(async () => WebAssembly.compile(await (await fetch(url)).arrayBuffer()));
}
let module;
export const mount = async (element) => start(await (module ??= load()), page, element);
`;
  rmSync(path.join(dist, 'flinch.js'), { force: true });   // From before the two were one file.
  writeFileSync(path.join(dist, 'app.js'), release ? transformSync(script, { minify: true, format: 'esm', target: 'es2022' }).code : script);
  const shell = path.join(dir, 'index.html');
  if (existsSync(shell)) {
    let html = readFileSync(shell, 'utf8');
    if (html.includes(FIRST)) {
      const first = spawnSync(process.execPath, [path.join(HERE, 'first-page.mjs'), path.join(dist, 'app.js')], { encoding: 'utf8', maxBuffer: 1 << 28 });
      if (first.status !== 0) return { ok: false, errors: [`The app stops while it shows its first page.\n${first.stderr.trim()}`] };
      html = html.replace(FIRST, () => first.stdout);
    }
    writeFileSync(path.join(dist, 'index.html'), html);
  }
  return { ok: true, errors: [], dist };
}

/** One mistake: where it is, the line, and what to write instead. */
export function say({ file, at, message, fix }) {
  const before = file.text.slice(0, at), line = before.split('\n').length, col = at - before.lastIndexOf('\n'), text = file.text.split('\n')[line - 1] ?? '';
  return `${file.path}:${line}:${col}: ${message}\n    ${text.replace(/\t/g, ' ')}\n    ${' '.repeat(Math.max(0, col - 1))}^${fix ? `\n  fix: ${fix}` : ''}`;
}
