// React the usual way: state in the top component, copied on change, with memo and useMemo by hand.
import { memo, useLayoutEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ROW_HEIGHT, randomizer, makeItems, moves, money, percent, direction, ran, countRun } from './data.js';

const Row = memo(function Row({ item }) {
  countRun();
  return (
    <div className="row" style={{ transform: `translateY(${item.id * ROW_HEIGHT}px)` }}>
      <span className="id">{item.id}</span>
      <span className="name">{item.name}</span>
      <span className="price">{money(item.price)}</span>
      <span className={direction(item.price, item.open)}>{percent(item.price, item.open)}</span>
    </div>
  );
});
const Header = memo(function Header({ items, ticks }) {
  countRun();
  const total = useMemo(() => items.reduce((sum, x) => sum + x.price, 0), [items]);
  return (
    <div className="head">
      <b className="total">{money(total)}</b>
      <span className="ticks">{ticks}</span>
    </div>
  );
});
function Market({ start, slots, connect }) {
  countRun();
  const [items, setItems] = useState(start);
  const [ticks, setTicks] = useState(0);
  const [top, setTop] = useState(0);
  useLayoutEffect(() => connect({
    apply(changes) {
      setItems((old) => {
        const items = old.slice();
        for (let k = 0; k < changes.length; k += 2) {
          const i = changes[k];
          items[i] = { ...items[i], price: Math.max(1, items[i].price + changes[k + 1]) };
        }
        return items;
      });
      setTicks((t) => t + 1);
    },
    setTop,
  }), [connect]);
  const visible = items.slice(top, top + slots);
  return (
    <>
      <Header items={items} ticks={ticks} />
      <div className="rows">{visible.map((item) => <Row key={item.id} item={item} />)}</div>
    </>
  );
}
export function open(container, { rows, slots, seed }) {
  const next = randomizer(seed);
  const start = makeItems(rows, next);
  let api;
  const connect = (x) => { api = x; };
  const root = createRoot(container);
  const sync = (f) => { ran.n = 0; flushSync(f); page.count.drawn = ran.n; };
  const page = {
    count: { drawn: 0 },
    tick(n) { const m = moves(n, rows, next); sync(() => api.apply(m)); },
    scroll(top) { sync(() => api.setTop(Math.min(top, rows - slots))); },
    poke(row) { sync(() => api.apply([row, 100])); },
    close() { root.unmount(); },
  };
  sync(() => root.render(<Market start={start} slots={slots} connect={connect} />));
  return page;
}
