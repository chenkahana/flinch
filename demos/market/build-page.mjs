// Builds the files that the demo page loads: every version in one script, and the Blood module.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { compiler } from './compiler-plugin.mjs';
await build({ entryPoints: ['src/all.js'], outfile: 'page/versions.js', bundle: true, minify: true, format: 'iife', globalName: 'versions',
  target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, plugins: [compiler], legalComments: 'inline' });
const wasm = await readFile(process.argv[2] ?? 'out/market.wasm');
await writeFile('page/blood-module.js', `// market.wasm, built from the Blood source, as text.\nconst BLOOD_MODULE = '${wasm.toString('base64')}';\n`);
