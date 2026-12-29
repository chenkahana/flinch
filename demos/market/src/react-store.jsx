// React tuned by hand for this exact page: prices live outside React, each row subscribes to its
// own price, the sum is kept up to date by hand, and row elements are reused while scrolling.
import { memo, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ROW_HEIGHT, randomizer, makeItems, moves, money, percent, direction, ran, countRun } from './data.js';

function makeStore(items) {
  const listeners = new Map();
  const values = new Map();
  let total = 0;
  for (const x of items) total += x.price;
  values.set('total', total).set('ticks', 0).set('top', 0);
  const emit = (key) => { const set = listeners.get(key); if (set) for (const f of set) f(); };
  return {
    items,
    value: (key) => values.get(key),
    set(key, v) { if (values.get(key) !== v) { values.set(key, v); emit(key); } },
    move(i, by) {
      const x = items[i], price = Math.max(1, x.price + by);
      if (price === x.price) return;
      total += price - x.price;
      x.price = price;
      emit(i);
    },
    done() { this.set('total', total); this.set('ticks', values.get('ticks') + 1); },
    subscribe(key, f) {
      let set = listeners.get(key);
      if (!set) listeners.set(key, (set = new Set()));
      set.add(f);
      return () => { set.delete(f); if (set.size === 0) listeners.delete(key); };
    },
  };
}
const useValue = (store, key) => useSyncExternalStore((f) => store.subscribe(key, f), () => store.value(key));
const usePrice = (store, i) => {
  // A stable subscribe function, so React doesn't resubscribe on every run.
  const item = store.items[i];
  item.subscribe ??= (f) => store.subscribe(i, f);
  item.read ??= () => item.price;
  return useSyncExternalStore(item.subscribe, item.read);
};
const Row = memo(function Row({ store, i }) {
  countRun();
  const price = usePrice(store, i);
  const { id, name, open } = store.items[i];
  return (
    <div className="row" style={{ transform: `translateY(${id * ROW_HEIGHT}px)` }}>
      <span className="id">{id}</span>
      <span className="name">{name}</span>
      <span className="price">{money(price)}</span>
      <span className={direction(price, open)}>{percent(price, open)}</span>
    </div>
  );
});
const Header = memo(function Header({ store }) {
  countRun();
  return (
    <div className="head">
      <b className="total">{money(useValue(store, 'total'))}</b>
      <span className="ticks">{useValue(store, 'ticks')}</span>
    </div>
  );
});
const Rows = memo(function Rows({ store, slots }) {
  countRun();
  const top = useValue(store, 'top');
  const turn = top % slots, list = [];
  for (let s = 0; s < slots; s++) list.push(<Row key={s} store={store} i={s >= turn ? top - turn + s : top - turn + s + slots} />);
  return <div className="rows">{list}</div>;
});
export function open(container, { rows, slots, seed }) {
  const next = randomizer(seed);
  const store = makeStore(makeItems(rows, next));
  const root = createRoot(container);
  const sync = (f) => { ran.n = 0; flushSync(f); page.count.drawn = ran.n; };
  const page = {
    count: { drawn: 0 },
    tick(n) { const m = moves(n, rows, next); sync(() => { for (let k = 0; k < m.length; k += 2) store.move(m[k], m[k + 1]); store.done(); }); },
    scroll(top) { sync(() => store.set('top', Math.min(top, rows - slots))); },
    poke(row) { sync(() => { store.move(row, 100); store.done(); }); },
    close() { root.unmount(); },
  };
  sync(() => root.render(<><Header store={store} /><Rows store={store} slots={slots} /></>));
  return page;
}
