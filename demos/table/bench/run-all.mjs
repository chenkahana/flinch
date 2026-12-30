// Every entry in turn, each in a fresh process, one at a time. node bench/run-all.mjs FILE node|bun ROUNDS NAME...
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
const [file, engine, rounds, ...names] = process.argv.slice(2);
writeFileSync(file, '');
for (let r = 0; r < +rounds; r++) for (let i = 0; i < names.length; i++) {
  const name = names[(i + r) % names.length]; let line;
  try { line = { round: r, engine, ...JSON.parse(execFileSync(engine, ['--expose-gc', 'bench/run-one.mjs', name, '10'], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] })) }; }
  catch (e) { line = { round: r, engine, name, error: String(e.stderr || e.message).slice(-600) }; }
  appendFileSync(file, JSON.stringify(line) + '\n');
}
