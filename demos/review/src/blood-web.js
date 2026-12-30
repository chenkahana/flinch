// The two blood-web pages, on blood-web's own browser runtime (js/blood-core.js, MIT, Copyright (c) 2026 Anomaly).
import { createRuntime, mountIsland } from '../blood-web/blood-core.js';
import { pointerSteps, fire } from './drive.js';

const SCHEMA = 12574437607834469309n;                        // checked by a test in review_view

/** The props as blood-web sends them: the diff's JSON, whether to keep only visible rows, and the page height. */
function props(json, { virtual, tall }, head) {
  const out = new Uint8Array(head + 4 + json.length + 5), view = new DataView(out.buffer);
  if (head) view.setBigUint64(0, SCHEMA, true);
  view.setUint32(head, json.length, true);
  out.set(json, head + 4);
  out[head + 4 + json.length] = virtual ? 1 : 0;
  view.setUint32(head + 5 + json.length, tall, true);
  return out;
}
// One running copy of the module for every page opened from it, as blood-web does for its islands.
const running = new WeakMap();
let islands = 0;
function start(module) {
  let r = running.get(module);
  if (!r) {
    const e = new WebAssembly.Instance(module, {}).exports;
    if (e.__wasm_call_ctors) e.__wasm_call_ctors();
    running.set(module, r = createRuntime(e));
  }
  return r;
}
const opener = (name, head) => (container, data, options, module) => {
  const runtime = start(module), e = runtime.ex;
  const island = mountIsland(container, runtime, ++islands, name, props(data.bytes, options, head));
  const space = options.virtual ? container.querySelector('.space') : null;
  return {
    steps: pointerSteps,
    count: {},                                               // it doesn't say how many rows it drew
    scroll(top) { space.value = String(top); fire(space, 'input'); },
    memory: () => e.memory.buffer.byteLength,
    close() { island.unmount(); },
  };
};
export const openView = opener('review', 8);
export const openSlots = opener('review', 0);
