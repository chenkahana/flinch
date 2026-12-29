// The same made-up market as market.blood, for the JavaScript pages.
export const ROW_HEIGHT = 44;
const FIRST = ['Amber','Birch','Cedar','Dune','Ember','Fern','Gale','Harbor','Iris','Juno','Kestrel','Lumen','Maple','Nova','Onyx','Pearl'];
const SECOND = ['Foods','Rail','Labs','Energy','Motors','Paper','Optics','Marine','Health','Steel','Air','Seeds','Media','Glass','Robotics','Bank'];

export function randomizer(seed) {
  let m = seed | 0;
  return () => { m ^= m << 13; m ^= m >>> 17; m ^= m << 5; return m >>> 0; };
}
export function makeItems(rows, next) {
  const items = new Array(rows);
  for (let i = 0; i < rows; i++) {
    const price = 1000 + (next() % 99000);
    items[i] = { id: i, name: `${FIRST[i % 16]} ${SECOND[Math.floor(i / 16) % 16]}`, price, open: price };
  }
  return items;
}
const two = (n) => (n < 10 ? '0' + n : '' + n);
export const money = (cents) => `${Math.floor(cents / 100)}.${two(cents % 100)}`;
export function percent(price, open) {
  const p = Math.trunc(((price - open) * 10000) / open);
  return (p < 0 ? '-' : '+') + money(Math.abs(p)) + '%';
}
export const direction = (price, open) => (price > open ? 'chg up' : price < open ? 'chg down' : 'chg');
const buffer = new Int32Array(200000);
/** Fills a reused list with the next `n` price moves (row, change, row, change, ...), in the
    order the Blood page makes them. Reusing it keeps the made-up data from costing the page time. */
export function moves(n, rows, next) {
  for (let k = 0; k < n; k++) { buffer[2 * k] = next() % rows; buffer[2 * k + 1] = (next() % 201) - 100; }
  return buffer.subarray(0, 2 * n);
}
// How many components ran since the last reset.
export const ran = { n: 0 };
export function countRun() { ran.n++; }
