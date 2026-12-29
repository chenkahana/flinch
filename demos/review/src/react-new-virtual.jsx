// The rewritten version with only the visible rows on the page, using TanStack Virtual as GitHub
// did. State moves up from the files to the page, since a file's rows now come and go.
import { useCallback, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import { countRun, ran, sizes } from './shared.js';
import { DiffLine, Hunk, FileHead, usePicking } from './react-new.jsx';

const without = (set, x) => { const s = new Set(set); s.delete(x); return s; };
function DiffView({ data, tall, connect }) {
  countRun();
  const { files, lines } = data;
  const [folded, setFolded] = useState(() => new Set());
  const [picked, setPicked] = useState({ from: -1, to: -2 });
  const [writing, setWriting] = useState(() => new Set());
  const [comments, setComments] = useState(() => new Map());
  const [notes, setNotes] = useState(0);
  const act = useCallback((a) => {
    switch (a.type) {
      case 'pick': setPicked({ from: a.from, to: a.to }); break;
      case 'open': setWriting((s) => new Set(s).add(a.index)); break;
      case 'cancel': setWriting((s) => without(s, a.index)); break;
      case 'save': setComments((m) => new Map(m).set(a.index, a.text)); setWriting((s) => without(s, a.index)); setNotes((n) => n + 1); break;
      case 'fold': setFolded((s) => (s.has(a.index) ? without(s, a.index) : new Set(s).add(a.index))); break;
    }
  }, []);
  const handlers = usePicking(act);
  // Headings are negative numbers, lines are their own index.
  const rows = useMemo(() => {
    const out = [];
    files.forEach((f, i) => { out.push(-1 - i); if (!folded.has(i)) for (let k = f.start; k < f.end; k++) out.push(k); });
    return out;
  }, [files, folded]);
  // A new function whenever a height may have changed, which makes the library lay out again.
  const keyOf = useCallback((n) => rows[n], [rows, writing, comments]);
  const heightOf = (n) => (rows[n] < 0 ? sizes.head : sizes.row + (comments.has(rows[n]) ? sizes.note : 0) + (writing.has(rows[n]) ? sizes.editor : 0));
  const virtual = useVirtualizer({
    count: rows.length, estimateSize: heightOf, getItemKey: keyOf, overscan: sizes.extra, getScrollElement: () => connect,
    observeElementRect: (_, tell) => tell({ width: 1000, height: tall }),
    observeElementOffset: (_, tell) => { connect.scroll = (top) => tell(top, false); },
    scrollToFn() {},
  });
  const items = virtual.getVirtualItems();
  return (
    <div className="diff">
      <div className="bar"><b>{data.title}</b><span>{`${files.length} files`}</span><span className="notes">{`${notes} comments`}</span></div>
      <div className="files" {...handlers}>
        <div className="space" style={{ height: `${virtual.getTotalSize()}px` }}>
          <div className="window" style={{ transform: `translateY(${items.length ? items[0].start : 0}px)` }}>
            {items.map(({ key: i }) => i < 0 ? <FileHead key={i} file={files[-1 - i]} index={-1 - i} folded={folded.has(-1 - i)} act={act} />
              : lines[i].k === 0 ? <Hunk key={i} html={lines[i].l} />
              : <DiffLine key={i} index={i} line={lines[i]} picked={i >= picked.from && i <= picked.to} writing={writing.has(i)} comment={comments.get(i)} act={act} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
export function open(container, { bytes }, { tall }) {
  const data = JSON.parse(new TextDecoder().decode(bytes));
  const root = createRoot(container);
  // Stands in for the scrolling element: the page tells it where the reader has scrolled to.
  const connect = { ownerDocument: container.ownerDocument, scroll() {} };
  ran.n = 0;
  flushSync(() => root.render(<DiffView data={data} tall={tall} connect={connect} />));
  flushSync(() => {});
  return { count: { get ran() { return ran.n; }, pieces: ran.n }, reset() { ran.n = 0; }, scroll(top) { flushSync(() => connect.scroll(top)); }, close() { root.unmount(); } };
}
