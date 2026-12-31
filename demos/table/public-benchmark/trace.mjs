// What the browser did after a click, from the trace that the benchmark's driver records: milliseconds
// for each kind of work, and how many elements it styled and laid out.
const KINDS = { UpdateLayoutTree: 'style', Layout: 'layout', PrePaint: 'prepaint', Paint: 'paint', Layerize: 'layerize', Commit: 'commit', MajorGC: 'gc', MinorGC: 'gc', HitTest: 'hittest' };

export function inTrace(events) {
  const click = events.find((e) => e.name === 'EventDispatch' && e.args.data.type === 'click');
  if (!click) return {};
  const mine = events.filter((e) => e.pid === click.pid && e.tid === click.tid && e.ph === 'X' && e.ts >= click.ts).sort((a, b) => a.ts - b.ts);
  const end = mine.find((e) => e.name === 'Commit' && e.ts > click.ts + click.dur)?.ts ?? Infinity, r = { click: click.dur / 1000, styled: 0, laid: 0 };
  for (const e of mine) {
    if (e.ts > end || !KINDS[e.name]) continue;
    r[KINDS[e.name]] = (r[KINDS[e.name]] ?? 0) + e.dur / 1000;
    if (e.name === 'UpdateLayoutTree') r.styled += e.args.elementCount ?? 0;
    if (e.name === 'Layout') r.laid += e.args.beginData?.dirtyObjects ?? 0;
  }
  r.idle = (Math.min(end, 1e18) - click.ts - click.dur) / 1000 - ['style', 'layout', 'prepaint', 'paint', 'layerize'].reduce((s, k) => s + (r[k] ?? 0), 0);
  return r;
}
