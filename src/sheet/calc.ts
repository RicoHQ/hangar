import { dateFromSerial, dateToSerial, parseValue } from 'numfmt'
import { parse, norm, type Node, type Ref } from './parse'

/** Working out formulas. Values are plain numbers, text, true/false and null (empty); errors are Err objects. */
export class Err { constructor(public code: string) {} toString() { return this.code } }
export const E = { na: new Err('#N/A'), val: new Err('#VALUE!'), ref: new Err('#REF!'), div: new Err('#DIV/0!'), num: new Err('#NUM!'), name: new Err('#NAME?'), nul: new Err('#NULL!'), spill: new Err('#SPILL!'), calc: new Err('#CALC!'), circ: new Err('#CIRC!'), busy: new Err('#BUSY!') }
const ERRS = new Map(Object.values(E).map(e => [e.code, e])); export const errOf = (s: string) => ERRS.get(s.toUpperCase()) ?? new Err(s)
export type Scalar = number | string | boolean | null | Err
export type Mat = Scalar[][]
export class Rng { constructor(public x: Ctx, public s: number, public r1: number, public c1: number, public r2: number, public c2: number) {} get h() { return this.r2 - this.r1 + 1 } get w() { return this.c2 - this.c1 + 1 } at(r: number, c: number): Scalar { return this.x.host.get(this.s, this.r1 + r, this.c1 + c) }
  /** The part that can hold anything, so that A:A doesn't mean a million rows. */
  clip(): Rng { const u = this.x.host.used(this.s); return this.r2 <= u.r && this.c2 <= u.c ? this : new Rng(this.x, this.s, this.r1, this.c1, Math.max(this.r1, Math.min(this.r2, u.r)), Math.max(this.c1, Math.min(this.c2, u.c))) }
  mat(): Mat { const q = this.clip(), o: Mat = []; for (let r = 0; r < q.h; r++) { const l: Scalar[] = []; for (let c = 0; c < q.w; c++) l.push(q.at(r, c)); o.push(l) } return o } }
export class Multi { constructor(public xs: Rng[]) {} }
export class Lam { constructor(public ps: string[], public body: Node, public x: Ctx) {} call(a: V[]): V { const env = new Map(this.x.env); this.ps.forEach((p, i) => env.set(p.toLowerCase(), i < a.length ? a[i] : undefined as any)); return ev(this.body, { ...this.x, env }) } }
export type V = Scalar | Mat | Rng | Multi | Lam
export type Table = { name: string; s: number; r1: number; c1: number; r2: number; c2: number; cols: string[]; head: boolean; total: boolean }
export type Host = { sheet(name: string): number; sheetName(s: number): string; sheets(): number[]; get(s: number, r: number, c: number): Scalar; used(s: number): { r: number; c: number }; name(n: string, s: number): Node | null; table(n: string): Table | null; tableAt?(s: number, r: number, c: number): Table | null; formula(s: number, r: number, c: number): string | undefined; hidden(s: number, r: number, onlyFilter: boolean): boolean; spill(s: number, r: number, c: number): { h: number; w: number } | null; ext?(name: string, args: Scalar[]): V }
export type Ctx = { host: Host; s: number; r: number; c: number; env: Map<string, V> }
export type Fn = (a: V[], x: Ctx, nodes: (Node | null)[]) => V

