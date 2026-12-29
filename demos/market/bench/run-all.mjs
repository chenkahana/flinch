// Runs every version several times, interleaved, one process at a time, and keeps every raw result.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
const [file, engine, dom, rows, slots, rounds] = process.argv.slice(2);
const names = ['react-memo', 'react-compiler', 'react-store', 'signals', 'blood'];
writeFileSync(file, '');
for (let r = 0; r < +rounds; r++) {
  for (let i = 0; i < names.length; i++) {
    const name = names[(i + r) % names.length];
    const flags = engine === 'node' ? ['--expose-gc'] : ['--expose-gc'];
    try {
      const text = execFileSync(engine, [...flags, 'bench/run-one.mjs', name, dom, rows, slots], { encoding: 'utf8', maxBuffer: 1e8 });
      appendFileSync(file, JSON.stringify({ round: r, engine, dom, rows: +rows, slots: +slots, ...JSON.parse(text) }) + '\n');
    } catch (e) { appendFileSync(file, JSON.stringify({ round: r, name, error: String(e.message).slice(0, 300) }) + '\n'); }
  }
}
