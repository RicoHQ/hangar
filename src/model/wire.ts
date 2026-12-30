import { sb, type Profile } from '../lib'
import { b64, un64 } from './io'
import type { Mesh } from './geo'
import { apply, diff, hash, pack, rebase, same, squeeze, unpack, unsqueeze, type Delta, type Store, type Val } from './store'
/**
 * Several people in one model at the same time.
 * Everyone sends the difference that each step makes. Those differences are lined up by a shared clock, so that all
 * screens end with the same model whatever order they arrived in. What is still on its way is laid on top.
 */
const CHUNK = 170_000, DIRECT = 1_300_000, PIECE = 16_000_000, KEEP = 45_000
type Vec = Record<string, number>
type Op = { l: number; f: string; s: number; d: Delta; at: number }
type Row = { b: Val; ops: Op[]; v: Val }
type Msg = { k: 'op' | 'hi' | 'all' | 'sum' | 'again' | 'saved'; f: string; to?: string; s: number; l: number; ops?: [string, Delta][]; name?: string; vec?: Vec; sum?: number; tab?: Record<string, number>; put?: [string, Val][]; gone?: string[]; from?: number }
export type Mate = Profile & { k: string; edit: boolean; ready: boolean; sel: string[]; act: string | null; work: string; ask?: number; cam?: number[] }
/** Is this still a mesh whose parts belong together? */
const sound = (m: any) => { if (m?.T !== 'mesh') return true; const q = m as Mesh, n = q.fo.length - 1, c = q.fi.length, v = q.p.length / 3; if (n < 0 || q.fo[n] !== c || q.uv.length !== c * 2 || q.fm.length !== n || q.fs.length !== n || (q.vc && q.vc.length !== c * 4) || (q.ek && q.ek.length !== q.ev?.length) || (q.sk && q.sk.w.length !== v * 4) || (q.mk && q.mk.length !== v)) return false; for (let i = 0; i < c; i++) if (q.fi[i] >= v) return false; return true }
const step = (v: Val, d: Delta) => { if (v === undefined && ('o' in d || 'i' in d)) return v /* a change to something that is gone */; const n = apply(v, d); return sound(n) ? n : v }, before = (a: Op, b: Op) => a.l - b.l || (a.f < b.f ? -1 : a.f > b.f ? 1 : a.s - b.s)
const sums = new WeakMap<object, number>(), sumOf = (k: string, v: Val) => { if (v === undefined) return 0; let h = typeof v === 'object' && v ? sums.get(v) : hash(v); if (h === undefined) sums.set(v, h = hash(v)); return Math.imul(h ^ hash(k), 0x9e3779b1) >>> 0 }
export type Opts = { item: string; project: string; me: Profile; canEdit: boolean; changed: () => void; saved: () => void; where: () => { sel: string[]; act: string | null; work: string } }
export class Wire {
  me = crypto.randomUUID().slice(0, 8); mates: Mate[] = []; ready = false; loading = false; dead = false; trouble = false; lastEdit = 0; lastSave = Date.now()
  private rows = new Map<string, Row>(); private lam = 0; private seq = 0; private vec: Vec = {}; private sentLog: { s: number; m: Msg }[] = []; private wait = new Map<string, Msg>(); private gapAt = 0; private chan: any; private joined = false; private synced = false; private ask = 0; private askAt = 0; private tries = 0
  private parts = new Map<string, { n: number; got: string[]; t: number }>(); private out = Promise.resolve(); private inn = Promise.resolve(); private pend = 0; private timers: any[] = []; private touched = new Set<string>(); private flushAt = 0; private sumAt = 0; private here = ''; private hereAt = 0; private answered = new Map<string, number>(); private off = 0; private n = 0
  constructor(public s: Store, private o: Opts) {
    for (const [k, v] of s.m) this.rows.set(k, { b: v, ops: [], v }); s.sent = () => this.local()
    this.chan = sb.channel(`item:${o.item}`, { config: { private: true, broadcast: { self: false }, presence: { key: this.me } } }).on('broadcast', { event: 'm' }, ({ payload }: any) => this.part(payload)).on('presence', { event: 'sync' }, () => this.seen()).subscribe((q: string) => { if (this.dead) return; if (q === 'SUBSCRIBED') { const again = this.synced; this.joined = true; this.track(); if (again) this.need() } else this.joined = false }); this.timers.push(setInterval(() => this.tick(), 150))
  }
  get editors() { return this.mates.filter(m => m.edit && m.ready) }
  /** Is somebody else holding this model as well, with everything I did? */
  get shared() { return this.ready && this.editors.length > 0 && !this.pend && !this.touched.size }
  /** The one who answers newcomers and saves for everyone. */
  get first() { return this.o.canEdit && this.ready && this.editors.every(m => m.k > this.me) }
  private track() { if (!this.joined || this.dead) return; const { me, canEdit } = this.o, w = this.o.where(); this.here = JSON.stringify(w); this.hereAt = Date.now(); this.chan.track({ id: me.id, name: me.name, color: me.color, k: this.me, edit: canEdit, ready: this.ready, sel: w.sel.slice(0, 40), act: w.act, work: w.work, ask: this.ask || undefined }) }
  private seen() {
    if (this.dead) return; const st = this.chan.presenceState(), l: Mate[] = []; for (const [k, a] of Object.entries(st) as [string, any[]][]) { if (k === this.me) continue; const p = a.at(-1); if (p?.k) l.push({ id: p.id, name: p.name, color: p.color, k: p.k, edit: p.edit, ready: p.ready, sel: p.sel ?? [], act: p.act ?? null, work: p.work ?? '', ask: p.ask }) } this.mates = l.sort((a, b) => a.k < b.k ? -1 : 1)
    if (!this.synced && Object.keys(st).length) { this.synced = true; if (this.editors.length) this.need(); else this.go() } else if (!this.ready && this.synced && !this.editors.length && !this.askAt) this.go()
    if (this.first) for (const m of this.mates) if (m.ask && (this.answered.get(m.k) ?? 0) < m.ask) { this.answered.set(m.k, m.ask); this.tell(m.k, null) } this.o.changed()
  }
  private go() { this.ready = true; this.loading = false; this.ask = 0; this.askAt = 0; this.tries = 0; this.track(); this.local(); this.o.changed() }
  /** Ask the others for whatever I don't have. */
  need() { if (this.dead || !this.joined || !this.editors.length) { if (!this.ready && this.synced) this.go(); return } const now = Date.now(); if (now - this.askAt < 2500) return; this.askAt = now; if (!this.ready) { this.loading = true; this.o.changed() } if (this.o.canEdit) { const tab: Record<string, number> = {}; for (const [k, r] of this.rows) if (r.v !== undefined) tab[k] = sumOf(k, r.v); this.post({ k: 'hi', to: this.boss, tab }) } else { this.ask = Math.max(this.ask + 1, now); this.track() } }
  private get boss() { return this.editors[0]?.k }
  /** Give someone everything that is different for them. */
  private tell(to: string, tab: Record<string, number> | null) { this.local(); const put: [string, Val][] = [], gone: string[] = []; for (const [k, r] of this.rows) { if (r.v === undefined) { if (tab?.[k] !== undefined) gone.push(k); continue } if (!tab || tab[k] !== sumOf(k, r.v)) put.push([k, r.v]) } if (tab) for (const k in tab) if (!this.rows.has(k)) gone.push(k); this.post({ k: 'all', to, put, gone, vec: { ...this.vec, [this.me]: this.seq }, tab: tab ? undefined : {} }) }

