// The guide's app and the README's must build and work exactly as they're printed.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from '../build.mjs';
const guide = readFileSync(new URL('../../GUIDE.md', import.meta.url), 'utf8');
const dir = mkdtempSync(path.join(tmpdir(), 'flinch-guide-'));
mkdirSync(dir + '/src');
writeFileSync(dir + '/src/app.flinch', /```flinch\n([\s\S]*?)```/.exec(guide)[1] + '\ntest "adds up" { add(); assert total() == 1250 }\n');
const r = build(dir, { test: true });
console.log(r.ok ? 'ok   the guide\'s app builds, and its test passes: ' + dir : r.errors.join('\n\n'));
const front = mkdtempSync(path.join(tmpdir(), 'flinch-readme-'));
mkdirSync(front + '/src');
writeFileSync(front + '/src/app.flinch', /```rust\n([\s\S]*?)```/.exec(readFileSync(new URL('../../README.md', import.meta.url), 'utf8'))[1] + '\ntest "adds" { state.draft = "x"; add(); assert state.todos.len() == 1 && state.draft == "" }\n');
const f = build(front, { test: true });
console.log(f.ok ? 'ok   the README\'s app builds, and its test passes' : f.errors.join('\n\n'));
process.exit(r.ok && f.ok ? 0 : 1);
