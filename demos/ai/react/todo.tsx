import { useState } from 'react';
import { createRoot } from 'react-dom/client';

type Todo = { id: number; title: string; done: boolean };
type Filter = 'all' | 'active' | 'completed';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
];

const START: Todo[] = [
  { id: 1, title: 'Buy milk', done: true },
  { id: 2, title: 'Walk the dog', done: false },
  { id: 3, title: 'Read a book', done: false },
];

function EditBox({ title, onSave, onCancel }: {
  title: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(title);
  return (
    <input
      className="edit-box"
      type="text"
      autoFocus
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onSave(text);
        else if (e.key === 'Escape') onCancel();
      }}
    />
  );
}

function App() {
  const [todos, setTodos] = useState(START);
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<number | null>(null);
  const [text, setText] = useState('');

  const update = (id: number, change: Partial<Todo>) =>
    setTodos((ts) => ts.map((t) => (t.id === id ? { ...t, ...change } : t)));

  const add = () => {
    const title = text.trim();
    setText('');
    if (!title) return;
    setTodos((ts) => [
      ...ts,
      { id: Math.max(0, ...ts.map((t) => t.id)) + 1, title, done: false },
    ]);
  };

  const save = (id: number, value: string) => {
    const title = value.trim();
    if (title) update(id, { title });
    setEditing(null);
  };

  const remove = (id: number) => {
    setTodos((ts) => ts.filter((t) => t.id !== id));
    setEditing((e) => (e === id ? null : e));
  };

  const clear = () => {
    setTodos((ts) => ts.filter((t) => !t.done));
    if (todos.some((t) => t.done && t.id === editing)) setEditing(null);
  };

  const shown = todos.filter((t) => filter === 'all' || t.done === (filter === 'completed'));
  const left = todos.filter((t) => !t.done).length;

  return (
    <main>
      <input
        id="new"
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') add();
        }}
      />
      <button id="add" type="button" onClick={add}>Add</button>

      <ul id="list">
        {shown.map((t) => (
          <li key={t.id} className={t.done ? 'todo is-done' : 'todo'}>
            <input
              className="toggle"
              type="checkbox"
              checked={t.done}
              onChange={() => update(t.id, { done: !t.done })}
            />
            {editing === t.id ? (
              <EditBox
                title={t.title}
                onSave={(value) => save(t.id, value)}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <span className="title">{t.title}</span>
            )}
            <button className="edit" type="button" onClick={() => setEditing(t.id)}>Edit</button>
            <button className="remove" type="button" onClick={() => remove(t.id)}>Remove</button>
          </li>
        ))}
      </ul>

      {FILTERS.map((f) => (
        <button
          key={f.id}
          id={f.id}
          type="button"
          className={filter === f.id ? 'on' : ''}
          onClick={() => setFilter(f.id)}
        >
          {f.label}
        </button>
      ))}
      <span id="left">{`${left} ${left === 1 ? 'item' : 'items'} left`}</span>
      {left < todos.length && <button id="clear" type="button" onClick={clear}>Clear completed</button>}
    </main>
  );
}

export function mount(container: HTMLElement) {
  createRoot(container).render(<App />);
}
