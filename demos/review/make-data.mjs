// Turns a real pull request into the one data file that every version loads.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import hljs from 'highlight.js/lib/common';
const [repo, commit, out] = process.argv.slice(2);
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 1e9 });
const text = git('show', commit, '--format=', '-U3', '--no-color', '--no-ext-diff');
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const paint = (code, js) => (code === '' ? '' : js ? hljs.highlight(code, { language: 'javascript', ignoreIllegals: true }).value.replace(/class="hljs-(\w+)[^"]*"/g, 'class="h-$1"') : escape(code));
const files = [], lines = [];
let file, a = 0, b = 0, gone = [], added = [];
const settle = () => { // pairs removed lines with added ones, side by side
  for (let i = 0; i < Math.max(gone.length, added.length); i++) {
    const l = gone[i], r = added[i];
    lines.push({ k: 2, a: l ? l[0] : 0, b: r ? r[0] : 0, l: l ? l[1] : '', r: r ? r[1] : '' });
  }
  gone = []; added = [];
};
const done = () => { settle(); if (file) file.end = lines.length; };
for (const line of text.split('\n')) {
  if (line.startsWith('diff --git')) { done(); file = { path: / b\/(.*)$/.exec(line)[1], adds: 0, dels: 0, start: lines.length, end: 0 }; files.push(file); file.head = true; continue; }
  const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
  if (m) { settle(); file.head = false; a = +m[1]; b = +m[2]; lines.push({ k: 0, a: 0, b: 0, l: escape(line), r: '' }); continue; }
  if (file.head || line === '' || line[0] === '\\') continue;
  const js = /\.(js|jsx|ts|tsx)$/.test(file.path), html = paint(line.slice(1), js);
  if (line[0] === '-') { if (added.length) settle(); gone.push([a++, html]); file.dels++; }
  else if (line[0] === '+') { added.push([b++, html]); file.adds++; }
  else { settle(); lines.push({ k: 1, a: a++, b: b++, l: html, r: html }); }
}
done();
for (const f of files) delete f.head;
const [hash, , title] = git('log', '-1', '--format=%H%n%an%n%s', commit).split('\n');
const data = { title, commit: hash, files: files.filter((f) => f.end > f.start), lines };
writeFileSync(out, JSON.stringify(data));
const sum = (k) => data.files.reduce((n, f) => n + f[k], 0);
const spans = lines.reduce((n, x) => n + (x.l.match(/<span/g)?.length ?? 0) + (x.r.match(/<span/g)?.length ?? 0), 0);
console.log(`${title}: ${data.files.length} files, +${sum('adds')} -${sum('dels')}, ${lines.length} rows, ${spans} colour spans, ${(JSON.stringify(data).length / 1e6).toFixed(1)} MB`);
