// The same review page in plain JavaScript, every update written by hand. The floor that any framework is measured against.
const make = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstChild; };
const side = '<div class="num"><button></button></div><div class="code"><button class="plus">+</button><span class="mark"></span><span class="text"></span></div>';
export function open(container, { bytes }) {
  const data = JSON.parse(new TextDecoder().decode(bytes)), { lines } = data;
  const lineT = make(`<div class="line">${side}${side}</div>`), hunkT = make('<div class="hunk"><span></span></div>'), headT = make('<div class="filehead"><button></button><span class="size"></span></div>');
  const editorT = make('<div class="editor"><textarea></textarea><button>Cancel</button><button class="save">Comment</button></div>'), threadT = make('<div class="thread"><p></p></div>');
  const rows = []; let notes = 0;
  const draw = (i) => {
    const l = lines[i]; let el;
    if (l.k === 0) { el = hunkT.cloneNode(true); el.firstChild.innerHTML = l.l; return el; }
    const del = l.k === 2 && l.a > 0, add = l.k === 2 && l.b > 0;
    el = lineT.cloneNode(true); el.index = i; el.look = `line${del ? ' del' : ''}${add ? ' add' : ''}`;
    if (del || add) el.className = el.look;
    const num = el.firstChild, code = num.nextSibling, num2 = code.nextSibling, code2 = num2.nextSibling;
    if (l.a) num.firstChild.textContent = l.a; if (l.b) num2.firstChild.textContent = l.b;
    if (del) code.firstChild.nextSibling.textContent = '-'; if (add) code2.firstChild.nextSibling.textContent = '+';
    if (l.l) code.lastChild.innerHTML = l.l; if (l.r) code2.lastChild.innerHTML = l.r;
    return (rows[i] = el);
  };
  const page = make('<div class="diff"><div class="bar"><b></b><span></span><span class="notes">0 comments</span></div><div class="files"></div></div>'), [bar, files] = page.children;
  bar.children[0].textContent = data.title; bar.children[1].textContent = `${data.files.length} files`;
  const states = [];
  data.files.forEach((f, n) => {
    const s = document.createElement('section'), head = headT.cloneNode(true); s.className = 'file';
    head.firstChild.textContent = f.path; head.lastChild.textContent = `+${f.adds} -${f.dels}`;
    s.file = n; s.appendChild(head); for (let i = f.start; i < f.end; i++) s.appendChild(draw(i));
    states.push({ from: 0, to: -1, folded: false, kept: null, said: new Map(), open: new Set() });
    files.appendChild(s);
  });
  container.appendChild(page);
  let anchor = null;
  const lineOf = (n) => { while (n && n !== page) { if (n.index !== undefined) return n; n = n.parentNode; } return null; };
  const select = (n, from, to) => { const s = states[n]; for (let i = s.from; i <= s.to; i++) if ((i < from || i > to) && rows[i]) rows[i].className = rows[i].look; for (let i = from; i <= to; i++) if ((i < s.from || i > s.to) && rows[i]) rows[i].className = `${rows[i].look} picked`; s.from = from; s.to = to; };
  const heard = {
    mousedown(e) { const l = lineOf(e.target); if (l && e.target.parentNode.className === 'num') { anchor = l.index; select(l.parentNode.file, anchor, anchor); } },
    mouseover(e) { if (anchor === null) return; const l = lineOf(e.target); if (l) select(l.parentNode.file, Math.min(anchor, l.index), Math.max(anchor, l.index)); },
    mouseup() { anchor = null; },
    click(e) {
      const t = e.target, up = t.parentNode;
      if (up.className.startsWith('filehead')) {
        const f = up.parentNode, s = states[f.file], { start, end } = data.files[f.file];
        s.folded = !s.folded; up.className = s.folded ? 'filehead folded' : 'filehead';
        if (s.folded) { f.textContent = ''; f.appendChild(up); } else for (let i = start; i < end; i++) { const el = draw(i); if (i >= s.from && i <= s.to && el.look) el.className = `${el.look} picked`; if (s.said.has(i)) thread(el, s.said.get(i)); f.appendChild(el); }
        return;
      }
      const l = lineOf(t); if (!l) return;
      if (t.className === 'plus') { if (l.lastChild.className !== 'editor') { l.appendChild(editorT.cloneNode(true)).firstChild.focus({ preventScroll: true }); } }
      else if (up.className === 'editor' && t.tagName === 'BUTTON') {
        if (t.className === 'save') { const text = up.firstChild.value; states[l.parentNode.file].said.set(l.index, text); up.remove(); thread(l, text); bar.lastChild.textContent = `${++notes} comments`; } else up.remove();
      }
    },
  };
  const thread = (l, text) => { let t = l.lastChild; if (t.className !== 'thread') t = l.appendChild(threadT.cloneNode(true)); t.firstChild.textContent = text; };
  for (const k in heard) page.addEventListener(k, heard[k]);
  return { count: {}, reset() {}, scroll() {}, close() { page.remove(); } };
}
