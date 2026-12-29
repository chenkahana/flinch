// What a browser has to download for each version, compressed, with every Blood module built for size.
// Run by `sh scripts/blood-web.sh sizes`.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const size = (...files) => files.reduce((n, f) => n + gzipSync(readFileSync(new URL(`../${f}`, import.meta.url)), { level: 9 }).length, 0);
const boot = '.blood-web/source/js/blood-boot.min.js', page = 'demos/review/build';
const out = {
  'react-new': size(`${page}/react-new.js`), 'react-new-virtual': size(`${page}/react-new-virtual.js`),
  'blood-web-view': size('.blood-web/review_view-small.wasm', boot), 'blood-web-slots': size('.blood-web/review_slots-small.wasm', boot),
  blood: size('.blood-web/review-small.wasm', `${page}/blood.js`),
};
writeFileSync(new URL('../demos/review/results/race-3-cloud/download.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(out);
