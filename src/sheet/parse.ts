/** Reading formulas: text → tokens → tree, and rewriting the references inside a formula without touching anything else. */
export type Ref = { sheet?: string; sheet2?: string; r1: number; c1: number; r2: number; c2: number; /** absolute flags: r1 c1 r2 c2 */ a: [boolean, boolean, boolean, boolean]; kind: 'cell' | 'range' | 'cols' | 'rows'; spill?: boolean }
export type Node = { t: 'num'; v: number } | { t: 'str'; v: string } | { t: 'bool'; v: boolean } | { t: 'err'; v: string } | { t: 'ref'; ref: Ref } | { t: 'name'; v: string; sheet?: string } | { t: 'fn'; name: string; args: (Node | null)[] } | { t: 'call'; f: Node; args: (Node | null)[] }
  | { t: 'op'; op: string; l: Node; r: Node } | { t: 'neg' | 'pos' | 'pct' | 'at'; x: Node } | { t: 'arr'; rows: Node[][] } | { t: 'union'; xs: Node[] } | { t: 'table'; name: string; spec: string }
export const MAXR = 1048576, MAXC = 16384
export const colName = (c: number) => { let s = ''; for (c++; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s }
export const colNum = (s: string) => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1 }
export const a1 = (r: number, c: number) => colName(c) + (r + 1)
export const rangeName = (r1: number, c1: number, r2: number, c2: number) => r1 === r2 && c1 === c2 ? a1(r1, c1) : a1(r1, c1) + ':' + a1(r2, c2)
export const quoteSheet = (n: string) => /^[A-Za-z_\u0080-\uffff][\w.\u0080-\uffff]*$/.test(n) && !/^([A-Za-z]{1,3}\d+|[Rr]\d*[Cc]\d*|TRUE|FALSE)$/i.test(n) ? n : `'${n.replace(/'/g, "''")}'`
const SH = String.raw`(?:(?:'((?:[^']|'')+)'|((?:\[\d+\])?[\w.\u0080-\uffff]+(?::[\w.\u0080-\uffff]+)?))!)?`
const RE_REF = new RegExp(String.raw`^${SH}(?:(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?::(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7}))?(#)?(?![\w.(!\u0080-\uffff])|(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![\w.(!\u0080-\uffff])|(\$?)(\d{1,7}):(\$?)(\d{1,7})(?![\w.(!\u0080-\uffff]))`)
type Tok = { k: 'num' | 'str' | 'ref' | 'id' | 'op' | 'err' | 'ws' | 'tab'; s: string; ref?: Ref; at: number }
const unq = (s: string) => s.replace(/''/g, "'")
export function tokens(f: string): Tok[] {
  const o: Tok[] = []; let i = 0; const n = f.length
  while (i < n) {
    const ch = f[i], rest = i ? f.slice(i, i + 400) : f; let m: RegExpExecArray | null
    if (/\s/.test(ch)) { let j = i + 1; while (j < n && /\s/.test(f[j])) j++; o.push({ k: 'ws', s: f.slice(i, j), at: i }); i = j; continue }
    if (ch === '"') { let j = i + 1; while (j < n) { if (f[j] === '"') { if (f[j + 1] === '"') { j += 2; continue } break } j++ } o.push({ k: 'str', s: f.slice(i, j + 1), at: i }); i = j + 1; continue }
    if (/['A-Za-z$\d[_\\\u0080-\uffff]/.test(ch) && (m = RE_REF.exec(rest))) {
      let sheet: string | undefined = m[1] !== undefined ? unq(m[1]) : m[2], sheet2: string | undefined; if (sheet && !/^\[/.test(sheet)) { const q = sheet.split(':'); if (q.length === 2) [sheet, sheet2] = q }
      let ref: Ref
      if (m[4] !== undefined) { const r1 = +m[6] - 1, c1 = colNum(m[4]); ref = { sheet, sheet2, r1, c1, r2: m[8] ? +m[10] - 1 : r1, c2: m[8] ? colNum(m[8]) : c1, a: [!!m[5], !!m[3], m[8] ? !!m[9] : !!m[5], m[8] ? !!m[7] : !!m[3]], kind: m[8] ? 'range' : 'cell', spill: !!m[11] }; if (ref.r1 >= 0 && ref.r1 < MAXR && c1 < MAXC && ref.c2 < MAXC) { o.push({ k: 'ref', s: m[0], ref, at: i }); i += m[0].length; continue } }
      else if (m[13] !== undefined) { ref = { sheet, sheet2, r1: 0, r2: MAXR - 1, c1: colNum(m[13]), c2: colNum(m[15]), a: [false, !!m[12], false, !!m[14]], kind: 'cols' }; o.push({ k: 'ref', s: m[0], ref, at: i }); i += m[0].length; continue }
      else { ref = { sheet, sheet2, c1: 0, c2: MAXC - 1, r1: +m[17] - 1, r2: +m[19] - 1, a: [!!m[16], false, !!m[18], false], kind: 'rows' }; o.push({ k: 'ref', s: m[0], ref, at: i }); i += m[0].length; continue }
    }
    if ((m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest))) { o.push({ k: 'num', s: m[0], at: i }); i += m[0].length; continue }
    if ((m = /^#(?:NULL!|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A|SPILL!|CALC!|CIRC!|BUSY!|GETTING_DATA)/i.exec(rest))) { o.push({ k: 'err', s: m[0].toUpperCase(), at: i }); i += m[0].length; continue }
    if ((m = /^(?:(?:'(?:[^']|'')+'|(?:\[\d+\])?[\w.\u0080-\uffff]+)!)#REF!/i.exec(rest))) { o.push({ k: 'err', s: '#REF!', at: i }); i += m[0].length; continue }
    if ((m = /^(?:(?:'(?:[^']|'')+'|[\w.\u0080-\uffff]+)!)?[A-Za-z_\\\u0080-\uffff][\w.\\?\u0080-\uffff]*/.exec(rest))) {
      let e = i + m[0].length; if (f[e] === '[') { let d = 0, j = e; do { if (f[j] === "'") j++; else if (f[j] === '[') d++; else if (f[j] === ']') d--; j++ } while (d && j < n); o.push({ k: 'tab', s: f.slice(i, j), at: i }); i = j; continue }
      o.push({ k: 'id', s: m[0], at: i }); i = e; continue }
    if (ch === '[') { let d = 0, j = i; do { if (f[j] === "'") j++; else if (f[j] === '[') d++; else if (f[j] === ']') d--; j++ } while (d && j < n); o.push({ k: 'tab', s: f.slice(i, j), at: i }); i = j; continue }
    m = /^(<>|<=|>=|[-+*/^&=<>%(){},;:@!])/.exec(rest); if (!m) throw new Error(`“${ch}” doesn't belong in a formula.`)
    o.push({ k: 'op', s: m[0], at: i }); i += m[0].length
  }
  return o
}
const BP: Record<string, number> = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 }
export function parse(f: string): Node {
  const T = tokens(f.replace(/^=/, '')).filter(t => t.k !== 'ws'); let i = 0
  const peek = (s: string) => T[i]?.k === 'op' && T[i].s === s, need = (s: string) => { if (!peek(s)) throw new Error(T[i] ? `Expected “${s}” before “${T[i].s}”.` : `A “${s}” is missing.`); i++ }
  const args = () => { const a: (Node | null)[] = []; if (peek(')')) { i++; return a } for (;;) { if (peek(',') || peek(';')) { a.push(null); i++; if (peek(')')) { a.push(null); i++; return a } continue } a.push(expr(0)); if (peek(')')) { i++; return a } if (peek(',') || peek(';')) { i++; if (peek(')')) { a.push(null); i++; return a } } else need(')') } }
  const lit = (): Node => { let s = 1; while (peek('-') || peek('+')) { if (T[i].s === '-') s = -s; i++ } const t = T[i++]; if (!t) throw new Error('This list isn\'t finished.'); if (t.k === 'num') return { t: 'num', v: s * +t.s }; if (t.k === 'str') return { t: 'str', v: t.s.slice(1, -1).replace(/""/g, '"') }; if (t.k === 'err') return { t: 'err', v: t.s }; if (t.k === 'id' && /^(true|false)$/i.test(t.s)) return { t: 'bool', v: /^t/i.test(t.s) }; throw new Error(`“${t.s}” can't be used in a list.`) }
  const atom = (): Node => {
    const t = T[i++]; if (!t) throw new Error('This formula isn\'t finished.')
    switch (t.k) {
      case 'num': return { t: 'num', v: +t.s }
      case 'str': return { t: 'str', v: t.s.slice(1, -1).replace(/""/g, '"') }
      case 'err': return { t: 'err', v: t.s }
      case 'ref': return { t: 'ref', ref: t.ref! }
      case 'tab': { const j = t.s.indexOf('['); return { t: 'table', name: t.s.slice(0, j), spec: t.s.slice(j) } }
      case 'id': { if (peek('(')) { i++; return { t: 'fn', name: t.s.replace(/^(_xlfn\.|_xlws\.|_xludf\.)+/i, '').toUpperCase(), args: args() } } if (/^true$/i.test(t.s)) return { t: 'bool', v: true }; if (/^false$/i.test(t.s)) return { t: 'bool', v: false }; const q = t.s.lastIndexOf('!'); return q > 0 ? { t: 'name', sheet: unq(t.s.slice(0, q).replace(/^'|'$/g, '')), v: t.s.slice(q + 1) } : { t: 'name', v: t.s.replace(/^_xlpm\./, '') } }
      case 'op':
        if (t.s === '(') { const x = expr(0); if (peek(',')) { const xs = [x]; while (peek(',')) { i++; xs.push(expr(0)) } need(')'); return { t: 'union', xs } } need(')'); return x }
        if (t.s === '{') { const rows: Node[][] = [[]]; for (;;) { rows[rows.length - 1].push(lit()); if (peek(',')) i++; else if (peek(';')) { i++; rows.push([]) } else { need('}'); return { t: 'arr', rows } } } }
        if (t.s === '-') return { t: 'neg', x: post(atom()) }; if (t.s === '+') return { t: 'pos', x: post(atom()) }; if (t.s === '@') return { t: 'at', x: post(atom()) }
    }
    throw new Error(`“${t.s}” is in the wrong place.`)
  }
  const post = (x: Node): Node => { for (;;) { if (peek('%')) { i++; x = { t: 'pct', x } } else if (peek('(') && (x.t === 'fn' || x.t === 'call')) { i++; x = { t: 'call', f: x, args: args() } } else if (peek(':')) { i++; const r = post(atom()); x = { t: 'fn', name: ':', args: [x, r] } } else return x } }
  const expr = (bp: number): Node => { let l = post(atom()); for (;;) { const t = T[i]; if (!t || t.k !== 'op' || !(BP[t.s] > bp)) return l; i++; l = { t: 'op', op: t.s, l, r: expr(BP[t.s]) } } }
  const x = expr(0); if (T[i]) throw new Error(`“${T[i].s}” is in the wrong place.`); return x
}
/** Text of a reference. */
export function refText(r: Ref): string {
  const d = (b: boolean) => b ? '$' : '', pre = r.sheet !== undefined ? (r.sheet2 !== undefined ? `'${(r.sheet + ':' + r.sheet2).replace(/'/g, "''")}'` : quoteSheet(r.sheet)) + '!' : ''
  if (r.kind === 'cols') return `${pre}${d(r.a[1])}${colName(r.c1)}:${d(r.a[3])}${colName(r.c2)}`
  if (r.kind === 'rows') return `${pre}${d(r.a[0])}${r.r1 + 1}:${d(r.a[2])}${r.r2 + 1}`
  const p = `${pre}${d(r.a[1])}${colName(r.c1)}${d(r.a[0])}${r.r1 + 1}`
  return r.kind === 'range' ? `${p}:${d(r.a[3])}${colName(r.c2)}${d(r.a[2])}${r.r2 + 1}` : p + (r.spill ? '#' : '')
}
/** Change every reference. The function returns a new reference, null for a lost one (#REF!), or the same object to leave it as it is. */
export function mapRefs(f: string, fn: (r: Ref) => Ref | null): string {
  if (!/[A-Za-z$]\$?\d|:/.test(f)) return f
  let T: Tok[]; try { T = tokens(f.startsWith('=') ? f.slice(1) : f) } catch { return f }
  let o = f.startsWith('=') ? '=' : ''; for (const t of T) { if (t.k !== 'ref') { o += t.s; continue } const r = fn(t.ref!); o += r === t.ref ? t.s : r ? refText(r) : '#REF!' } return o
}
/** Move the relative parts, as when a formula is copied somewhere else. */
export const shift = (f: string, dr: number, dc: number) => !dr && !dc ? f : mapRefs(f, r => {
  const n = { ...r, a: r.a }; if (r.kind !== 'cols') { if (!r.a[0]) n.r1 += dr; if (!r.a[2]) n.r2 += dr } if (r.kind !== 'rows') { if (!r.a[1]) n.c1 += dc; if (!r.a[3]) n.c2 += dc }
  return n.r1 < 0 || n.c1 < 0 || n.r2 < 0 || n.c2 < 0 || n.r1 >= MAXR || n.r2 >= MAXR || n.c1 >= MAXC || n.c2 >= MAXC ? null : n })
/** Rows or columns were put in (n > 0) or taken out (n < 0) at a position on one sheet. */
export const resize = (f: string, own: string, sheet: string, axis: 'r' | 'c', at: number, n: number) => mapRefs(f, r => {
  if ((r.sheet ?? own).toLowerCase() !== sheet.toLowerCase() || r.sheet2 !== undefined || (axis === 'r' ? r.kind === 'cols' : r.kind === 'rows')) return r
  const p = axis === 'r' ? [r.r1, r.r2] : [r.c1, r.c2], q = [...p]; if (n > 0) { if (p[0] >= at) q[0] += n; if (p[1] >= at) q[1] += n } else { const e = at - n; if (p[0] >= at && p[1] < e) return null; const f1 = (x: number, end: boolean) => x < at ? x : x < e ? (end ? at - 1 : at) : x + n; q[0] = f1(p[0], false); q[1] = f1(p[1], true) }
  if (q[0] === p[0] && q[1] === p[1]) return r; return axis === 'r' ? { ...r, r1: q[0], r2: q[1] } : { ...r, c1: q[0], c2: q[1] } })
export const renameSheet = (f: string, was: string, now: string) => { const w = was.toLowerCase(); return mapRefs(f, r => r.sheet?.toLowerCase() === w || r.sheet2?.toLowerCase() === w ? { ...r, sheet: r.sheet!.toLowerCase() === w ? now : r.sheet, sheet2: r.sheet2?.toLowerCase() === w ? now : r.sheet2 } : r) }
export const parseRange = (s: string): Ref | null => { try { const t = tokens(s.trim().replace(/^=/, '')); return t.length === 1 && t[0].k === 'ref' ? norm(t[0].ref!) : null } catch { return null } }
export const norm = (r: Ref): Ref => r.r1 <= r.r2 && r.c1 <= r.c2 ? r : { ...r, r1: Math.min(r.r1, r.r2), r2: Math.max(r.r1, r.r2), c1: Math.min(r.c1, r.c2), c2: Math.max(r.c1, r.c2) }
