// A rebuild of GitHub's old diff view, from their published description. It is not their code.
// Thirteen small components for each split line, five handlers on each cell, comment, menu and
// hover state on every line, effects inside lines, and searches through lists.
// Kinder than the description needs: files are memoized and all shared state stays inside one file.
import { createContext, memo, useContext, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { countRun, ran, isRemoved, isAdded, lineClass } from './shared.js';

const FileContext = createContext(null);

function LineNumber({ number }) {
  countRun();
  return <code><button>{number === 0 ? '' : number}</button></code>;
}
function NumberCell({ index, number, setMenuOpen }) {
  countRun();
  const { startPick, extendPick, endPick } = useContext(FileContext);
  return (
    <div className="num"
      onMouseDown={() => startPick(index)}
      onMouseEnter={() => extendPick(index)}
      onMouseUp={() => endPick()}
      onContextMenu={(e) => { e.preventDefault(); setMenuOpen(true); }}
      onKeyDown={(e) => { if (e.key === 'Escape') setMenuOpen(false); }}>
      <LineNumber number={number} />
    </div>
  );
}
function AddCommentButton({ setCommentOpen }) {
  countRun();
  return <button className="plus" onClick={() => setCommentOpen(true)}>+</button>;
}
function LineMarker({ mark }) {
  countRun();
  return <span className="mark">{mark}</span>;
}
function CodeText({ html }) {
  countRun();
  return <span className="text" dangerouslySetInnerHTML={{ __html: html }} />;
}
function CodeCell({ index, html, mark, setHovered, setMenuOpen, setCommentOpen }) {
  countRun();
  const { extendPick, endPick } = useContext(FileContext);
  return (
    <div className="code"
      onMouseEnter={() => { setHovered(true); extendPick(index); }}
      onMouseLeave={() => setHovered(false)}
      onMouseUp={() => endPick()}
      onContextMenu={(e) => { e.preventDefault(); setMenuOpen(true); }}
      onKeyDown={(e) => { if (e.key === 'Escape') setMenuOpen(false); }}>
      <AddCommentButton setCommentOpen={setCommentOpen} />
      <LineMarker mark={mark} />
      <CodeText html={html} />
    </div>
  );
}
function Thread({ text }) {
  countRun();
  return <div className="thread"><p>{text}</p></div>;
}
function Editor({ onCancel, onSave }) {
  countRun();
  const box = useRef(null);
  useEffect(() => { box.current.focus({ preventScroll: true }); }, []);
  return (
    <div className="editor">
      <textarea ref={box} />
      <button onClick={onCancel}>Cancel</button>
      <button className="save" onClick={() => onSave(box.current.value)}>Comment</button>
    </div>
  );
}
function DiffLine({ index, line }) {
  countRun();
  const { picked, comments, addComment } = useContext(FileContext);
  const [commentOpen, setCommentOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const isPicked = picked.includes(index);
  const mine = comments.filter((c) => c.line === index);
  useEffect(() => { if (menuOpen && !isPicked) setMenuOpen(false); }, [menuOpen, isPicked]);
  useEffect(() => { if (commentOpen && hovered) setHovered(false); }, [commentOpen, hovered]);
  const cell = { index, setHovered, setMenuOpen, setCommentOpen };
  return (
    <div className={lineClass(line, isPicked)}>
      <NumberCell index={index} number={line.a} setMenuOpen={setMenuOpen} />
      <CodeCell {...cell} html={line.l} mark={isRemoved(line) ? '-' : ''} />
      <NumberCell index={index} number={line.b} setMenuOpen={setMenuOpen} />
      <CodeCell {...cell} html={line.r} mark={isAdded(line) ? '+' : ''} />
      {mine.length > 0 && <Thread text={mine[mine.length - 1].text} />}
      {commentOpen && <Editor onCancel={() => setCommentOpen(false)} onSave={(text) => { addComment(index, text); setCommentOpen(false); }} />}
    </div>
  );
}
function Hunk({ html }) {
  countRun();
  return <div className="hunk"><span dangerouslySetInnerHTML={{ __html: html }} /></div>;
}
const DiffFile = memo(function DiffFile({ file, lines, onComment }) {
  countRun();
  const [folded, setFolded] = useState(false);
  const [picked, setPicked] = useState([]);
  const [anchor, setAnchor] = useState(null);
  const [comments, setComments] = useState([]);
  const shared = {
    picked, comments,
    startPick(i) { setAnchor(i); setPicked([i]); },
    extendPick(i) {
      if (anchor === null) return;
      const from = Math.min(anchor, i), to = Math.max(anchor, i);
      setPicked(Array.from({ length: to - from + 1 }, (_, k) => from + k));
    },
    endPick() { setAnchor(null); },
    addComment(line, text) { setComments((old) => [...old, { line, text }]); onComment(); },
  };
  const rows = [];
  if (!folded) for (let i = file.start; i < file.end; i++) rows.push(lines[i].k === 0 ? <Hunk key={i} html={lines[i].l} /> : <DiffLine key={i} index={i} line={lines[i]} />);
  return (
    <FileContext.Provider value={shared}>
      <section className="file">
        <div className={folded ? 'filehead folded' : 'filehead'}>
          <button onClick={() => setFolded(!folded)}>{file.path}</button>
          <span className="size">{`+${file.adds} -${file.dels}`}</span>
        </div>
        {rows}
      </section>
    </FileContext.Provider>
  );
});
function DiffView({ data }) {
  countRun();
  const [notes, setNotes] = useState(0);
  const [onComment] = useState(() => () => setNotes((n) => n + 1));
  return (
    <div className="diff">
      <div className="bar"><b>{data.title}</b><span>{`${data.files.length} files`}</span><span className="notes">{`${notes} comments`}</span></div>
      <div className="files">{data.files.map((f) => <DiffFile key={f.path} file={f} lines={data.lines} onComment={onComment} />)}</div>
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
