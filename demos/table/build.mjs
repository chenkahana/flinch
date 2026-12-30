// Bundles each entry of the public benchmark, from its own source at the pinned commit, into one function.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import babel from '@babel/core';
import { compile as svelte } from 'svelte/compiler';
import { compileScript, parse, compileTemplate } from '@vue/compiler-sfc';
const K = `${process.cwd()}/.benchmark/frameworks/keyed`;
const FL = process.cwd();
const lab = process.cwd();
const jsx = (preset, plugins) => ({ name: 'jsx', setup(b) { b.onLoad({ filter: /\.jsx$/ }, async (a) => ({ loader: 'js', contents: (await babel.transformAsync(await readFile(a.path, 'utf8'), { filename: a.path, babelrc: false, configFile: false, presets: preset, plugins })).code })); } });
const svelteLoad = { name: 'svelte', setup(b) { b.onLoad({ filter: /\.svelte$/ }, async (a) => ({ loader: 'js', contents: svelte(await readFile(a.path, 'utf8'), { filename: a.path, dev: false, generate: 'client' }).js.code })); } };
const vueLoad = { name: 'vue', setup(b) { b.onLoad({ filter: /\.vue$/ }, async (a) => {
  const { descriptor } = parse(await readFile(a.path, 'utf8'), { filename: a.path });
  const s = compileScript(descriptor, { id: 'app', inlineTemplate: true, isProd: true, vapor: descriptor.vapor });
  return { loader: 'js', contents: s.content, resolveDir: a.path.replace(/\/[^/]*$/, '') };
}); } };
const list = {
  'vanillajs': { in: `${K}/vanillajs/src/Main.js`, html: `${K}/vanillajs/index.html` },
  'vanillajs-lite': { in: `${K}/vanillajs-lite/src/Main.js`, html: `${K}/vanillajs-lite/index.html` },
  'alien-signals': { in: `${K}/alien-signals/src/index.js`, html: `${K}/alien-signals/public/index.html` },
  'blockdom': { in: `${K}/blockdom/app.js`, html: `${K}/blockdom/index.html` },
  'inferno': { in: `${K}/inferno/src/main.es6.js`, html: `${K}/inferno/index.html`, plugins: [jsx([], [['babel-plugin-inferno', { imports: true }]])], alias: { inferno: `${lab}/node_modules/inferno/dist/index.mjs` } },
  'solid': { in: `${K}/solid/src/main.jsx`, html: `${K}/solid/index.html`, plugins: [jsx([['solid', { omitNestedClosingTags: true }]], [])] },
  'svelte': { in: `${K}/svelte/src/main.js`, html: `${K}/svelte/index.html`, plugins: [svelteLoad] },
  'vue-vapor': { in: `${K}/vue-vapor/src/main.js`, html: `${K}/vue-vapor/index.html`, plugins: [vueLoad] },
  'react-hooks': { in: `${K}/react-hooks/src/main.jsx`, html: `${K}/react-hooks/index.html` },
};
await mkdir('dist', { recursive: true }); await mkdir('entries', { recursive: true });
const pages = {}, sizes = {};
const only = process.argv.slice(2);
for (const [name, e] of Object.entries(list)) {
  const r = await build({ entryPoints: [e.in], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none', jsx: 'automatic',
    nodePaths: [`${lab}/node_modules`], conditions: ['production', 'browser'], mainFields: ['module', 'main'], loader: { '.js': 'jsx' }, plugins: e.plugins ?? [], alias: e.alias ?? {},
    define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'false', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' } });
  const code = r.outputFiles[0].text;
  await writeFile(`dist/${name}.js`, code);
  sizes[name] = { raw: code.length, brotli: brotliCompressSync(code).length };
  pages[name] = (await readFile(e.html, 'utf8')).match(/<body[^>]*>([\s\S]*)<\/body>/)[1].replace(/<script[\s\S]*?<\/script>/g, '');
}
// The hand-written Rust entry, as its author built and committed it.
{ const dir = `${K}/wasm-bindgen/bundled-dist`, base = 'js-framework-benchmark-wasm-bindgen-c09c5ae7ae721ce5';
  const js = (await readFile(`${dir}/${base}.js`, 'utf8')), wasm = await readFile(`${dir}/${base}_bg.wasm`);
  await writeFile('entries/rust.js', `import init from ${JSON.stringify(`${dir}/${base}.js`)};\nexport const start = (module) => init(module);\n`);
  const r = await build({ entryPoints: ['entries/rust.js'], bundle: true, minify: true, format: 'iife', globalName: 'rustEntry', target: 'es2022', write: false, define: { 'import.meta.url': '"https://x.invalid/"' } });
  await writeFile('dist/wasm-bindgen.js', r.outputFiles[0].text); await writeFile('dist/wasm-bindgen.wasm', wasm);
  sizes['wasm-bindgen'] = { raw: js.length + wasm.length, brotli: brotliCompressSync(r.outputFiles[0].text).length + brotliCompressSync(wasm).length };
  pages['wasm-bindgen'] = (await readFile(`${dir}/index.html`, 'utf8')).match(/<body[^>]*>([\s\S]*)<\/body>/)[1].replace(/<script[\s\S]*?<\/script>/g, ''); }
for (const [file, host] of [['flinch', 'host'], ['flinch-old-host', 'host-today']]) {
  await writeFile(`entries/${file}.js`, `import { open } from ${JSON.stringify(`${FL}/src/${host}.js`)};\nimport { page } from ${JSON.stringify(`${FL}/src/page.js`)};\nexport const start = (module, seed = (Math.random() * 0xffffffff) >>> 0) => open(module, document.getElementById('main'), page, seed);\n`);
  const r = await build({ entryPoints: [`entries/${file}.js`], bundle: true, minify: true, format: 'iife', globalName: 'flinchEntry', target: 'es2022', write: false });
  await writeFile(`dist/${file}.js`, r.outputFiles[0].text);
  for (const v of (process.env.BUILDS ?? 'today,fixed').split(',').filter((v) => (v === 'today') === (host === 'host-today'))) {
    const wasm = await readFile(`${FL}/out/table-${v}.wasm`); await writeFile(`dist/flinch-${v}.wasm`, wasm); pages[`flinch-${v}`] = '<div id="main"></div>';
    sizes[`flinch-${v}`] = { raw: r.outputFiles[0].text.length + wasm.length, brotli: brotliCompressSync(r.outputFiles[0].text).length + brotliCompressSync(wasm).length };
  }
}
await writeFile('dist/pages.json', JSON.stringify(pages)); await writeFile('dist/sizes.json', JSON.stringify(sizes, null, 1));
console.table(sizes);
