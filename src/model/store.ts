/**
 * A model is a set of small named values that are never changed in place: "o/ab12" is an object, "m/x9" a mesh,
 * "p/tex/layer/3,4" a square of pixels. Undo, live editing, merging and saving all work with the difference
 * between an old and a new value, so there is only one thing to get right.
 */
export type Val = any
export type Entry = { id: number; name: string; ch: Map<string, [Val, Val]>; a?: any; b?: any; at: number; redo?: any }
const isObj = (v: any): v is Record<string, any> => !!v && typeof v === 'object' && !ArrayBuffer.isView(v) && !Array.isArray(v)
const isBuf = (v: any): v is Uint8Array => ArrayBuffer.isView(v)
export function same(a: any, b: any): boolean {
  if (a === b) return true; if (a == null || b == null) return a == b; if (typeof a !== 'object' || typeof b !== 'object') return a !== a && b !== b
  if (isBuf(a) || isBuf(b)) { if (!isBuf(a) || !isBuf(b) || a.length !== b.length || a.constructor !== b.constructor) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true }
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i])); if (Array.isArray(b)) return false
  const k = Object.keys(a).filter(q => a[q] !== undefined), l = Object.keys(b).filter(q => b[q] !== undefined); return k.length === l.length && k.every(q => same(a[q], b[q]))
}
/** Meshes only mix when they are made of the same faces. */
const mixable = (a: any, b: any) => a?.T !== 'mesh' || (b?.T === 'mesh' && a.p.length === b.p.length && same(a.fo, b.fo) && same(a.fi, b.fi))

// ---- the difference between two values ----
export type Delta = { v: Val } | { d: 1 } | { o: Record<string, Delta> } | { n: number; i: Uint32Array; x: any }
/** null when nothing changed. */
export function diff(a: Val, b: Val): Delta | null {
  if (a === b) return null; if (b === undefined) return { d: 1 }
  if (isBuf(a) && isBuf(b) && a.constructor === b.constructor && a.length === b.length) {
    // runs of changed numbers: [start, length] pairs, then the numbers
    const r: number[] = []; let n = 0; for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) { const l = r.length; if (l && i - r[l - 2] - r[l - 1] < 4) { n += i + 1 - r[l - 2] - r[l - 1]; r[l - 1] = i + 1 - r[l - 2] } else { r.push(i, 1); n++ } }
    if (!r.length) return null; if (n > b.length * .7) return { v: b }; const x = new (b.constructor as any)(n); for (let q = 0, z = 0; q < r.length; q += 2) for (let k = 0; k < r[q + 1]; k++) x[z++] = b[r[q] + k]; return { n: b.length, i: Uint32Array.from(r), x } }
  if (isObj(a) && isObj(b) && mixable(a, b)) { const o: Record<string, Delta> = {}; let any = false; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const q = diff(a[k], b[k]); if (q) { o[k] = q; any = true } } return any ? { o } : null }
  return same(a, b) ? null : { v: b }
}
export function apply(a: Val, d: Delta): Val {
  if ('v' in d) return d.v; if ('d' in d) return undefined
  if ('o' in d) { const o: Record<string, any> = isObj(a) ? { ...a } : {}; for (const k in d.o) { const v = apply(o[k], d.o[k]); if (v === undefined) delete o[k]; else o[k] = v } return o }
  if (!isBuf(a) || a.length !== d.n) return a; const o = (a as Uint8Array).slice(); for (let q = 0, z = 0; q < d.i.length; q += 2) for (let k = 0; k < d.i[q + 1]; k++) o[d.i[q] + k] = d.x[z++]; return o
}
/** Bring the change from `a` to `b` into `cur`, which may have moved on meanwhile. */
export function rebase(cur: Val, a: Val, b: Val): Val {
  if (cur === a) return b; if (a === b) return cur; if (cur === undefined && a !== undefined && b !== undefined) return cur /* gone is gone */; if (isBuf(cur) && isBuf(a) && isBuf(b) && cur.length === a.length && a.length === b.length) { const o = cur.slice(); for (let i = 0; i < o.length; i++) if (a[i] !== b[i]) o[i] = b[i]; return same(o, cur) ? cur : o }
  if (isObj(cur) && isObj(a) && isObj(b) && mixable(cur, a) && mixable(a, b)) { const o: Record<string, any> = { ...cur }; let hit = false; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (same(a[k], b[k])) continue; const v = rebase(cur[k], a[k], b[k]); if (same(v, cur[k])) continue; hit = true; if (v === undefined) delete o[k]; else o[k] = v } return hit ? o : cur }
  return same(cur, b) ? cur : b
}

