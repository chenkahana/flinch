import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const out = {}, wasm = await readFile(process.argv[2] ?? 'out/review.wasm');
for (const [name, entry] of [['react-old', 'react-old.jsx'], ['react-new', 'react-new.jsx'], ['react-new-virtual', 'react-new-virtual.jsx'], ['blood', 'blood-entry.js']]) {
  await build({ entryPoints: [`src/${entry}`], outfile: `build/${name}.js`, bundle: true, minify: true, format: 'esm', target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none' });
  const parts = [await readFile(`build/${name}.js`), ...(name === 'blood' ? [wasm] : [])];
  out[name] = { raw: parts.reduce((n, p) => n + p.length, 0), gzip: parts.reduce((n, p) => n + gzipSync(p, { level: 9 }).length, 0) };
}
await writeFile('results/sizes.json', JSON.stringify(out, null, 1));
console.table(out);
