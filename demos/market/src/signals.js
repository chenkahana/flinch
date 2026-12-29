// The same idea as the Blood core, in plain JavaScript: Preact's signals library tracks the reads
// and each row writes its own text. It shows how much of any difference is the idea, not Blood.
import { signal, effect, batch } from '@preact/signals-core';
import { ROW_HEIGHT, randomizer, makeItems, moves, money, percent, direction } from './data.js';

export function open(container, { rows, slots, seed }) {
  const document = container.ownerDocument;
  const next = randomizer(seed);
  const items = makeItems(rows, next);
  let total = 0, ran = 0;
  for (const x of items) { total += x.price; x.price = signal(x.price); }
  const sum = signal(total), ticks = signal(0), top = signal(0);
  const make = (tag, cls, into) => {
    const el = document.createElement(tag);
    el.className = cls;
    into.appendChild(el);
    return el;
  };
  const field = (tag, cls, into) => {
    const el = make(tag, cls, into), text = document.createTextNode('');
    el.appendChild(text);
    let last = '';
    return { el, set(s) { if (s !== last) text.nodeValue = last = s; } };
  };
  const stops = [];
  const head = make('div', 'head', container);
  const totalText = field('b', 'total', head), tickText = field('span', 'ticks', head);
  stops.push(effect(() => { ran++; totalText.set(money(sum.value)); tickText.set(`${ticks.value}`); }));
  const list = document.createElement('div');
  list.className = 'rows';
  const shown = Array.from({ length: slots }, (_, s) => signal(s));
  stops.push(effect(() => {
    const t = top.value, turn = t % slots;
    for (let s = 0; s < slots; s++) shown[s].value = s >= turn ? t - turn + s : t - turn + s + slots;
  }));
  for (let s = 0; s < slots; s++) {
    const el = make('div', 'row', list);
    const id = field('span', 'id', el), name = field('span', 'name', el), price = field('span', 'price', el), chg = field('span', 'chg', el);
    let at = -1, cls = 'chg';
    stops.push(effect(() => {
      ran++;
      const i = shown[s].value, x = items[i], p = x.price.value;
      if (i !== at) { at = i; el.style.transform = `translateY(${i * ROW_HEIGHT}px)`; }
      id.set(`${i}`); name.set(x.name); price.set(money(p)); chg.set(percent(p, x.open));
      const c = direction(p, x.open);
      if (c !== cls) chg.el.className = cls = c;
    }));
  }
  container.appendChild(list);
  const move = (i, by) => {
    const x = items[i].price, old = x.peek(), p = Math.max(1, old + by);
    total += p - old;
    x.value = p;
  };
  const run = (f) => { ran = 0; batch(f); page.count.drawn = ran; };
  const page = {
    count: { drawn: ran },
    tick(n) { const m = moves(n, rows, next); run(() => { for (let k = 0; k < m.length; k += 2) move(m[k], m[k + 1]); sum.value = total; ticks.value++; }); },
    scroll(t) { run(() => { top.value = Math.min(t, rows - slots); }); },
    poke(row) { run(() => { move(row, 100); sum.value = total; ticks.value++; }); },
    close() { for (const f of stops) f(); },
  };
  return page;
}
