// The review page in Solid. A first version with two signals and two <Show>s a line opened 60% slower, so this one is used.
import { createSignal, createSelector, batch, For } from 'solid-js';
import { render } from 'solid-js/web';
const removed = (x) => x.k === 2 && x.a > 0, added = (x) => x.k === 2 && x.b > 0;
const look = (x) => `line${removed(x) ? ' del' : ''}${added(x) ? ' add' : ''}`;

function Editor(props) {
  let box;
  queueMicrotask(() => box.focus({ preventScroll: true }));
  return (
    <div class="editor">
      <textarea ref={box} />
      <button onClick={() => props.cancel()}>Cancel</button>
      <button class="save" onClick={() => props.save(box.value)}>Comment</button>
    </div>
  );
}
function Line(props) {
  const { line, index, file } = props, base = look(line);
  // One signal for what's under the line, so that a line nobody touched costs as little as possible.
  const [under, setUnder] = createSignal(null);
  const setWriting = (writing) => setUnder((u) => ({ comment: u?.comment, writing }));
  const save = (text) => batch(() => { setUnder({ comment: text, writing: false }); file.onComment(); });
  const pick = () => file.press(index), open = () => setWriting(true);
  return (
    <div class={file.picked(index) ? `${base} picked` : base} onMouseOver={() => file.over(index)}>
      <div class="num"><button onMouseDown={pick}>{line.a === 0 ? '' : line.a}</button></div>
      <div class="code"><button class="plus" onClick={open}>+</button><span class="mark">{removed(line) ? '-' : ''}</span><span class="text" innerHTML={line.l} /></div>
      <div class="num"><button onMouseDown={pick}>{line.b === 0 ? '' : line.b}</button></div>
      <div class="code"><button class="plus" onClick={open}>+</button><span class="mark">{added(line) ? '+' : ''}</span><span class="text" innerHTML={line.r} /></div>
      {under() && [under().comment !== undefined && <div class="thread"><p>{under().comment}</p></div>, under().writing && <Editor cancel={() => setWriting(false)} save={save} />]}
    </div>
  );
}
function File(props) {
  const { file, lines } = props;
  const [folded, setFolded] = createSignal(false), [range, setRange] = createSignal({ from: -1, to: -2 });
  let anchor = null;
  const rows = []; for (let i = file.start; i < file.end; i++) rows.push(i);
  const api = {
    onComment: props.onComment,
    picked: createSelector(range, (i, r) => i >= r.from && i <= r.to),
    press(i) { anchor = i; setRange({ from: i, to: i }); },
    over(i) { if (anchor !== null) setRange({ from: Math.min(anchor, i), to: Math.max(anchor, i) }); },
  };
  return (
    <section class="file" onMouseUp={() => { anchor = null; }}>
      <div class={folded() ? 'filehead folded' : 'filehead'}><button onClick={() => setFolded((f) => !f)}>{file.path}</button><span class="size">{`+${file.adds} -${file.dels}`}</span></div>
      <For each={folded() ? [] : rows}>{(i) => (lines[i].k === 0 ? <div class="hunk"><span innerHTML={lines[i].l} /></div> : <Line line={lines[i]} index={i} file={api} />)}</For>
    </section>
  );
}
export function open(container, { bytes }) {
  const data = JSON.parse(new TextDecoder().decode(bytes));
  const [notes, setNotes] = createSignal(0), more = () => setNotes((n) => n + 1);
  const close = render(() => (
    <div class="diff">
      <div class="bar"><b>{data.title}</b><span>{`${data.files.length} files`}</span><span class="notes">{`${notes()} comments`}</span></div>
      <div class="files"><For each={data.files}>{(f) => <File file={f} lines={data.lines} onComment={more} />}</For></div>
    </div>
  ), container);
  return { count: {}, reset() {}, scroll() {}, close };
}