  // ---- what I do ----
  private local() { if (!this.ready) return; for (const k of this.changedKeys()) this.touched.add(k); if (!this.s.open || performance.now() - this.flushAt > 140) this.flush() }
  /** Everything whose value isn't the one that the others know. */
  private changedKeys(): string[] { const o: string[] = []; for (const [k, v] of this.s.m) { const r = this.rows.get(k); if (!r || r.v !== v) o.push(k) } for (const [k, r] of this.rows) if (r.v !== undefined && !this.s.m.has(k)) o.push(k); return o }
  private flush() { if (!this.touched.size) return; this.flushAt = performance.now(); const ops: [string, Delta][] = [], now = Date.now(), send = this.o.canEdit; let l = 0; for (const k of this.touched) { const v = this.s.m.get(k); let r = this.rows.get(k); const d = diff(r?.v, v); if (!d) { if (r && v !== undefined) r.v = v; continue } if (!l) l = ++this.lam; if (!r) this.rows.set(k, r = { b: undefined, ops: [], v: undefined }); if (this.mates.length) r.ops.push({ l, f: this.me, s: this.seq + 1, d, at: now }); else r.b = v; r.v = v; ops.push([k, d]) } this.touched.clear(); if (!ops.length) return; this.seq++; this.vec[this.me] = this.seq; this.lastEdit = now; if (!send || !this.mates.length) return; const m: Msg = { k: 'op', f: this.me, s: this.seq, l, ops }; this.sentLog.push({ s: this.seq, m }); while (this.sentLog.length > 300) this.sentLog.shift(); this.ship(m) }

