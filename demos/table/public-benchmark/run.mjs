#!/usr/bin/env node
// Runs the public js-framework-benchmark in a real Chrome, with its own driver, workload and scoring.
//
//   node demos/table/public-benchmark/run.mjs                  every entry, 5 rounds of 3
//   node demos/table/public-benchmark/run.mjs --only flinch,solid --rounds 2 --before main
//
// Each round runs every entry once per action, one after the other, and every other round goes
// backwards, so that a machine that slows down slows them all. `--before REF` adds the Flinch of that
// commit. Needs Chrome, Node 22, git and Blood 0.0.26. It works in .benchmark, which git ignores.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inTrace } from './trace.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '../../..'), WORK = path.join(ROOT, '.benchmark');
const BENCH = path.join(WORK, 'js-framework-benchmark'), KEYED = path.join(BENCH, 'frameworks/keyed'), DRIVER = path.join(BENCH, 'webdriver-ts');
const PINS = { 'krausest/js-framework-benchmark': 'b1b9f732a174c03f5bc9ecc8b1aeec89ff04b144', 'anomalyco/blood-web': '7455e0ebf55a8fe4691380ed100dc1eef2054687' };
const RIVALS = ['vanillajs', 'solid', 'svelte', 'vue', 'react-hooks', 'blood-web'];

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => { const [k, ...v] = a.trim().split(/[ =]/); return [k, v.join(' ') || true]; }));
const rounds = +(args.rounds ?? 5), count = +(args.count ?? 3), out = path.resolve(args.out ?? path.join(WORK, 'results.json'));
const entries = ['flinch', ...(args.before ? ['flinch-before'] : []), ...RIVALS].filter((e) => !args.only || e.startsWith('flinch') || args.only.split(',').includes(e));
const actions = (args.actions ?? '01_,02_,03_,04_,05_,06_,07_,08_,09_').split(',');

