// What every React version shares.
export const ran = { n: 0 };
export const countRun = () => { ran.n++; };
export const sizes = { head: 44, row: 22, note: 60, editor: 130, extra: 10 };
export const isRemoved = (x) => x.k === 2 && x.a > 0;
export const isAdded = (x) => x.k === 2 && x.b > 0;
export const lineClass = (x, picked) => `line${isRemoved(x) ? ' del' : ''}${isAdded(x) ? ' add' : ''}${picked ? ' picked' : ''}`;