export const isErr = (v: any): v is Err => v instanceof Err
export const isMat = (v: any): v is Mat => Array.isArray(v)
export const S1900 = (s: number) => { const d = dateFromSerial(s) as number[]; return { y: d[0], m: d[1], d: d[2], h: d[3], mi: d[4], s: d[5] } }
export const serial = (y: number, m: number, d: number, h = 0, mi = 0, s = 0) => { const t = new Date(Date.UTC(2000, 0, 1)); t.setUTCFullYear(y, m - 1, d); return (dateToSerial([t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), 0, 0, 0] as any) as number) + (h * 3600 + mi * 60 + s) / 86400 }
export const nowSerial = () => { const d = new Date(); return serial(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds() + d.getMilliseconds() / 1000) }
export const toNum = (v: Scalar): number => { if (typeof v === 'number') return v; if (v === null || v === undefined) return 0; if (typeof v === 'boolean') return v ? 1 : 0; if (v instanceof Err) throw v; const s = v.trim(); if (s === '') throw E.val; const n = Number(s); if (!Number.isNaN(n)) return n; const p = parseValue(s) as any; if (p && typeof p.value === 'number') return p.value; throw E.val }
export const genNum = (n: number): string => { if (!Number.isFinite(n)) return '#NUM!'; if (n === 0) return '0'; const a = Math.abs(n); let s = a >= 1e21 || a < 1e-9 ? n.toExponential(14) : String(+n.toPrecision(15)); if (/e/.test(s)) s = s.replace(/\.?0+e/, 'e').replace(/e([+-])(\d)$/, 'e$10$2').replace('e', 'E'); return s }
export const toStr = (v: Scalar): string => { if (typeof v === 'string') return v; if (v === null || v === undefined) return ''; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (v instanceof Err) throw v; return genNum(v) }
export const toBool = (v: Scalar): boolean => { if (typeof v === 'boolean') return v; if (typeof v === 'number') return v !== 0; if (v === null || v === undefined) return false; if (v instanceof Err) throw v; if (/^true$/i.test(v)) return true; if (/^false$/i.test(v)) return false; throw E.val }
/** Turn anything into rows and columns. */
export const mat = (v: V): Mat => isMat(v) ? v : v instanceof Rng ? v.mat() : v instanceof Multi ? v.xs.flatMap(q => q.mat()) : v instanceof Lam ? [[E.calc]] : [[v]]
export const one = (v: V, x?: Ctx): Scalar => { if (v instanceof Rng) { if (v.h === 1 && v.w === 1) return v.at(0, 0); if (x) { if (v.w === 1 && x.r >= v.r1 && x.r <= v.r2) return v.at(x.r - v.r1, 0); if (v.h === 1 && x.c >= v.c1 && x.c <= v.c2) return v.at(0, x.c - v.c1) } return v.at(0, 0) } if (isMat(v)) return v[0]?.[0] ?? null; if (v instanceof Multi) return E.val; if (v instanceof Lam) return E.calc; return v }
export const big = (v: V) => v instanceof Rng ? v.h > 1 || v.w > 1 : isMat(v) ? v.length > 1 || (v[0]?.length ?? 0) > 1 : false
/** Run a function on every element, stretching single values, rows and columns to fit. */
export function over(as: V[], f: (...a: Scalar[]) => Scalar, errs = false): V {
  const run = (a: Scalar[]): Scalar => { try { if (!errs) for (const q of a) if (q instanceof Err) return q; const v = f(...a); return typeof v === 'number' && !Number.isFinite(v) ? E.num : v } catch (e) { if (e instanceof Err) return e; throw e } }
  if (!as.some(big)) return run(as.map(a => one(a)))
  const m = as.map(mat), h = Math.max(...m.map(q => q.length)), w = Math.max(...m.map(q => q[0]?.length ?? 0)), o: Mat = []
  for (let r = 0; r < h; r++) { const l: Scalar[] = []; for (let c = 0; c < w; c++) { let bad = false; const a = m.map(q => { const R = q.length === 1 ? 0 : r, row = q[R], C = row && row.length === 1 ? 0 : c; if (!row || C >= row.length) { bad = true; return E.na } return row[C] }); l.push(bad ? E.na : run(a)) } o.push(l) } return o
}
export function compare(a: Scalar, b: Scalar): number { // numbers < text < true/false
  if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0; if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0
  const k = (v: any) => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2, d = k(a) - k(b); if (d) return d
  if (typeof a === 'string') { const x = a.toLowerCase(), y = (b as string).toLowerCase(); return x === y ? 0 : x.localeCompare(y) || (x < y ? -1 : 1) }
  const n = +(a as any) - +(b as any); return Math.abs(n) < 1e-15 * Math.max(Math.abs(+(a as any)), Math.abs(+(b as any))) ? 0 : n
}
const tidy = (n: number, a: number, b: number) => Math.abs(n) < 1e-15 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : n
export const OPS: Record<string, (a: Scalar, b: Scalar) => Scalar> = {
  '+': (a, b) => { const x = toNum(a), y = toNum(b); return tidy(x + y, x, y) }, '-': (a, b) => { const x = toNum(a), y = toNum(b); return tidy(x - y, x, y) }, '*': (a, b) => toNum(a) * toNum(b), '/': (a, b) => { const y = toNum(b), x = toNum(a); if (y === 0) throw E.div; return x / y },
  '^': (a, b) => { const x = toNum(a), y = toNum(b); if (x === 0 && y === 0) throw E.num; if (x === 0 && y < 0) throw E.div; const r = x ** y; if (Number.isNaN(r)) throw E.num; return r }, '&': (a, b) => toStr(a) + toStr(b),
  '=': (a, b) => compare(a, b) === 0, '<>': (a, b) => compare(a, b) !== 0, '<': (a, b) => compare(a, b) < 0, '>': (a, b) => compare(a, b) > 0, '<=': (a, b) => compare(a, b) <= 0, '>=': (a, b) => compare(a, b) >= 0,
}
export const FN = new Map<string, Fn>(), LAZY = new Map<string, (n: (Node | null)[], x: Ctx) => V>()
export const VOLATILE = /\b(NOW|TODAY|RAND|RANDBETWEEN|RANDARRAY|OFFSET|INDIRECT|CELL|INFO|IMPORTFILE|ASKDATA)\s*\(/i
export function refV(ref: Ref, x: Ctx): V {
  const r = norm(ref); if (r.sheet2 !== undefined) { const a = x.host.sheet(r.sheet!), b = x.host.sheet(r.sheet2); if (a < 0 || b < 0) return E.ref; const l = x.host.sheets(), i = l.indexOf(a), j = l.indexOf(b); return new Multi(l.slice(Math.min(i, j), Math.max(i, j) + 1).map(s => new Rng(x, s, r.r1, r.c1, r.r2, r.c2))) }
  const s = r.sheet === undefined ? x.s : x.host.sheet(r.sheet); if (s < 0) return E.ref
  if (r.spill) { const q = x.host.spill(s, r.r1, r.c1); return q ? new Rng(x, s, r.r1, r.c1, r.r1 + q.h - 1, r.c1 + q.w - 1) : E.ref } return new Rng(x, s, r.r1, r.c1, r.r2, r.c2)
}
/** Table1[[#Headers],[Price]:[Tax]] and friends. */
export function tableV(name: string, spec: string, x: Ctx): V {
  const t = name ? x.host.table(name) : x.host.tableAt?.(x.s, x.r, x.c) ?? null; if (!t) return E.ref; let body = spec.slice(1, -1).trim(), thisRow = false; if (/^@/.test(body)) { thisRow = true; body = body.slice(1).trim() }
  const parts = body.includes('[') ? [...body.matchAll(/\[((?:[^\][']|'.)*)\]/g)].map(m => m[1]) : body ? [body] : [], span = /\]\s*:\s*\[/.test(body), un = (s: string) => s.replace(/'(.)/g, '$1').trim().toLowerCase(), names = parts.filter(p => !p.trim().startsWith('#')), keys = parts.filter(p => p.trim().startsWith('#')).map(p => p.trim().toLowerCase())
  let c1 = t.c1, c2 = t.c2; if (names.length) { const i = t.cols.findIndex(c => c.toLowerCase() === un(names[0])), j = span ? t.cols.findIndex(c => c.toLowerCase() === un(names[names.length - 1])) : i; if (i < 0 || j < 0) return E.ref; c1 = t.c1 + Math.min(i, j); c2 = t.c1 + Math.max(i, j) }
  const top = t.r1 + (t.head ? 1 : 0), end = t.r2 - (t.total ? 1 : 0); if (thisRow || keys.includes('#this row')) return x.r >= top && x.r <= end ? new Rng(x, t.s, x.r, c1, x.r, c2) : E.val
  const all = keys.includes('#all'), h = keys.includes('#headers'), d = keys.includes('#data'), T = keys.includes('#totals'); if (all) return new Rng(x, t.s, t.r1, c1, t.r2, c2); if (h && !t.head || T && !t.total) return E.ref
  return h || T ? new Rng(x, t.s, h ? t.r1 : d ? top : t.r2, c1, T ? t.r2 : d ? end : t.r1, c2) : new Rng(x, t.s, top, c1, end, c2)
}
export function ev(n: Node, x: Ctx): V {
  switch (n.t) {
    case 'num': case 'str': case 'bool': return n.v
    case 'err': return errOf(n.v)
    case 'ref': return refV(n.ref, x)
    case 'name': { const k = n.v.toLowerCase(); if (!n.sheet && x.env.has(k)) return x.env.get(k)!; const s = n.sheet ? x.host.sheet(n.sheet) : x.s, d = x.host.name(n.v, s); if (d) return ev(d, { ...x, env: new Map() }); const t = x.host.table(n.v); if (t) return tableV(n.v, '[]', x); if (FN.has(n.v.toUpperCase())) return eta(n.v.toUpperCase(), x); return E.name }
    case 'table': return tableV(n.name, n.spec, x)
    case 'neg': return over([ev(n.x, x)], a => -toNum(a))
    case 'pos': return ev(n.x, x)
    case 'pct': return over([ev(n.x, x)], a => toNum(a) / 100)
    case 'at': return one(ev(n.x, x), x)
    case 'arr': return n.rows.map(r => r.map(q => ev(q, x) as Scalar))
    case 'union': { const o: Rng[] = []; for (const q of n.xs) { const v = ev(q, x); if (v instanceof Rng) o.push(v); else if (v instanceof Multi) o.push(...v.xs); else return E.val } return new Multi(o) }
    case 'op': { const a = ev(n.l, x), b = ev(n.r, x); if (a instanceof Lam || b instanceof Lam) return E.calc; return over([a, b], OPS[n.op]) }
    case 'call': { const f = ev(n.f, x); if (!(f instanceof Lam)) return isErr(f) ? f : E.ref; return f.call(n.args.map(a => a ? ev(a, x) : null)) }
    case 'fn': {
      const k = n.name.toLowerCase(); if (x.env.has(k)) { const f = x.env.get(k)!; if (f instanceof Lam) return f.call(n.args.map(a => a ? ev(a, x) : null)) }
      try {
        const z = LAZY.get(n.name); if (z) return z(n.args, x); const f = FN.get(n.name); if (f) { const v = f(n.args.map(a => a ? ev(a, x) : null), x, n.args); return typeof v === 'number' && !Number.isFinite(v) ? E.num : v }
        const d = x.host.name(n.name, x.s); if (d) { const l = ev(d, { ...x, env: new Map() }); if (l instanceof Lam) return l.call(n.args.map(a => a ? ev(a, x) : null)) }
      } catch (e) { if (e instanceof Err) return e; throw e } return E.name
    }
  }
}
/** SUM on its own inside BYROW(…, SUM) means LAMBDA(x, SUM(x)). */
class Eta extends Lam { constructor(private f: string, x: Ctx) { super([], { t: 'num', v: 0 }, x) } call(a: V[]): V { return FN.get(this.f)!(a, this.x, []) } }
const eta = (f: string, x: Ctx) => new Eta(f, x)
/** The final answer for a cell: one value, or a block that spills over its neighbours. */
export function answer(n: Node, x: Ctx): Scalar | Mat { const v = ev(n, x); if (v instanceof Lam) return E.calc; if (v instanceof Multi) return E.val; if (v instanceof Rng) return v.h === 1 && v.w === 1 ? v.at(0, 0) ?? 0 : v.mat().map(r => r.map(q => q ?? 0)); if (isMat(v)) { if (!v.length || !v[0].length) return E.calc; return v.length === 1 && v[0].length === 1 ? v[0][0] ?? 0 : v } return v ?? 0 }
const cache = new Map<string, Node | Error>()
export function compile(f: string): Node { let n = cache.get(f); if (!n) { try { n = parse(f) } catch (e: any) { n = e as Error } if (cache.size > 50000) cache.clear(); cache.set(f, n) } if (n instanceof Error) throw n; return n }
/** Every cell and range a formula reads directly. */
export function reads(n: Node, x: Ctx, out: { s: number; r1: number; c1: number; r2: number; c2: number }[] = [], seen = new Set<string>()): typeof out {
  const add = (v: V) => { if (v instanceof Rng) out.push(v); else if (v instanceof Multi) out.push(...v.xs) }
  const go = (q: Node | null) => { if (!q) return; switch (q.t) {
    case 'ref': if (q.ref.spill) { const s = q.ref.sheet === undefined ? x.s : x.host.sheet(q.ref.sheet); out.push({ s, r1: q.ref.r1, c1: q.ref.c1, r2: q.ref.r1, c2: q.ref.c1 }) } else add(refV(q.ref, x)); break
    case 'table': add(tableV(q.name, q.spec, x)); break
    case 'name': { const k = q.v.toLowerCase(); if (seen.has(k)) return; seen.add(k); const d = x.host.name(q.v, q.sheet ? x.host.sheet(q.sheet) : x.s); if (d) go(d); else { const t = x.host.table(q.v); if (t) add(tableV(q.v, '[]', x)) } break }
    case 'fn': { q.args.forEach(go); if (!FN.has(q.name) && !LAZY.has(q.name)) { const d = x.host.name(q.name, x.s); if (d && !seen.has(q.name)) { seen.add(q.name); go(d) } } if (q.name === ':') { const v = ev(q, x); add(v) } break }
    case 'call': go(q.f); q.args.forEach(go); break
    case 'op': go(q.l); go(q.r); break
    case 'neg': case 'pos': case 'pct': case 'at': go(q.x); break
    case 'union': q.xs.forEach(go); break } }
  go(n); return out
}
