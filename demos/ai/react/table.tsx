import { memo, useCallback, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

interface Item { id: number; name: string; price: number }
type SortKey = 'name' | 'price';
interface Sort { key: SortKey; dir: 1 | -1 }

const initialItems: Item[] = Array.from({ length: 200 }, (_, i) => {
  const id = i + 1;
  return { id, name: `Item ${id}`, price: (id * 7919) % 1000 };
});

const sumPrices = (items: Item[]) => items.reduce((sum, item) => sum + item.price, 0);

function compareItems(a: Item, b: Item, { key, dir }: Sort): number {
  const order = key === 'price' ? a.price - b.price : a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  return order * dir || a.id - b.id;
}

interface RowProps {
  item: Item;
  selected: boolean;
  onToggle: (id: number) => void;
  onPlus: (id: number) => void;
}

const Row = memo(function Row({ item, selected, onToggle, onPlus }: RowProps) {
  return (
    <div className={selected ? 'row selected' : 'row'} data-id={item.id} onClick={() => onToggle(item.id)}>
      <span className="name">{item.name}</span>{' '}
      <span className="price">{item.price}</span>{' '}
      <button type="button" className="plus" onClick={(e) => { e.stopPropagation(); onPlus(item.id); }}>+</button>
    </div>
  );
});

function App() {
  const [items, setItems] = useState(initialItems);
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set());
  const [sort, setSort] = useState<Sort | null>(null);
  const [search, setSearch] = useState('');
  const [ticks, setTicks] = useState(0);

  const shown = useMemo(() => {
    const text = search.toLowerCase();
    const rows = items.filter((item) => item.name.toLowerCase().includes(text));
    return sort ? rows.sort((a, b) => compareItems(a, b, sort)) : rows;
  }, [items, search, sort]);
  const picked = items.filter((item) => selected.has(item.id));

  const toggle = useCallback((id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const plus = useCallback((id: number) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, price: item.price + 1 } : item)));
  }, []);

  const sortBy = (key: SortKey) =>
    setSort((prev) => ({ key, dir: prev?.key === key && prev.dir === 1 ? -1 : 1 }));

  const tick = () => {
    const t = ticks + 1;
    setTicks(t);
    setItems((prev) => prev.map((item) => (item.id % 10 === t % 10 ? { ...item, price: item.price + 5 } : item)));
  };

  const arrow = (key: SortKey) => (sort?.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : '');

  return (
    <main>
      <input id="search" type="text" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
      <button type="button" id="sort-name" onClick={() => sortBy('name')}>{`Name${arrow('name')}`}</button>
      <button type="button" id="sort-price" onClick={() => sortBy('price')}>{`Price${arrow('price')}`}</button>
      <button type="button" id="tick" onClick={tick}>Tick</button>
      <p>Ticks: <span id="ticks">{ticks}</span></p>
      <p id="total">{`${shown.length} rows, sum ${sumPrices(shown)}`}</p>
      <p id="picked">{`${picked.length} selected, sum ${sumPrices(picked)}`}</p>
      <div id="rows">
        {shown.map((item) => (
          <Row key={item.id} item={item} selected={selected.has(item.id)} onToggle={toggle} onPlus={plus} />
        ))}
      </div>
    </main>
  );
}

export function mount(container: HTMLElement) { createRoot(container).render(<App />); }
