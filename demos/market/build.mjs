// Builds each rival as its own production file and prints download sizes.
import { build } from 'esbuild';
import { compiler } from './compiler-plugin.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync, brotliCompressSync } from 'node:zlib';
const sizes = {};
for (const [name, entry] of [['react-memo', 'src/react-memo.jsx'], ['react-compiler', 'src/react-compiler.jsx'], ['react-store', 'src/react-store.jsx'], ['signals', 'src/signals.js'], ['blood', 'src/blood-entry.js']]) {
  await build({ entryPoints: [entry], outfile: `build/${name}.js`, bundle: true, minify: true, format: 'esm', target: 'es2022',
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, plugins: [compiler], legalComments: 'none' });
  sizes[name] = await readFile(`build/${name}.js`);
}
const wasm = await readFile(process.argv[2] ?? 'out/market.wasm');
const row = (parts) => ({ raw: parts.reduce((a, b) => a + b.length, 0), gzip: parts.reduce((a, b) => a + gzipSync(b, { level: 9 }).length, 0), brotli: parts.reduce((a, b) => a + brotliCompressSync(b).length, 0) });
const out = Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, row(k === 'blood' ? [v, wasm] : [v])]));
await writeFile('results/sizes.json', JSON.stringify(out, null, 1));
console.table(out);
