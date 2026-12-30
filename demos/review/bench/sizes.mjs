// Makes the smaller and larger reviews for the growth measurements, from the real one.
// node bench/sizes.mjs FOLDER   writes quarter.json, half.json and four.json
import { readFileSync, writeFileSync } from 'node:fs';
const full = JSON.parse(readFileSync('data/diff.json', 'utf8'));
const make = (files) => { const lines = [], out = []; for (const f of files) { const start = lines.length; lines.push(...full.lines.slice(f.start, f.end)); out.push({ ...f, start, end: lines.length }); } return { ...full, files: out, lines }; };
const every = (n) => full.files.filter((_, i) => i % n === 1);
const cuts = { quarter: every(4), half: every(2), four: [0, 1, 2, 3].flatMap((k) => full.files.map((f) => ({ ...f, path: k ? `copy-${k}/${f.path}` : f.path }))) };
for (const [name, files] of Object.entries(cuts)) { const d = make(files); if (process.argv[2]) writeFileSync(`${process.argv[2]}/${name}.json`, JSON.stringify(d)); console.log(name, d.lines.length, 'rows'); }
