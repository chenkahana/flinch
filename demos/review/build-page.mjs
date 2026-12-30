// Builds the files that the demo page loads: every version in one script, the Blood module, and the diff.
import { build } from 'esbuild';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
await build({ entryPoints: ['src/all.js'], outfile: 'page/versions.js', bundle: true, minify: true, format: 'iife', globalName: 'versions',
  target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'inline' });
const text = async (file) => (await readFile(file)).toString('base64');
await writeFile('page/blood-module.js', `// The three pages built from Blood source, as text.\nconst BLOOD_MODULES = ${JSON.stringify({ blood: await text('out/review.wasm'), bloodWebView: await text('out/review_view.wasm'), bloodWebSlots: await text('out/review_slots.wasm') })};\n`);
await copyFile('data/diff.json', 'page/diff.json');