  // ---- what the others do ----
  private take(m: Msg) {
    if (this.dead) return; this.lam = Math.max(this.lam, m.l ?? 0)
    switch (m.k) {
      case 'hi': if (this.ready) this.tell(m.f, m.tab ?? null); return
      case 'again': for (const q of this.sentLog) if (q.s >= m.from!) this.ship({ ...q.m, to: m.f }); if (!this.sentLog.length || this.sentLog[0].s > m.from!) this.tell(m.f, null); return
      case 'all': { const t0 = this.total(), had = new Set<string>(); for (const [k, v] of m.put!) { had.add(k); this.base(k, v) } for (const k of m.gone!) this.base(k, undefined); if (m.tab) for (const k of [...this.rows.keys()]) if (!had.has(k) && this.rows.get(k)!.v !== undefined && !this.rows.get(k)!.ops.some(o => o.f === this.me)) this.base(k, undefined); for (const f in m.vec!) if (f !== this.me) this.vec[f] = Math.max(this.vec[f] ?? 0, m.vec![f]); this.s.flush(); if (this.total() !== t0) this.s.odd = true; for (const [k, w] of [...this.wait]) if (w.s <= (this.vec[w.f] ?? 0)) this.wait.delete(k); this.askAt = 0; if (!this.ready) this.go(); this.drain(); this.s.onStep(); return }
      case 'sum': { const v = m.vec!; let behind = false; for (const f in v) if (f !== this.me && v[f] > (this.vec[f] ?? 0)) { behind = true; if (!this.gapAt) this.gapAt = Date.now() } if (!behind && !this.touched.size && !this.pend && Object.keys(this.vec).every(f => (v[f] ?? 0) === this.vec[f]) && m.sum !== this.total()) { if (m.f === this.boss && !this.first) { this.off++; if (this.off > 1) { this.off = 0; this.askAt = 0; this.need() } } } else this.off = 0; return }
      case 'saved': { const v = m.vec!; this.lastSave = Date.now(); if (!this.touched.size && Object.keys(this.vec).every(f => (v[f] ?? 0) >= this.vec[f])) this.s.saved(); this.o.saved(); return }
      case 'op': { if (m.s <= (this.vec[m.f] ?? 0)) return; if (!this.ready || m.s > (this.vec[m.f] ?? m.s - 1) + 1) { this.wait.set(m.f + m.s, m); if (this.ready && !this.gapAt) this.gapAt = Date.now(); return } this.run(m); this.drain() }
    }
  }
  private drain() { for (let go = true; go;) { go = false; for (const [k, m] of this.wait) if (m.s === (this.vec[m.f] ?? m.s - 1) + 1) { this.wait.delete(k); this.run(m); go = true } else if (m.s <= (this.vec[m.f] ?? 0)) this.wait.delete(k) } if (!this.wait.size) this.gapAt = 0 }
  private run(m: Msg) { this.vec[m.f] = m.s; const now = Date.now(); for (const [k, d] of m.ops!) { let r = this.rows.get(k); if (!r) this.rows.set(k, r = { b: undefined, ops: [], v: undefined }); const op: Op = { l: m.l, f: m.f, s: m.s, d, at: now }, last = r.ops.at(-1), was = r.v; if (!last || before(last, op) < 0) { r.ops.push(op); r.v = step(r.v, d) } else { let i = r.ops.length; while (i > 0 && before(op, r.ops[i - 1]) < 0) i--; r.ops.splice(i, 0, op); let v = r.b; for (const q of r.ops) v = step(v, q.d); r.v = same(v, was) ? was : v } this.show(k, was, r.v) } this.lastEdit = now; this.s.flush(); this.s.odd = true; this.s.onStep() }
  private base(k: string, v: Val) { const r = this.rows.get(k), was = r?.v; if (r) { r.b = v; r.v = v; r.ops = r.ops.filter(o => o.f === this.me && o.s > (this.vec[this.me] ?? 0)) } else this.rows.set(k, { b: v, ops: [], v }); this.show(k, was, v) }
  /** Bring a change into what is on the screen, keeping what I haven't sent yet. */
  private show(k: string, a: Val, b: Val) { if (a === b) return; const cur = this.s.m.get(k), v = cur === a ? b : same(a, b) ? cur : rebase(cur, a, b); this.s.take(k, sound(v) ? v : b, a) }
  private total() { let h = 0; for (const [k, r] of this.rows) if (r.v !== undefined) h = h + sumOf(k, r.v) >>> 0; return h }
  private tick() {
    if (this.dead) return; const now = Date.now(); if (this.ready && this.s.open && this.mates.length) { for (const k of this.s.open.keys()) this.touched.add(k); this.flush() } if (this.joined && now - this.hereAt > 350 && JSON.stringify(this.o.where()) !== this.here) this.track()
    if (this.gapAt && now - this.gapAt > 1300) { this.gapAt = now; const who = new Set([...this.wait.values()].map(m => m.f)); if (who.size && this.o.canEdit && ++this.tries < 4) for (const f of who) { if (this.mates.some(m => m.k === f)) this.post({ k: 'again', to: f, from: (this.vec[f] ?? 0) + 1 }); else { this.askAt = 0; this.need() } } else { this.tries = 0; this.askAt = 0; this.need(); if (!who.size) this.gapAt = 0 } }
    if (this.askAt && now - this.askAt > 7000) { this.askAt = 0; if (this.editors.length && ++this.tries < 5) this.need(); else { this.tries = 0; if (!this.ready) this.go() } }
    if (this.ready && this.o.canEdit && this.mates.length && !this.touched.size && !this.s.open && now - this.sumAt > (now - this.lastEdit < 12000 ? 3000 : 20000)) { this.sumAt = now; this.post({ k: 'sum', vec: { ...this.vec }, sum: this.total() }) }
    for (const [i, p] of this.parts) if (now - p.t > 40000) this.parts.delete(i); if (this.n++ % 40 === 0) for (const r of this.rows.values()) while (r.ops.length && now - r.ops[0].at > KEEP) r.b = step(r.b, r.ops.shift()!.d)
  }
  /** After a save, tell the others that there is nothing left to save. */
  told() { this.lastSave = Date.now(); if (this.mates.length && this.o.canEdit) this.post({ k: 'saved', vec: { ...this.vec } }) }

