import { useReducer, type Dispatch } from 'react';
import { createRoot } from 'react-dom/client';

type Vote = -1 | 0 | 1;
type Sort = 'old' | 'top';

interface Comment {
  id: number;
  parent: number | null;
  author: string;
  text: string;
  base: number; // score without my vote
  vote: Vote;
  deleted: boolean;
  folded: boolean;
}

interface State {
  comments: readonly Comment[]; // in the order they were added
  nextId: number;
  sort: Sort;
  replyTo: number | null;
  draft: string;
}

type Action =
  | { type: 'vote'; id: number; dir: 1 | -1 }
  | { type: 'toggleReply'; id: number }
  | { type: 'draft'; text: string }
  | { type: 'send' }
  | { type: 'fold'; id: number }
  | { type: 'delete'; id: number }
  | { type: 'sort'; sort: Sort };

function comment(id: number, parent: number | null, author: string, text: string, base: number): Comment {
  return { id, parent, author, text, base, vote: 0, deleted: false, folded: false };
}

const initial: State = {
  comments: [
    comment(1, null, 'ana', 'First!', 2),
    comment(2, 1, 'ben', 'Welcome', 1),
    comment(3, 1, 'cho', 'Hi both', 5),
    comment(4, 3, 'ana', 'Hi cho', 0),
    comment(5, null, 'dev', 'Any news?', 3),
  ],
  nextId: 6,
  sort: 'old',
  replyTo: null,
  draft: '',
};

function patch(state: State, id: number, change: (c: Comment) => Partial<Comment>): State {
  return { ...state, comments: state.comments.map(c => (c.id === id ? { ...c, ...change(c) } : c)) };
}

function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'vote':
      return patch(state, action.id, c => ({ vote: c.vote === action.dir ? 0 : action.dir }));
    case 'toggleReply':
      return { ...state, replyTo: state.replyTo === action.id ? null : action.id, draft: '' };
    case 'draft':
      return { ...state, draft: action.text };
    case 'send': {
      const text = state.draft.trim();
      if (state.replyTo === null || text === '') return state;
      return {
        ...state,
        comments: [...state.comments, comment(state.nextId, state.replyTo, 'me', text, 0)],
        nextId: state.nextId + 1,
        replyTo: null,
        draft: '',
      };
    }
    case 'fold':
      return patch(state, action.id, c => ({ folded: !c.folded }));
    case 'delete': {
      const closed: State = state.replyTo === action.id ? { ...state, replyTo: null, draft: '' } : state;
      if (state.comments.some(c => c.parent === action.id)) {
        return patch(closed, action.id, () => ({ deleted: true, author: '[deleted]', text: '[deleted]' }));
      }
      return { ...closed, comments: closed.comments.filter(c => c.id !== action.id) };
    }
    case 'sort':
      return { ...state, sort: action.sort };
  }
}

const score = (c: Comment) => c.base + c.vote;
const on = (name: string, active: boolean) => (active ? `${name} on` : name);

function childrenOf(state: State, parent: number | null): Comment[] {
  const list = state.comments.filter(c => c.parent === parent);
  return state.sort === 'top' ? list.sort((a, b) => score(b) - score(a)) : list;
}

function countBelow(state: State, id: number): number {
  return state.comments.reduce((n, c) => (c.parent === id ? n + 1 + countBelow(state, c.id) : n), 0);
}

interface Shared {
  state: State;
  dispatch: Dispatch<Action>;
}

function ReplyBox({ state, dispatch }: Shared) {
  return (
    <div className="reply-box">
      <input
        type="text"
        className="reply-text"
        aria-label="Reply"
        value={state.draft}
        onChange={e => dispatch({ type: 'draft', text: e.target.value })}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) dispatch({ type: 'send' });
        }}
      />
      <button type="button" className="send" onClick={() => dispatch({ type: 'send' })}>Send</button>
    </div>
  );
}

function CommentView({ c, state, dispatch }: Shared & { c: Comment }) {
  const { id } = c;
  const replies = childrenOf(state, id);
  return (
    <div className="comment" data-id={id}>
      <div>
        <span className="author">{c.author}</span>{' '}
        <span className="score">{score(c)}</span>
      </div>
      <div className="text">{c.text}</div>
      <div>
        <button type="button" className={on('up', c.vote === 1)} aria-label="Vote up"
          onClick={() => dispatch({ type: 'vote', id, dir: 1 })}>▲</button>
        <button type="button" className={on('down', c.vote === -1)} aria-label="Vote down"
          onClick={() => dispatch({ type: 'vote', id, dir: -1 })}>▼</button>
        {!c.deleted && (
          <>
            <button type="button" className="reply" onClick={() => dispatch({ type: 'toggleReply', id })}>Reply</button>
            <button type="button" className="delete" onClick={() => dispatch({ type: 'delete', id })}>Delete</button>
          </>
        )}
        {replies.length > 0 && (
          <button type="button" className="fold" onClick={() => dispatch({ type: 'fold', id })}>
            {c.folded ? `+${countBelow(state, id)}` : '\u2212'}
          </button>
        )}
      </div>
      {state.replyTo === id && <ReplyBox state={state} dispatch={dispatch} />}
      {replies.length > 0 && !c.folded && (
        <div className="replies">
          {replies.map(r => <CommentView key={r.id} c={r} state={state} dispatch={dispatch} />)}
        </div>
      )}
    </div>
  );
}

function App() {
  const [state, dispatch] = useReducer(reduce, initial);
  const count = state.comments.filter(c => !c.deleted).length;
  return (
    <>
      <div>
        <span id="count">{`${count} ${count === 1 ? 'comment' : 'comments'}`}</span>
        <button type="button" id="sort-old" className={on('', state.sort === 'old').trim()}
          onClick={() => dispatch({ type: 'sort', sort: 'old' })}>Old</button>
        <button type="button" id="sort-top" className={on('', state.sort === 'top').trim()}
          onClick={() => dispatch({ type: 'sort', sort: 'top' })}>Top</button>
      </div>
      <div id="thread">
        {childrenOf(state, null).map(c => <CommentView key={c.id} c={c} state={state} dispatch={dispatch} />)}
      </div>
    </>
  );
}

export function mount(container: HTMLElement) {
  createRoot(container).render(<App />);
}