export class Store {
  m = new Map<string, Val>(); hist: Entry[] = []; hi = -1; savedId = 0; odd = false; seq = 0
  /** Values as they were when the change that is under way began. */
  open: Map<string, Val> | null = null; name = ''; private before: any
  /** Set by the editor: what is selected, so undo can bring it back. */
  mark: () => any = () => null; onChange: (keys: Set<string>) => void = () => {}; onStep: () => void = () => {}
  /** Set by the live link. */
  sent: ((name: string) => void) | null = null
  private wait = new Set<string>(); private bytes = 0
  get<T = any>(k: string): T { return this.m.get(k) as T }
  *all<T = any>(p: string): IterableIterator<[string, T]> { for (const [k, v] of this.m) if (k.startsWith(p)) yield [k.slice(p.length), v] }
  private put(k: string, v: Val) { if (v === undefined) this.m.delete(k); else this.m.set(k, v); this.wait.add(k) }
  /** Tell whoever shows the model what changed. */
  flush() { if (!this.wait.size) return; const w = this.wait; this.wait = new Set(); this.onChange(w) }
  begin(name: string) { if (this.open) this.commit(); this.open = new Map(); this.name = name; this.before = this.mark() }
  set(k: string, v: Val) { const was = this.m.get(k); if (was === v) return; if (!this.open) throw new Error('Change outside a step: ' + k); if (!this.open.has(k)) this.open.set(k, was); this.put(k, v) }
  del(k: string) { this.set(k, undefined) }
  commit(merge?: string): Entry | null {
    const o = this.open; if (!o) return null; this.open = null; const ch = new Map<string, [Val, Val]>(); for (const [k, was] of o) { const now = this.m.get(k); if (!same(was, now)) ch.set(k, [was, now]) } this.flush(); if (!ch.size) { this.onStep(); return null }
    const last = this.hist[this.hi], t = Date.now(); this.hist.length = this.hi + 1
    if (merge && last?.name === this.name && (last as any).merge === merge && t - last.at < 1500 && last.id !== this.savedId) { for (const [k, [a, b]] of ch) { const q = last.ch.get(k); last.ch.set(k, [q ? q[0] : a, b]) } last.at = t; last.b = this.mark(); last.id = ++this.seq; this.sent?.(this.name); this.onStep(); return last }
    const e: Entry & { merge?: string } = { id: ++this.seq, name: this.name, ch, a: this.before, b: this.mark(), at: t, merge }; this.hist.push(e); this.hi++
    this.bytes = 0; for (const h of this.hist) for (const [a, b] of h.ch.values()) this.bytes += sizeOf(a) + sizeOf(b); while (this.hist.length > 1 && (this.hist.length > 200 || this.bytes > 3e8)) { for (const [a, b] of this.hist[0].ch.values()) this.bytes -= sizeOf(a) + sizeOf(b); this.hist.shift(); this.hi-- }
    this.sent?.(this.name); this.onStep(); return e
  }
  /** Put everything back the way it was before begin(). */
  cancel() { const o = this.open; if (!o) return; for (const [k, was] of o) this.put(k, was); this.open = null; this.flush(); this.sent?.(''); this.onStep() }
  /** One change in one go. */
  tx<T>(name: string, f: () => T, merge?: string): T { this.begin(name); try { const r = f(); this.commit(merge); return r } catch (e) { this.cancel(); throw e } }
  /** Undo and redo move only what that step changed, so work by other people stays. */
  private turn(e: Entry, back: boolean) { for (const [k, [a, b]] of e.ch) { const cur = this.m.get(k); const v = back ? rebase(cur, b, a) : rebase(cur, a, b); if (v !== cur) this.put(k, v) } this.flush(); this.sent?.(back ? 'Undo' : 'Redo') }
  undo(): Entry | null { if (this.open) { this.cancel(); return null } const e = this.hist[this.hi]; if (!e) return null; this.hi--; this.turn(e, true); this.onStep(); return e }
  redo(): Entry | null { if (this.open) return null; const e = this.hist[this.hi + 1]; if (!e) return null; this.hi++; this.turn(e, false); this.onStep(); return e }
  go(i: number) { while (this.hi > i && this.undo()); while (this.hi < i && this.redo()); }
  get own() { return (this.hist[this.hi]?.id ?? 0) !== this.savedId }
  get dirty() { return this.odd || this.own }
  saved(id = this.hist[this.hi]?.id ?? 0) { this.savedId = id; this.odd = false; this.onStep() }
  /** A value that came from someone else. It is no step of mine, but what I am in the middle of has to know. */
  take(k: string, v: Val, prev: Val) { if (this.open?.has(k)) this.open.set(k, rebase(this.open.get(k), prev, v)); this.put(k, v) }
  load(m: Map<string, Val>) { this.m = m; this.hist = []; this.hi = -1; this.savedId = 0; this.open = null; this.odd = false; this.wait.clear() }
}
export const sizeOf = (v: any): number => isBuf(v) ? v.byteLength : Array.isArray(v) ? v.length * 8 : isObj(v) ? Object.values(v).reduce((a: number, q) => a + sizeOf(q), 40) : 16