  // ---- getting it across ----
  private post(m: Partial<Msg> & { k: Msg['k'] }) { if (!this.o.canEdit) return; this.ship({ f: this.me, s: this.seq, l: this.lam, ...m }) }
  private ship(m: Msg) { this.pend++; this.out = this.out.then(async () => { try { if (this.dead) return; const z = await squeeze(pack(m)), i = this.me + (this.n++).toString(36) + Math.random().toString(36).slice(2, 5), send = (p: any) => this.chan.send({ type: 'broadcast', event: 'm', payload: { i, to: m.to, ...p } }); if (z.length > DIRECT) { const u: string[] = []; for (let q = 0; q < z.length; q += PIECE) { const path = `${this.o.project}/live/${crypto.randomUUID()}`, r = await sb.storage.from('files').upload(path, new Blob([z.subarray(q, q + PIECE) as BlobPart], { type: 'application/octet-stream' }), { contentType: 'application/octet-stream' }); if (r.error) throw r.error; u.push(path) } setTimeout(() => { sb.storage.from('files').remove(u).then(() => {}, () => {}) }, 120_000); await send({ u }); return } const t = b64(z), c = Math.ceil(t.length / CHUNK); for (let q = 0; q < c; q++) { await send({ n: q, c, d: t.slice(q * CHUNK, (q + 1) * CHUNK) }); if (c > 1) await new Promise(r => setTimeout(r, 40)) } this.trouble = false } catch (e) { console.error(e); this.trouble = true } finally { this.pend--; if (!this.pend) this.o.changed() } }) }
  private part(p: any) { if (this.dead || (p.to && p.to !== this.me)) return; let get: () => Promise<Uint8Array>; if (p.u) get = async () => { const l: Blob[] = []; for (const u of p.u as string[]) { const r = await sb.storage.from('files').download(u); if (r.error) throw r.error; l.push(r.data) } return new Uint8Array(await new Blob(l).arrayBuffer()) }; else if (p.c === 1) get = async () => un64(p.d); else { let q = this.parts.get(p.i); if (!q) this.parts.set(p.i, q = { n: 0, got: [], t: 0 }); q.t = Date.now(); if (q.got[p.n] === undefined) { q.got[p.n] = p.d; q.n++ } if (q.n < p.c) return; this.parts.delete(p.i); const s = q.got.join(''); get = async () => un64(s) } this.inn = this.inn.then(async () => { try { const m = unpack(await unsqueeze(await get())); this.take(m) } catch (e) { console.error(e); if (this.ready) { this.askAt = 0; this.need() } } }) }
  end() { this.dead = true; this.s.sent = null; this.timers.forEach(clearInterval); sb.removeChannel(this.chan) }
}
