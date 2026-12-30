import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const out = {}, wasm = { blood: 'out/review.wasm', 'blood-web-view': 'out/review_view.wasm', 'blood-web-slots': 'out/review_slots.wasm' };
for (const [name, entry] of [['react-old', 'react-old.jsx'], ['react-new', 'react-new.jsx'], ['react-new-virtual', 'react-new-virtual.jsx'], ['blood', 'blood-entry.js'], ['blood-web-view', 'blood-web-view.js'], ['blood-web-slots', 'blood-web-slots.js']]) {
  await build({ entryPoints: [`src/${entry}`], outfile: `build/${name}.js`, bundle: true, minify: true, format: 'esm', target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none' });
  const parts = [await readFile(`build/${name}.js`), ...(wasm[name] ? [await readFile(wasm[name])] : [])];
  out[name] = { raw: parts.reduce((n, p) => n + p.length, 0), gzip: parts.reduce((n, p) => n + gzipSync(p, { level: 9 }).length, 0) };
}
await writeFile('build/sizes.json', JSON.stringify(out, null, 1));
console.table(out);
