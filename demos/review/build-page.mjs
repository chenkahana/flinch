// Builds the files that the demo page loads: every version in one script, the Blood module, and the diff.
import { build } from 'esbuild';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
await build({ entryPoints: ['src/all.js'], outfile: 'page/versions.js', bundle: true, minify: true, format: 'iife', globalName: 'versions',
  target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'inline' });
const wasm = await readFile(process.argv[2] ?? 'out/review.wasm');
await writeFile('page/blood-module.js', `// review.wasm, built from the Blood source, as text.\nconst BLOOD_MODULE = '${wasm.toString('base64')}';\n`);
await copyFile('data/diff.json', 'page/diff.json');
