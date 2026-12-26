import type { Book, Box, Sheet } from './book'
import { parseRange } from './parse'
export { clear, K, look, type Book, type Box, type Pivot, type Sheet, type Style } from './book'
/** Find the sheet and cells behind text such as Sheet1!A1:D9, a name or a table. */
export function parseRangeOf(bk: Book, own: Sheet, t: string): { sh: Sheet; b: Box } | null {
  const T = bk.table(t.trim()); if (T) return { sh: bk.byId(T.s), b: { r1: T.r1, c1: T.c1, r2: T.r2 - (T.total ? 1 : 0), c2: T.c2 } }
  const n = bk.names.find(x => x.name.toLowerCase() === t.trim().toLowerCase()), r = parseRange(n ? n.ref : t); if (!r) return null; const id = r.sheet === undefined ? own.id : bk.sheet(r.sheet); if (id < 0) return null; const u = bk.used(id); return { sh: bk.byId(id), b: { r1: r.r1, c1: r.c1, r2: Math.max(r.r1, Math.min(r.r2, u.r)), c2: Math.max(r.c1, Math.min(r.c2, u.c)) } } }
