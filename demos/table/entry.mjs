// Opens one entry in a document, the way its own index.html would.
import { readFile } from 'node:fs/promises';
const here = new URL('./dist/', import.meta.url);
const pages = JSON.parse(await readFile(new URL('pages.json', here), 'utf8'));
export const names = Object.keys(pages);
export async function load(name) {
  const file = name === 'flinch-today' ? 'flinch-old-host' : name.startsWith('flinch') ? 'flinch' : name;
  const code = await readFile(new URL(`${file}.js`, here), 'utf8');
  let module; if (name === 'wasm-bindgen' || name.startsWith('flinch')) module = await WebAssembly.compile(await readFile(new URL(`${name}.wasm`, here)));
  return { html: pages[name], code, module };
}
/** Runs the entry's script. `g` is the global object it should see. */
export async function start(e, run) {
  if (!e.module) { run(e.code); return null; }
  if (e.code.includes('rustEntry')) { await run(`${e.code};rustEntry`).start(e.module); return null; }
  return run(`${e.code};flinchEntry`).start(e.module);
}
