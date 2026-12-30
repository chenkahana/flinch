// Makes dist/public/flinch: the folder to put under frameworks/keyed in a copy of the public benchmark, to run its own Chrome test.
import { build } from 'esbuild'; import { mkdir, writeFile, copyFile } from 'node:fs/promises';
const D = 'dist/public/flinch'; await mkdir(`${D}/dist`, { recursive: true });
await writeFile('entries/public.js', "import { open } from '../src/host.js';\nimport { page } from '../src/page.js';\nWebAssembly.compileStreaming(fetch('dist/table.wasm')).then((m) => open(m, document.getElementById('main'), page, (Math.random() * 0xffffffff) >>> 0));\n");
await build({ entryPoints: ['entries/public.js'], outfile: `${D}/dist/main.js`, bundle: true, minify: true, format: 'iife', target: 'es2022' });
await copyFile('out/table-fixed.wasm', `${D}/dist/table.wasm`);
await writeFile(`${D}/index.html`, '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Flinch-"keyed"</title>\n<link href="/css/currentStyle.css" rel="stylesheet">\n</head>\n<body>\n<div id="main"></div>\n<script src="dist/main.js"></script>\n</body>\n</html>\n');
await writeFile(`${D}/package.json`, JSON.stringify({ name: 'js-framework-benchmark-flinch', version: '0.0.0', private: true, 'js-framework-benchmark': { frameworkVersion: '0.0.0', language: 'Blood', issues: [] }, scripts: { dev: 'exit 0', 'build-prod': 'exit 0' } }, null, 2) + '\n');
await writeFile(`${D}/package-lock.json`, JSON.stringify({ name: 'js-framework-benchmark-flinch', version: '0.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: 'js-framework-benchmark-flinch', version: '0.0.0' } } }, null, 2) + '\n');