// ---- as bytes ----
const TYPES = [Uint8Array, Uint16Array, Uint32Array, Float32Array, Float64Array, Int32Array, Uint8ClampedArray] as any[]
/** Any mix of plain values and number arrays, as one block of bytes. */
export function pack(v: any): Uint8Array {
  const bufs: Uint8Array[] = []; let at = 0; const walk = (x: any): any => { if (isBuf(x)) { const u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength), r = { $: [TYPES.indexOf(x.constructor), at, (x as any).length] }; bufs.push(u); at += u.length + 7 & ~7; return r } if (Array.isArray(x)) return x.map(walk); if (isObj(x)) { const o: any = {}; for (const k in x) if (x[k] !== undefined) o[k] = walk(x[k]); return o } return x }
  const j = new TextEncoder().encode(JSON.stringify(walk(v))), h = 8 + (j.length + 7 & ~7), o = new Uint8Array(h + at); new DataView(o.buffer).setUint32(0, j.length, true); o.set(j, 8); let p = h; for (const b of bufs) { o.set(b, p); p += b.length + 7 & ~7 } return o
}
export function unpack(u: Uint8Array): any {
  if (u.byteOffset & 7) u = u.slice(); const n = new DataView(u.buffer, u.byteOffset).getUint32(0, true), h = 8 + (n + 7 & ~7), walk = (x: any): any => { if (Array.isArray(x)) return x.map(walk); if (isObj(x)) { if (Array.isArray(x.$)) { const [t, a, l] = x.$, C = TYPES[t]; if (!C || !(l >= 0) || h + a + l * C.BYTES_PER_ELEMENT > u.length) throw new Error('This file is damaged.'); return new C(u.slice(h + a, h + a + l * C.BYTES_PER_ELEMENT).buffer) } const o: any = {}; for (const k of Object.keys(x)) if (k !== '__proto__') o[k] = walk(x[k]); return o } return x }
  return walk(JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + n))))
}
const pipe = async (b: Uint8Array, s: any) => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(s)).arrayBuffer())
export const squeeze = (b: Uint8Array) => pipe(b, new CompressionStream('deflate-raw')), unsqueeze = (b: Uint8Array) => pipe(b, new DecompressionStream('deflate-raw'))
/** A short number that stands for a value. */
export function hash(v: any): number { let h = 2166136261; const n = (x: number) => { h = Math.imul(h ^ x, 16777619) }, go = (x: any) => { if (x == null) n(1); else if (typeof x === 'number') { const r = Math.round(x * 1e5); n(r | 0); n(r / 4294967296 | 0) } else if (typeof x === 'boolean') n(x ? 3 : 1); else if (typeof x === 'string') for (let i = 0; i < x.length; i++) n(x.charCodeAt(i)); else if (isBuf(x)) { const u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength), m = u.length & ~3, w = x.byteOffset & 3 ? null : new Uint32Array(x.buffer, x.byteOffset, m >> 2); if (w) for (let i = 0; i < w.length; i++) n(w[i]); else for (let i = 0; i < m; i++) n(u[i]); for (let i = m; i < u.length; i++) n(u[i]) } else if (Array.isArray(x)) { n(x.length); x.forEach(go) } else for (const k of Object.keys(x).sort()) if (x[k] !== undefined && x[k] !== false) { go(k); go(x[k]) } }; go(v); return h >>> 0 }
export const uid = () => { const a = crypto.getRandomValues(new Uint32Array(2)); return (a[0].toString(36) + a[1].toString(36)).slice(0, 9) }
