// A rebuild of GitHub's rewritten diff view, from their published description, not their code.
// Three components for each split line, one set of handlers for each file that reads data
// attributes, no effects or state in lines, and maps in place of searches.
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { countRun, ran, isRemoved, isAdded, lineClass } from './shared.js';

function Side({ number, mark, html }) {
  countRun();
  return (
    <>
      <div className="num"><button data-act="pick">{number === 0 ? '' : number}</button></div>
      <div className="code">
        <button className="plus" data-act="open">+</button>
        <span className="mark">{mark}</span>
        <span className="text" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </>
  );
}
function Editor({ index, act }) {
  countRun();
  const box = useRef(null);
  useEffect(() => { box.current.focus({ preventScroll: true }); }, []);
  return (
    <div className="editor">
      <textarea ref={box} />
      <button onClick={() => act({ type: 'cancel', index })}>Cancel</button>
      <button className="save" onClick={() => act({ type: 'save', index, text: box.current.value })}>Comment</button>
    </div>
  );
}
export const DiffLine = memo(function DiffLine({ index, line, picked, writing, comment, act }) {
  countRun();
  return (
    <div className={lineClass(line, picked)} data-line={index}>
      <Side number={line.a} mark={isRemoved(line) ? '-' : ''} html={line.l} />
      <Side number={line.b} mark={isAdded(line) ? '+' : ''} html={line.r} />
      {comment !== undefined && <div className="thread"><p>{comment}</p></div>}
      {writing && <Editor index={index} act={act} />}
    </div>
  );
});
export const Hunk = memo(function Hunk({ html }) {
  countRun();
  return <div className="hunk"><span dangerouslySetInnerHTML={{ __html: html }} /></div>;
});
export const FileHead = memo(function FileHead({ file, index, folded, act }) {
  countRun();
  return (
    <div className={folded ? 'filehead folded' : 'filehead'}>
      <button onClick={() => act({ type: 'fold', index })}>{file.path}</button>
      <span className="size">{`+${file.adds} -${file.dels}`}</span>
    </div>
  );
});
/** Handlers for a whole block of lines. The line an event is about comes from its data attribute. */
export function usePicking(act) {
  const anchor = useRef(null);
  const at = (e) => { const el = e.target.closest('[data-line]'); return el ? +el.getAttribute('data-line') : null; };
  const does = (e, what) => e.target.closest('[data-act]')?.getAttribute('data-act') === what;
  return {
    onMouseDown(e) { const i = at(e); if (i !== null && does(e, 'pick')) { anchor.current = i; act({ type: 'pick', from: i, to: i }); } },
    onMouseOver(e) { const i = at(e); if (i !== null && anchor.current !== null) act({ type: 'pick', from: Math.min(anchor.current, i), to: Math.max(anchor.current, i) }); },
    onMouseUp() { anchor.current = null; },
    onClick(e) { const i = at(e); if (i !== null && does(e, 'open')) act({ type: 'open', index: i }); },
  };
}
const NOTHING = { from: -1, to: -2 };
const without = (set, x) => { const s = new Set(set); s.delete(x); return s; };

const DiffFile = memo(function DiffFile({ file, index, lines, onComment }) {
  countRun();
  const [folded, setFolded] = useState(false);
  const [picked, setPicked] = useState(NOTHING);
  const [writing, setWriting] = useState(() => new Set());
  const [comments, setComments] = useState(() => new Map());
  const act = useCallback((a) => {
    switch (a.type) {
      case 'pick': setPicked({ from: a.from, to: a.to }); break;
      case 'open': setWriting((s) => new Set(s).add(a.index)); break;
      case 'cancel': setWriting((s) => without(s, a.index)); break;
      case 'save': setComments((m) => new Map(m).set(a.index, a.text)); setWriting((s) => without(s, a.index)); onComment(); break;
      case 'fold': setFolded((f) => !f); break;
    }
  }, [onComment]);
  const handlers = usePicking(act);
  const rows = [];
  if (!folded) for (let i = file.start; i < file.end; i++) {
    rows.push(lines[i].k === 0 ? <Hunk key={i} html={lines[i].l} />
      : <DiffLine key={i} index={i} line={lines[i]} picked={i >= picked.from && i <= picked.to} writing={writing.has(i)} comment={comments.get(i)} act={act} />);
  }
  return <section className="file" {...handlers}><FileHead file={file} index={index} folded={folded} act={act} />{rows}</section>;
});
function DiffView({ data }) {
  countRun();
  const [notes, setNotes] = useState(0);
  const onComment = useCallback(() => setNotes((n) => n + 1), []);
  return (
    <div className="diff">
      <div className="bar"><b>{data.title}</b><span>{`${data.files.length} files`}</span><span className="notes">{`${notes} comments`}</span></div>
      <div className="files">{data.files.map((f, i) => <DiffFile key={f.path} index={i} file={f} lines={data.lines} onComment={onComment} />)}</div>
    </div>
  );
}
export function open(container, { bytes }) {
  const data = JSON.parse(new TextDecoder().decode(bytes));
  const root = createRoot(container);
  ran.n = 0;
  flushSync(() => root.render(<DiffView data={data} />));
  return { count: { get ran() { return ran.n; }, pieces: ran.n }, reset() { ran.n = 0; }, scroll() {}, close() { root.unmount(); } };
}