const sh = (cmd, cwd, more = {}) => { const r = spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', maxBuffer: 1 << 28, ...more }); if (r.status !== 0) throw new Error(`${cmd}\n${(r.stdout + r.stderr).slice(-3000)}`); return r.stdout; };
const BLOOD = process.env.BLOOD ?? path.join(process.env.HOME, '.blood/bin/blood');

function clone(repo, dir) {
  if (!existsSync(dir)) { mkdirSync(dir, { recursive: true }); sh(`git init -q && git remote add origin https://github.com/${repo}`, dir); }
  try { sh(`git cat-file -e ${PINS[repo]}`, dir); } catch { sh(`git fetch -q --depth 1 origin ${PINS[repo]}`, dir); }
  sh(`git checkout -q ${PINS[repo]}`, dir);
}

function flinch(name, root) {
  // The example, with the page that the benchmark's server and style sheet need.
  const app = path.join(WORK, 'app-' + name), to = path.join(KEYED, name);
  rmSync(app, { recursive: true, force: true });
  cpSync(path.join(root, 'examples/table/src'), path.join(app, 'src'), { recursive: true });
  cpSync(path.join(root, 'demos/table/public-benchmark/flinch.html'), path.join(app, 'index.html'));
  sh(`node "${path.join(root, 'compiler/cli.mjs')}" build`, app, { env: { ...process.env, BLOOD } });
  rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
  for (const f of readdirSync(path.join(app, 'dist'))) cpSync(path.join(app, 'dist', f), path.join(to, f));
  listing(name, 'flinch');
}
function listing(name, from) {
  for (const f of ['package.json', 'package-lock.json']) writeFileSync(path.join(KEYED, name, f), readFileSync(path.join(HERE, `${from}-${f}`), 'utf8').replaceAll(`js-framework-benchmark-${from}`, `js-framework-benchmark-${name}`));
}

function bloodWeb() {
  const src = path.join(WORK, 'blood-web'), to = path.join(KEYED, 'blood-web'), ours = path.join(src, 'examples/js-framework-benchmark');
  clone('anomalyco/blood-web', src);
  mkdirSync(ours, { recursive: true }); mkdirSync(to, { recursive: true });
  for (const f of ['table.blood', 'package.blood']) cpSync(path.join(HERE, f), path.join(ours, f));
  const space = path.join(src, 'workspace.blood'), text = readFileSync(space, 'utf8');
  if (!text.includes('js-framework-benchmark')) writeFileSync(space, text.replace(/members:\s*\[/, '$&"examples/js-framework-benchmark", '));
  sh(`"${BLOOD}" build table_bench.bw_call --emit cdylib --target wasm32-unknown-unknown --opt z --lto full -o "${to}/table.wasm"`, src);
  cpSync(path.join(src, 'js/blood-boot.min.js'), path.join(to, 'blood-boot.min.js')); cpSync(path.join(HERE, 'blood-web.html'), path.join(to, 'index.html'));
  listing('blood-web', 'blood-web');
}

function setup() {
  mkdirSync(WORK, { recursive: true });
  clone('krausest/js-framework-benchmark', BENCH);
  const quiet = { env: { ...process.env, CHROMEDRIVER_SKIP_DOWNLOAD: 'true', PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1' } };
  if (!existsSync(path.join(BENCH, 'server/node_modules'))) sh('npm ci', path.join(BENCH, 'server'), quiet);
  if (!existsSync(path.join(DRIVER, 'dist'))) sh('npm ci --ignore-scripts && npm run compile', DRIVER, quiet);
  for (const e of entries) {
    if (e === 'flinch') flinch(e, ROOT);
    else if (e === 'flinch-before') { const dir = path.join(WORK, 'before'); if (!existsSync(dir)) sh(`git worktree add --detach "${dir}" ${args.before}`, ROOT); sh(`git checkout -q --detach ${args.before}`, dir); if (!existsSync(path.join(dir, 'node_modules'))) symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules')); flinch(e, dir); }
    else if (e === 'blood-web') bloodWeb();
    else if (e !== 'vanillajs' && !existsSync(path.join(KEYED, e, 'node_modules'))) sh('npm ci && npm run build-prod', path.join(KEYED, e), quiet);
    console.log(`ready: ${e}`);
  }
}

const med = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

async function run() {
  const server = spawn('npm', ['start'], { cwd: path.join(BENCH, 'server'), stdio: 'ignore', detached: true });
  const all = {};
  try {
    for (let i = 0; ; i++) { try { if ((await fetch('http://localhost:8080/ls')).ok) break; } catch {} if (i > 60) throw new Error('The benchmark\'s server did not start.'); await new Promise((r) => setTimeout(r, 500)); }
    const chrome = args.chrome ? ` --chromeBinary "${args.chrome}"` : '', driver = (what, list, more) => sh(`npm run ${what} -- --headless${chrome} --framework ${list.map((e) => 'keyed/' + e).join(' ')} ${more}`, DRIVER);
    const keyed = driver('isKeyed', entries.filter((e) => e.startsWith('flinch')), '');
    console.log(keyed.split('\n').filter((l) => /keyed (for|benchmark)|non-keyed|ERROR/i.test(l)).join('\n'));
    for (let r = 0; r < rounds; r++) {
      const list = r % 2 ? [...entries].reverse() : entries;
      for (const a of [...actions, '40_']) for (const e of list) {
        rmSync(path.join(DRIVER, 'results'), { recursive: true, force: true }); rmSync(path.join(DRIVER, 'traces'), { recursive: true, force: true });
        driver('bench', [e], `--benchmark ${a} --count ${count}`);
        for (const f of readdirSync(path.join(DRIVER, 'results')).filter((f) => f.endsWith('.json'))) {
          const { benchmark, values } = JSON.parse(readFileSync(path.join(DRIVER, 'results', f), 'utf8')), to = ((all[benchmark] ??= {})[e] ??= {});
          for (const k in values) (to[k] ??= []).push(...values[k].values);
        }
        const traces = path.join(DRIVER, 'traces');
        if (a !== '40_') for (const f of readdirSync(traces)) for (const [k, v] of Object.entries(inTrace(JSON.parse(readFileSync(path.join(traces, f), 'utf8')).traceEvents))) { const to = ((Object.entries(all).find(([b]) => b.startsWith(a))[1][e].in ??= {})[k] ??= []); to.push(v); }
      }
      console.log(`round ${r + 1} of ${rounds}`);
    }
  } finally { try { process.kill(-server.pid); } catch {} }
  const browser = (() => { try { return sh(`"${args.chrome ?? 'google-chrome'}" --version`).trim(); } catch { return 'Chrome'; } })();
  return { date: new Date().toISOString().slice(0, 10), flinch: sh('git rev-parse HEAD', ROOT).trim(), before: args.before ? sh(`git rev-parse ${args.before}`, ROOT).trim() : null, benchmark: PINS['krausest/js-framework-benchmark'], browser, cpu: cpus()[0].model, rounds, count, results: all };
}

setup();
if (!args.setup) {
  const data = await run();
  writeFileSync(out, JSON.stringify(data));
  for (const [b, by] of Object.entries(data.results)) console.log(b.padEnd(24), Object.entries(by).map(([e, v]) => `${e} ${med(v.total ?? v.DEFAULT).toFixed(1)}`).join('  '));
  console.log(`Written to ${out}`);
}
