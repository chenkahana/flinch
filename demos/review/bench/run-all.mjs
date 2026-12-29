// Runs the versions in turn, one process at a time, and keeps every raw result.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
const [file, engine, mode, rounds, ...names] = process.argv.slice(2);
writeFileSync(file, '');
for (let r = 0; r < +rounds; r++) for (let i = 0; i < names.length; i++) {
  const name = names[(i + r) % names.length], flags = engine === 'node' ? ['--expose-gc', '--max-old-space-size=8000'] : ['--expose-gc'];
  let line;
  try { line = { round: r, engine, ...JSON.parse(execFileSync(engine, [...flags, 'bench/run-one.mjs', name, mode], { encoding: 'utf8', maxBuffer: 1e8 })) }; }
  catch (e) { line = { round: r, engine, name, mode, error: String(e.message).slice(0, 400) }; }
  appendFileSync(file, JSON.stringify(line) + '\n');
}
