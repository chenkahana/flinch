import { useReducer, useState } from 'react';
import type { Dispatch } from 'react';
import { createRoot } from 'react-dom/client';

type Card = { id: number; text: string; votes: number };
type Column = { name: string; limit?: number; cards: Card[] };
// Where the last moved or deleted card was, and the card itself if it was deleted.
type Undo = { cardId: number; column: number; index: number; deleted: Card | null };
type State = { columns: Column[]; nextId: number; undo: Undo | null };

type Action =
  | { type: 'add'; column: number; text: string }
  | { type: 'vote'; cardId: number }
  | { type: 'move'; cardId: number; by: -1 | 1 }
  | { type: 'delete'; cardId: number }
  | { type: 'undo' };

const HOT_VOTES = 3;
const isHot = (card: Card) => card.votes >= HOT_VOTES;

const initialState: State = {
  columns: [
    {
      name: 'To do',
      cards: [
        { id: 1, text: 'Write the spec', votes: 1 },
        { id: 2, text: 'Call Dana', votes: 0 },
      ],
    },
    { name: 'Doing', limit: 2, cards: [{ id: 3, text: 'Fix the login', votes: 3 }] },
    { name: 'Done', cards: [] },
  ],
  nextId: 4,
  undo: null,
};

function find(columns: Column[], cardId: number) {
  for (const [column, { cards }] of columns.entries()) {
    const index = cards.findIndex((c) => c.id === cardId);
    const card = cards[index];
    if (card) return { column, index, card };
  }
  return null;
}

const without = (columns: Column[], cardId: number): Column[] =>
  columns.map((col) => ({ ...col, cards: col.cards.filter((c) => c.id !== cardId) }));

const insert = (columns: Column[], column: number, index: number, card: Card): Column[] =>
  columns.map((col, i) =>
    i === column ? { ...col, cards: [...col.cards.slice(0, index), card, ...col.cards.slice(index)] } : col,
  );

function reducer(state: State, action: Action): State {
  const { columns } = state;
  switch (action.type) {
    case 'add': {
      const text = action.text.trim();
      if (!text) return state;
      const card: Card = { id: state.nextId, text, votes: 0 };
      return { ...state, nextId: state.nextId + 1, columns: insert(columns, action.column, Infinity, card) };
    }
    case 'vote':
      return {
        ...state,
        columns: columns.map((col) => ({
          ...col,
          cards: col.cards.map((c) => (c.id === action.cardId ? { ...c, votes: c.votes + 1 } : c)),
        })),
      };
    case 'move': {
      const at = find(columns, action.cardId);
      if (!at) return state;
      const target = at.column + action.by;
      if (target < 0 || target >= columns.length) return state;
      return {
        ...state,
        columns: insert(without(columns, at.card.id), target, Infinity, at.card),
        undo: { cardId: at.card.id, column: at.column, index: at.index, deleted: null },
      };
    }
    case 'delete': {
      const at = find(columns, action.cardId);
      if (!at) return state;
      return {
        ...state,
        columns: without(columns, at.card.id),
        undo: { cardId: at.card.id, column: at.column, index: at.index, deleted: at.card },
      };
    }
    case 'undo': {
      const { undo } = state;
      if (!undo) return state;
      const card = undo.deleted ?? find(columns, undo.cardId)?.card;
      if (!card) return { ...state, undo: null };
      return {
        ...state,
        columns: insert(without(columns, card.id), undo.column, undo.index, card),
        undo: null,
      };
    }
  }
}

type CardProps = { card: Card; isFirst: boolean; isLast: boolean; dispatch: Dispatch<Action> };

function CardView({ card, isFirst, isLast, dispatch }: CardProps) {
  const cardId = card.id;
  return (
    <div className={isHot(card) ? 'card hot' : 'card'}>
      <span className="card-text">{card.text}</span>
      <span className="votes">{card.votes}</span>
      <button className="vote" onClick={() => dispatch({ type: 'vote', cardId })}>+1</button>
      <button className="left" disabled={isFirst} onClick={() => dispatch({ type: 'move', cardId, by: -1 })}>←</button>
      <button className="right" disabled={isLast} onClick={() => dispatch({ type: 'move', cardId, by: 1 })}>→</button>
      <button className="delete" onClick={() => dispatch({ type: 'delete', cardId })}>Delete</button>
    </div>
  );
}

type ColumnProps = {
  column: Column;
  index: number;
  isLast: boolean;
  hotOnly: boolean;
  dispatch: Dispatch<Action>;
};

function ColumnView({ column, index, isLast, hotOnly, dispatch }: ColumnProps) {
  const [text, setText] = useState('');
  const { name, limit, cards } = column;
  const over = limit !== undefined && cards.length > limit;
  const shown = hotOnly ? cards.filter(isHot) : cards;

  function add() {
    if (!text.trim()) return;
    dispatch({ type: 'add', column: index, text });
    setText('');
  }

  return (
    <section className={over ? 'column over' : 'column'}>
      <h2 className="column-name">{name}</h2>
      <span className="count">{limit === undefined ? cards.length : `${cards.length}/${limit}`}</span>
      <div className="cards">
        {shown.map((card) => (
          <CardView key={card.id} card={card} isFirst={index === 0} isLast={isLast} dispatch={dispatch} />
        ))}
      </div>
      <input
        type="text"
        className="new-card"
        aria-label={`New card in ${name}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') add();
        }}
      />
      <button className="add-card" onClick={add}>Add</button>
    </section>
  );
}

function App() {
  const [{ columns, undo }, dispatch] = useReducer(reducer, initialState);
  const [hotOnly, setHotOnly] = useState(false);
  const all = columns.flatMap((col) => col.cards);
  const votes = all.reduce((sum, card) => sum + card.votes, 0);

  return (
    <main>
      <label>
        <input id="hot-only" type="checkbox" checked={hotOnly} onChange={(e) => setHotOnly(e.target.checked)} />
        Hot only
      </label>
      <button id="undo" disabled={!undo} onClick={() => dispatch({ type: 'undo' })}>Undo</button>
      <p id="summary">{`${all.length} cards, ${votes} votes`}</p>
      <div id="board">
        {columns.map((column, i) => (
          <ColumnView
            key={column.name}
            column={column}
            index={i}
            isLast={i === columns.length - 1}
            hotOnly={hotOnly}
            dispatch={dispatch}
          />
        ))}
      </div>
    </main>
  );
}

export function mount(container: HTMLElement) {
  createRoot(container).render(<App />);
}
