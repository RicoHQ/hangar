import { adjBy, adjFn, forgetLuts } from './adjust'
import { Comp } from './comp'
import { applyFilter } from './filters'
import { GL, type Tex } from './gl'
import { blankLayer, homography, isAffine, mapPath, refresh, warpQuad } from './raster'
import { clamp, copy, cx, each, hex2, inter, mk, rgb2, touch, trimBox, uid, union, vers, type C, type Doc, type Layer, type Params, type Rect, type TextInfo } from './types'
import { toast } from '../ui'
import type { Live } from './live'

export type Patch = { c: C; x: number; y: number; d: ImageData }
export type Entry = { id: number; name: string; doc: Doc; act: string[]; patches: Patch[]; bytes: number; at: number }
export type P2 = { x: number; y: number }
/** A mode with its own handles and Apply/Cancel: transform, crop, liquify, a preview dialog. */
export type Session = { name: string; apply: () => void | Promise<void>; cancel: () => void; down?: (p: P2, e: Ptr) => void; move?: (p: P2, e: Ptr) => void; up?: (p: P2, e: Ptr) => void; hover?: (p: P2) => string | void; draw?: (g: CanvasRenderingContext2D) => void; key?: (e: KeyboardEvent) => boolean | void; kind: string; ui?: any; bare?: boolean }
export type Ptr = { shift: boolean; alt: boolean; ctrl: boolean; pr: number; pen: boolean; touch: boolean; sx: number; sy: number; dbl: boolean; tx: number; ty: number; right?: boolean }
export const cl = (l: Layer): Layer => ({ ...l, mask: l.mask && { ...l.mask }, children: l.children?.map(cl) })
export const cloneDoc = (d: Doc): Doc => ({ ...d, layers: d.layers.map(cl), guides: { v: [...d.guides.v], h: [...d.guides.h] } })
export const phone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 900
export const LIMIT = phone ? { side: 4096, area: 16e6 } : { side: 8192, area: 50e6 }
const canv = (d: Doc) => { const s = new Set<C>(); each(d.layers, l => { if (l.c) s.add(l.c); if (l.mask) s.add(l.mask.c); if (l.smart) s.add(l.smart.src) }); if (d.sel) s.add(d.sel); d.saved.forEach(q => s.add(q.c)); return s }
const boxes = new WeakMap<C, { v: number; b: Rect | null }>()
export const inked = (c: C): Rect | null => { const v = vers.get(c)?.v ?? 0, e = boxes.get(c); if (e && e.v === v) return e.b; const b = trimBox(c); boxes.set(c, { v, b }); return b }
export const emptyDoc = (w: number, h: number): Doc => ({ w, h, dpi: 72, layers: [], sel: null, guides: { v: [], h: [] }, paths: [], work: [], saved: [], slices: [], samplers: [], notes: [], counts: [], comps: [] })
/** A map of the plane: any affine move, or a true perspective one. */
export type Map2 = { f: (x: number, y: number) => number[]; a?: number[] } // a: x' = a0 x + a2 y + a4, y' = a1 x + a3 y + a5
export const affine = (a: number[]): Map2 => ({ a, f: (x, y) => [a[0] * x + a[2] * y + a[4], a[1] * x + a[3] * y + a[5]] })
export const mul = (m: number[], k: number[]) => [m[0] * k[0] + m[2] * k[1], m[1] * k[0] + m[3] * k[1], m[0] * k[2] + m[2] * k[3], m[1] * k[2] + m[3] * k[3], m[0] * k[4] + m[2] * k[5] + m[4], m[1] * k[4] + m[3] * k[5] + m[5]]
export const quadMap = (r: Rect, q: number[]): Map2 => { if (isAffine(q)) { const a = (q[2] - q[0]) / r.w, b = (q[3] - q[1]) / r.w, c = (q[6] - q[0]) / r.h, d = (q[7] - q[1]) / r.h; return affine([a, b, c, d, q[0] - a * r.x - c * r.y, q[1] - b * r.x - d * r.y]) } const h = homography(q); return { f: (x, y) => h((x - r.x) / r.w, (y - r.y) / r.h) } }

const SHOW = `uniform vec3 mx,my,c1,c2,pb; uniform vec2 D,V; uniform sampler2D L,K; uniform float hs,hq,tm,zm,gd; uniform int ch;
float sa(vec2 q){ return q.x<0.||q.y<0.||q.x>=D.x||q.y>=D.y?0.:texture(L,q/D).a; }
vec2 dq(vec2 s){ return vec2(dot(mx,vec3(s,1)),dot(my,vec3(s,1))); }
void main(){ vec2 s=vec2(P.x,V.y-P.y),q=dq(s); bool out_=q.x<0.||q.y<0.||q.x>=D.x||q.y>=D.y; vec3 r=pb;
 if(!out_){ vec4 c; if(zm>=1.){ vec2 k=floor(q)+.5+clamp((fract(q)-.5)*zm,-.5,.5); c=texture(T,k/D); } else c=texture(T,q/D);
  vec2 g=floor(s/gd); vec3 ck=mod(g.x+g.y,2.)<.5?c1:c2; if(ch==0) r=c.rgb+ck*(1.-c.a); else { vec4 u=U(c); r=vec3(ch==1?u.r:ch==2?u.g:ch==3?u.b:c.a); }
  if(hq>.5){ vec4 k=texture(K,q/D); r=mix(r,vec3(.93,.1,.12),.5*(1.-k.r)); }
  if(zm>=10.){ vec2 f=abs(fract(q-.5)-.5)*zm; if(min(f.x,f.y)<.6) r=mix(r,vec3(.5),.35); } }
 if(hs>.5){ bool i=sa(q)>=.5; if((sa(dq(s+vec2(1,0)))>=.5)!=i||(sa(dq(s+vec2(0,1)))>=.5)!=i||(sa(dq(s-vec2(1,0)))>=.5)!=i||(sa(dq(s-vec2(0,1)))>=.5)!=i) r=mod(s.x+s.y-tm,gd*1.2)<gd*.6?vec3(0):vec3(1); }
 O=vec4(r,1); }`

export class Editor {
  gl: GL; comp: Comp; doc: Doc = emptyDoc(1, 1); act: string[] = []; target: 'layer' | 'mask' = 'layer'; qm: C | null = null
  fg = '#000000'; bg = '#ffffff'; tool = 'move'; opts: Record<string, Params> = {}
  view = { px: 0, py: 0, z: 1, r: 0 }; vw = 1; vh = 1; dpr = 1; channel = 0
  show = { rulers: !phone, grid: false, guides: true, snap: true, extras: true, gridSize: 50 }
  live: Live | null = null; odd = false; paints = 0 // working together: the link, unsaved work by others, and a count of redraws
  hist: Entry[] = []; hi = -1; private seq = 0; private pend: Patch[] = []; savedId = 0; histSrc = 0
  session: Session | null = null; busy = ''; v = 0; hoverAt: P2 | null = null; rec: { id: string; p: any }[] | null = null; rough = false
  private subs = new Set<() => void>(); private raf = 0; private stale = true; out: Tex | null = null; private mip: Tex | null = null; private antT = 0; overlay: C | null = null; paintOverlay: (g: CanvasRenderingContext2D) => void = () => {}; dead = false; theme = { pb: [.2, .22, .24], c1: [1, 1, 1], c2: [.87, .88, .89] }; onframe: (() => void) | null = null; replay: ((id: string, p?: any) => void) | null = null

  constructor(public canvas: C) {
    this.gl = new GL(canvas); this.comp = new Comp(this.gl)
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(this.raf); this.raf = -1 }); canvas.addEventListener('webglcontextrestored', () => { forgetLuts(); this.gl = new GL(canvas); this.comp = new Comp(this.gl); this.out = this.mip = null; this.raf = 0; this.redraw() })
    if (phone) { LIMIT.side = Math.min(LIMIT.side, this.gl.max) } else LIMIT.side = Math.min(LIMIT.side, this.gl.max); const ant = () => { if (this.dead) return; if (this.doc.sel && !this.comp.hot && document.visibilityState === 'visible') { this.antT += 2; this.frame(false) } setTimeout(ant, 90) }; ant()
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); this.gl.gl.getExtension('WEBGL_lose_context')?.loseContext() }
  on = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  emit = () => { this.v++; this.subs.forEach(f => f()) }
  ver = () => this.v

  // ---- looking things up ----
  find(id: string | undefined, ls = this.doc.layers): Layer | null { for (const l of ls) { if (l.id === id) return l; const k = l.children && this.find(id, l.children); if (k) return k } return null }
  home(id: string): { list: Layer[]; i: number; group: Layer | null } | null { let r: any = null; each(this.doc.layers, (l, ls, g) => { if (l.id === id) r = { list: this.listOf(g ?? null), i: this.listOf(g ?? null).indexOf(l), group: g ?? null } }); return r }
  private listOf(g: Layer | null) { return g ? g.children! : this.doc.layers }
  get layer(): Layer | null { return this.find(this.act.at(-1)) }
  /** Chosen layers, bottom to top, leaving out ones whose group is chosen too. */
  get picked(): Layer[] { const o: Layer[] = [], go = (ls: Layer[]) => ls.forEach(l => { if (this.act.includes(l.id)) o.push(l); else if (l.children) go(l.children) }); go(this.doc.layers); return o }
  get dirty() { return this.odd || this.own }
  /** Changed by me since the last save. */
  get own() { return this.hist[this.hi]?.id !== this.savedId }
  opt(t = this.tool) { return this.opts[t] ??= {} }
  ctx() { return { fg: this.fg, bg: this.bg } }
  boxOf(l: Layer): Rect | null { if (l.children) return l.children.reduce<Rect | null>((a, c) => { const b = c.visible ? this.boxOf(c) : null; return b ? union(a, b) : a }, null); if (!l.c || l.kind === 'adjust') return null; if (l.kind === 'fill') return { x: 0, y: 0, w: this.doc.w, h: this.doc.h }; const b = inked(l.c); return b && { ...b, x: b.x + l.x, y: b.y + l.y } }
  boxAll(ls = this.picked) { return ls.reduce<Rect | null>((a, l) => { const b = this.boxOf(l); return b ? union(a, b) : a }, null) }
  selBox(): Rect | null { return this.doc.sel ? inked(this.doc.sel) : null }
  get full(): Rect { return { x: 0, y: 0, w: this.doc.w, h: this.doc.h } }

  // ---- drawing ----
  private part: Rect | null = null
  redraw = (deep = true, only?: Rect) => { if (deep) { this.paints++; this.part = only && (!this.stale || this.part) ? union(this.part, only) : null; this.stale = true } if (!this.raf && !this.dead) this.raf = requestAnimationFrame(() => { this.raf = 0; this.frame(true) }) }
  size(w: number, h: number, dpr: number) { if (w < 1 || h < 1) return; this.vw = w; this.vh = h; this.dpr = dpr; for (const c of [this.canvas, this.overlay]) if (c) { const W = Math.round(w * dpr), H = Math.round(h * dpr); if (c.width !== W || c.height !== H) { c.width = W; c.height = H } } this.frame(true) }
  /** Document to screen, as an affine map. */
  mat(): number[] { const { px, py, z, r } = this.view, c = Math.cos(r) * z, s = Math.sin(r) * z; let e = this.vw / 2 - c * px + s * py, f = this.vh / 2 - s * px - c * py; if (!r) { e = Math.round(e * this.dpr) / this.dpr; f = Math.round(f * this.dpr) / this.dpr } return [c, s, -s, c, e, f] }
  toScr(x: number, y: number) { const m = this.mat(); return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] }
  toDoc(x: number, y: number): P2 { const m = this.mat(), d = m[0] * m[3] - m[1] * m[2], X = x - m[4], Y = y - m[5]; return { x: (m[3] * X - m[2] * Y) / d, y: (-m[1] * X + m[0] * Y) / d } }
  zoomAt(z: number, sx = this.vw / 2, sy = this.vh / 2) { z = clamp(z, .01, 64); const p = this.toDoc(sx, sy); this.view = { ...this.view, z }; const q = this.toDoc(sx, sy); this.view = { ...this.view, px: this.view.px + p.x - q.x, py: this.view.py + p.y - q.y }; this.redraw(false); this.emit() }
  fit(r: Rect = this.full, max = phone ? 3 : 1) { const m = phone ? 12 : 36, t = this.view.r, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)), W = r.w * c + r.h * s, H = r.w * s + r.h * c; this.view = { px: r.x + r.w / 2, py: r.y + r.h / 2, z: Math.min((this.vw - m * 2) / W, (this.vh - m * 2) / H, max / this.dpr), r: t }; if (!(this.view.z > 0)) this.view.z = .1; this.redraw(false); this.emit() }
  compose() {
    const g = this.gl, r = this.part && this.out && this.stale && this.comp.hot && !this.comp.sub.size && this.comp.simple(this.doc.layers) ? inter({ x: Math.floor(this.part.x) - 1, y: Math.floor(this.part.y) - 1, w: Math.ceil(this.part.w) + 3, h: Math.ceil(this.part.h) + 3 }, this.full) : null
    if (r && r.w && r.h) { this.stale = false; this.part = null; g.clip = { ...r, W: this.doc.w, H: this.doc.h }; try { const t = this.comp.compose(this.doc); g.run('void main(){ O=texelFetch(T,ivec2(P),0); }', this.out, { T: t }, { rect: r }); g.free(t) } finally { g.clip = null } if (this.mip) { g.run('void main(){ O=texelFetch(T,ivec2(P),0); }', this.mip, { T: this.out }, { rect: r }); g.gl.bindTexture(g.gl.TEXTURE_2D, this.mip.t); g.gl.generateMipmap(g.gl.TEXTURE_2D) } return this.out! }
    this.part = null; if (this.stale || !this.out) { if (this.out) this.gl.free(this.out); this.out = this.comp.compose(this.doc); this.stale = false; if (this.mip) { this.gl.del(this.mip); this.mip = null } } return this.out }
  private frame(ov: boolean) {
    if (this.dead || this.raf === -1 || this.gl.gl.isContextLost()) return; try {
      const g = this.gl, gl = g.gl, out = this.compose(), m = this.mat(), k = 1 / this.dpr, d = m[0] * m[3] - m[1] * m[2], ia = m[3] / d, ic = -m[2] / d, ib = -m[1] / d, id = m[0] / d, zm = this.view.z * this.dpr; let t = out
      if (zm < 1) { if (!this.mip) { const c = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, c); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(out.w, out.h))) + 1, gl.RGBA8, out.w, out.h); const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); this.mip = { t: c, f, w: out.w, h: out.h }; g.run('void main(){ O=texelFetch(T,ivec2(P),0); }', this.mip, { T: out }); gl.bindTexture(gl.TEXTURE_2D, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE) } t = this.mip }
      const s = this.show.extras ? this.doc.sel : null; g.run(SHOW, null, { T: t, L: s ? g.up(s) : undefined, K: this.qm ? g.up(this.qm) : undefined, hs: s && !this.qm ? 1 : 0, hq: this.qm ? 1 : 0, tm: this.antT, zm, gd: 7 * this.dpr, ch: this.channel, V: [this.canvas.width, this.canvas.height], D: [out.w, out.h], mx: [ia * k, ic * k, -(ia * m[4] + ic * m[5])], my: [ib * k, id * k, -(ib * m[4] + id * m[5])], pb: this.theme.pb, c1: this.theme.c1, c2: this.theme.c2 }, { size: [this.canvas.width, this.canvas.height] })
      if (ov) { this.drawOver(); if (!this.comp.hot) g.tick(); this.onframe?.() }
    } catch (e: any) { console.error(e); if (!this.dead) toast(e.message) }
  }
  drawOver = () => { const c = this.overlay; if (!c) return; const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.save(); this.paintOverlay(g); g.restore() }

  // ---- history ----
  /** Remember a part of a canvas before changing it. */
  keep(c: C, r: Rect, from: C = c) { const q = inter({ x: Math.floor(r.x), y: Math.floor(r.y), w: Math.ceil(r.w) + 1, h: Math.ceil(r.h) + 1 }, { x: 0, y: 0, w: c.width, h: c.height }); if (q.w && q.h) this.pend.push({ c, x: q.x, y: q.y, d: cx(from).getImageData(q.x, q.y, q.w, q.h) }) }
  commit(name: string, merge = false) {
    const last = this.hist[this.hi], prev = last?.doc ?? null, mine = this.pend, now = Date.now(), had = last ? canv(last.doc) : new Set<C>(); let bytes = this.pend.reduce((a, p) => a + p.d.data.length, 0); const doc = cloneDoc(this.doc); for (const c of canv(doc)) if (!had.has(c)) bytes += c.width * c.height * 4
    this.hist.length = this.hi + 1; if (merge && last && this.hi > 0 && last.name === name && now - last.at < 1200) { last.doc = doc; last.act = [...this.act]; last.at = now; last.id = ++this.seq; last.patches.push(...this.pend); last.bytes += bytes } else { this.hist.push({ id: ++this.seq, name, doc, act: [...this.act], patches: this.pend, bytes, at: now }); this.hi++ } this.pend = []
    const ids = new Set<string>(); each(this.doc.layers, l => ids.add(l.id)); this.comp.sweep(ids); let sum = this.hist.reduce((a, e) => a + e.bytes, 0); const cap = phone ? 2.4e8 : 1.1e9; while ((sum > cap || this.hist.length > 80) && this.hist.length > 2) { const e = this.hist.shift()!; sum -= e.bytes; this.hi--; this.hist[0].patches = []; if (this.histSrc >= 0) this.histSrc = Math.max(0, this.histSrc - 1) }
    this.live?.local(prev, this.doc, mine, name); this.redraw(); this.emit()
  }
  private swap(p: Patch) { const g = cx(p.c), r = { x: p.x, y: p.y, w: p.d.width, h: p.d.height }, now = g.getImageData(r.x, r.y, r.w, r.h); g.putImageData(p.d, r.x, r.y); p.d = now; touch(p.c, r) }
  /** Put back anything changed since the last step. */
  revert() { for (const p of this.pend.reverse()) this.swap(p); this.pend = []; const e = this.hist[this.hi]; if (e) { this.doc = cloneDoc(e.doc); this.act = this.act.filter(i => this.find(i)); if (!this.act.length) this.act = e.act.filter(i => this.find(i)); this.live?.local(e.doc, this.doc, []) } this.comp.settle(); this.comp.heat(null); this.redraw(); this.emit() }
  go(i: number) { if (this.session) this.cancel(); i = clamp(i, 0, this.hist.length - 1); if (i === this.hi) return; if (this.qm) this.qm = null; const prev = this.hist[this.hi]?.doc ?? null, mine: Patch[] = []; while (this.hi > i) { [...this.hist[this.hi].patches].reverse().forEach(p => { this.swap(p); mine.push(p) }); this.hi-- } while (this.hi < i) { this.hi++; this.hist[this.hi].patches.forEach(p => { this.swap(p); mine.push(p) }) } const e = this.hist[i], size = this.doc.w !== e.doc.w || this.doc.h !== e.doc.h; this.doc = cloneDoc(e.doc); this.act = e.act.filter(q => this.find(q)); if (this.target === 'mask' && !this.layer?.mask) this.target = 'layer'; this.comp.heat(null); this.live?.local(prev, this.doc, mine); this.redraw(); if (size) this.fit(); this.emit() }
  undo = () => { if (this.session) { this.cancel(); return } if (this.hi > 0) this.go(this.hi - 1) }
  redo = () => { if (!this.session) this.go(this.hi + 1) }
  /** How one layer looked at an earlier step. */
  past(id: string, i: number): { c: C; x: number; y: number } | null { const l = this.find(id, this.hist[i]?.doc.layers); if (!l?.c) return null; const c = copy(l.c); for (let k = this.hi; k > i; k--) [...this.hist[k].patches].reverse().forEach(p => { if (p.c === l.c) cx(c).putImageData(p.d, p.x, p.y) }); return { c, x: l.x, y: l.y } }
  load(doc: Doc, name = 'Open') { this.hist = []; this.hi = -1; this.pend = []; this.session = null; this.qm = null; this.doc = doc; this.act = doc.layers.length ? [doc.layers.at(-1)!.id] : []; this.target = 'layer'; this.comp.heat(null); this.gl.drain(); this.commit(name); this.savedId = this.hist[0].id; this.fit() }

  // ---- sessions ----
  begin(s: Session) { if (this.session) this.cancel(); this.session = s; this.redraw(); this.emit() }
  async apply() { const s = this.session; if (!s) return; this.session = null; try { await s.apply() } catch (e: any) { toast(e.message); this.revert() } this.comp.settle(); this.redraw(); this.emit() }
  cancel = () => { const s = this.session; if (!s) return; this.session = null; this.unhold(); s.cancel(); this.comp.settle(); this.redraw(); this.emit() }
  async work<T>(what: string, f: () => Promise<T> | T): Promise<T | undefined> { if (this.busy) return; this.busy = what; this.emit(); await new Promise(r => setTimeout(r, 30)); try { return await f() } catch (e: any) { console.error(e); toast(e.message); this.revert() } finally { this.busy = ''; this.emit() } }

  // ---- layers ----
  pick(id: string, add = false) { if (this.session && this.session.kind !== 'pen') this.cancel(); if (add) this.act = this.act.includes(id) ? this.act.filter(i => i !== id) : [...this.act, id]; else this.act = [id]; this.target = 'layer'; this.redraw(false); this.emit() }
  add(l: Layer, over: Layer | null = this.layer) { const h = over && this.home(over.id); if (over?.children && over.open) over.children.push(l); else if (h) { let i = h.i + 1; if (!l.clip) while (h.list[i]?.clip) i++; h.list.splice(i, 0, l) } else this.doc.layers.push(l); this.act = [l.id]; this.target = 'layer'; return l }
  remove(ids: string[]) { let next: string | undefined; for (const id of ids) { const h = this.home(id); if (!h) continue; h.list.splice(h.i, 1); next = (h.list[h.i - 1] ?? h.list[h.i])?.id ?? h.group?.id } this.act = next && this.find(next) ? [next] : this.doc.layers.length ? [this.doc.layers.at(-1)!.id] : []; this.target = 'layer' }
  name(base: string) { let n = 0; each(this.doc.layers, l => { const m = l.name.match(new RegExp(`^${base} (\\d+)$`)); if (m) n = Math.max(n, +m[1]) }); return `${base} ${n + 1}` }
  blank(name = this.name('Layer')) { const l = blankLayer('pixel', name); l.c = mk(this.doc.w, this.doc.h); return l }
  fresh(l: Layer) { refresh(this.gl, l, this.doc, this.ctx()); return l }
  raster(l: Layer) { if (l.kind === 'pixel' || l.kind === 'group' || l.kind === 'adjust') return l; if (l.c) l.c = copy(l.c); l.kind = 'pixel'; delete l.text; delete l.shape; delete l.smart; delete l.fill; return l }
  dup(l: Layer): Layer { const o = cl(l), go = (k: Layer) => { k.id = uid(); if (k.kind === 'pixel' && k.c) k.c = copy(k.c); if (k.mask) k.mask.c = copy(k.mask.c); k.children?.forEach(go) }; go(o); return o }
  /** One surface with only these layers on it. */
  flat(ls: Layer[] | null = null): C { const t = this.comp.compose(ls ? { ...this.doc, layers: ls } : this.doc, ls ?? undefined), c = this.gl.toCanvas(t); this.gl.free(t); return c }
  /** Pixels for the wand, fills and so on: whole picture or one layer, document sized. */
  grab(all: boolean, l = this.layer): ImageData { if (all || !l || l.kind === 'group' || l.kind === 'adjust') return this.gl.read(this.compose()); if (l.kind === 'pixel' && !l.x && !l.y && l.c!.width === this.doc.w && l.c!.height === this.doc.h) return cx(l.c!).getImageData(0, 0, this.doc.w, this.doc.h); const c = mk(this.doc.w, this.doc.h); if (l.c) cx(c).drawImage(l.c, l.x, l.y); return cx(c).getImageData(0, 0, this.doc.w, this.doc.h) }
  color(x: number, y: number, size: number, all: boolean): string | null { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= this.doc.w || y >= this.doc.h) return null; const h = size >> 1, r = inter({ x: x - h, y: y - h, w: size, h: size }, this.full), l = this.layer, d = all || !l?.c ? this.gl.read(this.compose(), r).data : cx(l.c).getImageData(r.x - l.x, r.y - l.y, r.w, r.h).data; let a = 0, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) { const k = d[i + 3]; a += k; for (let c = 0; c < 3; c++) s[c] += d[i + c] * k } return a ? rgb2(s[0] / a, s[1] / a, s[2] / a) : null }
  /** Make sure a pixel layer reaches everywhere it may be painted. */
  reach(l: Layer, r: Rect = this.full) { const b = l.c ? { x: l.x, y: l.y, w: l.c.width, h: l.c.height } : null; if (b && r.x >= b.x && r.y >= b.y && r.x + r.w <= b.x + b.w && r.y + r.h <= b.y + b.h) return l.c!; const u = union(b, r), c = mk(u.w, u.h); if (l.c) cx(c).drawImage(l.c, l.x - u.x, l.y - u.y); l.c = c; l.x = u.x; l.y = u.y; return c }
  /** The canvas that brushes, fills and filters act on, or null with a reason shown. */
  surface(say = true): { c: C; x: number; y: number; mask: boolean; l: Layer | null } | null {
    if (this.qm) return { c: this.qm, x: 0, y: 0, mask: true, l: null }; const l = this.layer, no = (t: string) => { if (say) toast(t); return null }
    if (!l) return no('Pick a layer first.'); if (l.lock) return no(`“${l.name}” is locked. Unlock it in the Layers panel.`)
    if (l.mask && (this.target === 'mask' || l.kind === 'adjust' || l.kind === 'group' || l.kind === 'fill')) { const m = l.mask; if (m.x > 0 || m.y > 0 || m.x + m.c.width < this.doc.w || m.y + m.c.height < this.doc.h) { const u = union({ x: m.x, y: m.y, w: m.c.width, h: m.c.height }, this.full), c = mk(u.w, u.h), g = cx(c); g.fillStyle = '#fff'; g.fillRect(0, 0, u.w, u.h); g.clearRect(m.x - u.x, m.y - u.y, m.c.width, m.c.height); g.drawImage(m.c, m.x - u.x, m.y - u.y); m.c = c; m.x = u.x; m.y = u.y } return { c: m.c, x: m.x, y: m.y, mask: true, l } }
    if (l.kind === 'group') return no('A group has no pixels of its own. Pick a layer inside it.'); if (l.kind === 'adjust') return no('Adjustment layers have no pixels. Add a mask to paint where it shows.'); if (!l.visible) return no(`“${l.name}” is hidden. Show it first.`)
    if (l.kind !== 'pixel') { this.raster(l); if (say) toast(`“${l.name}” was turned into pixels. Undo brings it back.`) } return { c: this.reach(l), x: l.x, y: l.y, mask: false, l }
  }

  // ---- selection ----
  setSel(c: C | null, how = 'new', name = 'Selection', quiet = false) {
    const old = this.doc.sel; let o = c; if (c && old && how !== 'new') { o = copy(old); const g = cx(o); g.globalCompositeOperation = how === 'add' ? 'source-over' : how === 'sub' ? 'destination-out' : 'destination-in'; g.drawImage(c, 0, 0) } else if (c && how === 'sub' && !old) { o = mk(this.doc.w, this.doc.h); const g = cx(o); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.globalCompositeOperation = 'destination-out'; g.drawImage(c, 0, 0) }
    if (o) { touch(o); if (!inked(o)) { o = null; if (!quiet) toast(how === 'int' || how === 'sub' ? 'Nothing is left selected.' : 'Nothing was selected.') } } if (old && !o) this.lastSel = old; this.doc.sel = o; if (!quiet) this.commit(name); else this.redraw(false)
  }
  lastSel: C | null = null
  maskSel(m: Uint8Array | Uint8ClampedArray, r: Rect = this.full): C { const c = mk(this.doc.w, this.doc.h), d = new ImageData(r.w, r.h), u = new Uint32Array(d.data.buffer); for (let i = 0; i < m.length; i++) if (m[i]) u[i] = (m[i] << 24 | 0xffffff) >>> 0; cx(c).putImageData(d, r.x, r.y); return c }
  selMask(r: Rect = this.full): Uint8Array { const o = new Uint8Array(r.w * r.h); if (!this.doc.sel) return o.fill(255); const d = cx(this.doc.sel).getImageData(r.x, r.y, r.w, r.h).data; for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3]; return o }
  drawSel(f: (g: CanvasRenderingContext2D) => void, aa = true, feather = 0): C { let c = mk(this.doc.w, this.doc.h); const g = cx(c); g.fillStyle = g.strokeStyle = '#fff'; f(g); if (!aa) { const d = g.getImageData(0, 0, c.width, c.height), u = d.data; for (let i = 3; i < u.length; i += 4) u[i] = u[i] > 127 ? 255 : 0; g.putImageData(d, 0, 0) } if (feather > 0) c = this.soft(c, feather); return c }
  soft(c: C, px: number): C { const t = this.gl.gauss(this.gl.up(c), px / 2), o = this.gl.toCanvas(t); this.gl.free(t); return o }
  /** Cut a picture down to the selection. */
  clipSel(c: C, x = 0, y = 0) { if (this.doc.sel) { const g = cx(c); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(this.doc.sel, -x, -y); g.restore() } return c }

  // ---- filters and adjustments on pixels ----
  /** Run a filter or adjustment on the current layer, inside the selection. */
  private held: { set: (c: C) => void; c: C } | null = null
  unhold() { this.held?.set(this.held.c); this.held = null }
  effect(kind: 'filter' | 'adj', id: string, p: Params, live: boolean): boolean {
    this.unhold(); const l = this.layer; if (kind === 'filter' && l?.kind === 'smart' && this.target === 'layer' && !this.qm && !this.doc.sel) { const s = { ...l.smart!, filters: [...l.smart!.filters, { id, p: structuredClone(p) }] }; if (live) { const k = this.fresh({ ...l, smart: s }); this.comp.stand(l.id, { t: this.gl.up(k.c!), x: k.x, y: k.y, own: false }); this.redraw(); return true } l.smart = s; this.fresh(l); return true }
    const s = this.surface(!live); if (!s) return false; const g = this.gl, src = g.up(s.c); let t: Tex; if (kind === 'filter') t = applyFilter(g, id, src, p, this.ctx()); else { t = g.get(src.w, src.h); g.blend(t, src, 0, 0); const a = adjBy(id); g.adjust(t, adjFn(a, p), a.uni!(p, g), 1, 'normal', null) }
    if (this.doc.sel) { const o = g.get(src.w, src.h, false); g.run('uniform sampler2D Nw,L; uniform vec2 o; void main(){ ivec2 q=ivec2(P+o),z=textureSize(L,0); float k=q.x<0||q.y<0||q.x>=z.x||q.y>=z.y?0.:texelFetch(L,q,0).a; O=mix(texelFetch(T,ivec2(P),0),texelFetch(Nw,ivec2(P),0),k); }', o, { T: src, Nw: t, L: g.up(this.doc.sel), o: [s.x, s.y] }); g.free(t); t = o }
    if (s.l?.lockAlpha && !s.mask) { const o = g.get(src.w, src.h, false); g.run('uniform sampler2D Nw; void main(){ float a=texelFetch(T,ivec2(P),0).a; O=vec4(U(texelFetch(Nw,ivec2(P),0)).rgb*a,a); }', o, { T: src, Nw: t }); g.free(t); t = o }
    if (live && !s.mask) { this.comp.stand(s.l!.id, { t, x: s.x, y: s.y }); this.redraw(); return true }
    const c = g.toCanvas(t); g.free(t); if (s.mask) { const set = this.qm ? (k: C) => { this.qm = k } : (k: C) => { s.l!.mask!.c = k }; if (live) { this.held = { set, c: s.c }; set(c); this.redraw(); return true } set(c) } else { s.l!.c = c } this.comp.settle(); return true
  }

  // ---- geometry ----
  /** Move a layer and everything in it through a map of the plane. */
  mapLayer(l: Layer, m: Map2, nearest = false, withMask = true) {
    const a = m.a, move = a && Math.abs(a[0] - 1) < 1e-9 && Math.abs(a[3] - 1) < 1e-9 && Math.abs(a[1]) < 1e-9 && Math.abs(a[2]) < 1e-9, warp = (c: C, x: number, y: number) => { const w = c.width, h = c.height, q = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].flatMap(([X, Y]) => m.f(X, Y)), r = warpQuad(this.gl, this.gl.up(c), q, { x: -this.doc.w * 1.5, y: -this.doc.h * 1.5, w: this.doc.w * 4, h: this.doc.h * 4 }, nearest), o = this.gl.toCanvas(r.t); this.gl.free(r.t); return { c: o, x: r.x, y: r.y } }
    if (l.mask && withMask && l.mask.linked) { if (move) { l.mask.x += Math.round(a![4]); l.mask.y += Math.round(a![5]) } else { const r = warp(l.mask.c, l.mask.x, l.mask.y); l.mask = { ...l.mask, ...r } } }
    if (l.children) { l.children.forEach(k => this.mapLayer(k, m, nearest)); return } if (l.kind === 'adjust' || l.kind === 'fill') return
    if (l.kind === 'text' && l.text) { if (a) { const t = l.text, [x, y] = m.f(t.x, t.y), q = t.m, k: TextInfo = { ...t, x, y, m: [a[0] * q[0] + a[2] * q[1], a[1] * q[0] + a[3] * q[1], a[0] * q[2] + a[2] * q[3], a[1] * q[2] + a[3] * q[3]] }; l.text = k; if (move) { l.x += Math.round(a[4]); l.y += Math.round(a[5]); if (Math.abs(a[4] % 1) + Math.abs(a[5] % 1) > .01) this.fresh(l) } else this.fresh(l); return } this.raster(l) }
    if (l.kind === 'shape' && l.shape) { l.shape = { ...l.shape, paths: mapPath(l.shape.paths, m.f), sw: a && !move ? l.shape.sw * Math.sqrt(Math.abs(a[0] * a[3] - a[1] * a[2])) : l.shape.sw }; this.fresh(l); return }
    if (l.kind === 'smart' && l.smart) { const q = l.smart.quad; l.smart = { ...l.smart, quad: [0, 2, 4, 6].flatMap(i => m.f(q[i], q[i + 1])) }; if (move && !l.smart.filters.length && Math.abs(a![4] % 1) + Math.abs(a![5] % 1) < .01) { l.x += Math.round(a![4]); l.y += Math.round(a![5]) } else this.fresh(l); return }
    if (!l.c) return; if (move) { l.x += Math.round(a![4]); l.y += Math.round(a![5]); return } const b = inked(l.c); if (!b) return; if (b.w * b.h < l.c.width * l.c.height * .8) { const p = { x: Math.max(0, b.x - 1), y: Math.max(0, b.y - 1) }, c = mk(Math.min(b.w + 2, l.c.width - p.x), Math.min(b.h + 2, l.c.height - p.y)); cx(c).drawImage(l.c, -p.x, -p.y); l.c = c; l.x += p.x; l.y += p.y } Object.assign(l, warp(l.c, l.x, l.y))
  }
  /** Give the whole picture a new shape or size. */
  mapDoc(m: Map2, w: number, h: number, nearest = false) {
    const all = (ls: Layer[]) => ls.forEach(l => { const k = l.mask?.linked; if (l.mask) l.mask.linked = true; if (l.kind !== 'adjust' || l.mask) this.mapLayer(l, m, nearest); if (l.mask) l.mask.linked = k! }), d = this.doc, sel = d.sel; if (sel) { const l = { ...blankLayer('pixel', ''), c: sel }; this.mapLayer(l, m); const c = mk(w, h); if (l.c) cx(c).drawImage(l.c, l.x, l.y); d.sel = inked(c) ? c : null }
    const pin = <T extends P2>(q: T) => { const [x, y] = m.f(q.x, q.y); return { ...q, x, y } }; all(d.layers); d.work = mapPath(d.work, m.f); d.paths = d.paths.map(p => ({ ...p, paths: mapPath(p.paths, m.f) })); d.samplers = d.samplers.map(pin); d.notes = d.notes.map(pin); d.counts = d.counts.map(pin); if (m.a && !m.a[1] && !m.a[2]) { d.guides.v = d.guides.v.map(x => m.f(x, 0)[0]); d.guides.h = d.guides.h.map(y => m.f(0, y)[1]) } d.slices = d.slices.map(s => { const [x, y] = m.f(s.x, s.y), [X, Y] = m.f(s.x + s.w, s.y + s.h); return { ...s, x: Math.min(x, X), y: Math.min(y, Y), w: Math.abs(X - x), h: Math.abs(Y - y) } }); d.saved = d.saved.map(s => { const l = { ...blankLayer('pixel', ''), c: s.c }; this.mapLayer(l, m); const c = mk(w, h); if (l.c) cx(c).drawImage(l.c, l.x, l.y); return { ...s, c } })
    d.w = w; d.h = h; each(d.layers, l => { if (l.kind === 'fill') this.fresh(l) }); this.comp.heat(null); this.gl.drain()
  }
  /** Put a document-sized picture onto the current layer, inside the selection. */
  stamp(art: C, o: { op?: number; mode?: string; erase?: boolean } = {}, name = 'Fill', box?: Rect | null): boolean {
    const s = this.surface(); if (!s) return false; this.clipSel(art); const b = box ? inter(box, this.full) : inked(art); if (!b || !b.w || !b.h) { toast('There is nothing to change here.'); return false } let erase = o.erase
    if (s.mask) { const g = cx(art), d = g.getImageData(b.x, b.y, b.w, b.h), u = d.data, k = erase ? parseInt(this.gray(this.bg).slice(1, 3), 16) : -1; for (let i = 0; i < u.length; i += 4) u[i] = u[i + 1] = u[i + 2] = k >= 0 ? k : u[i] * .3 + u[i + 1] * .59 + u[i + 2] * .11; g.putImageData(d, b.x, b.y); erase = false }
    const r = { x: b.x - s.x, y: b.y - s.y, w: b.w, h: b.h }, g = cx(s.c); this.keep(s.c, r); g.save(); g.globalAlpha = o.op ?? 1; g.globalCompositeOperation = (erase ? 'destination-out' : s.l?.lockAlpha && !s.mask ? 'source-atop' : o.mode ?? 'source-over') as any; g.drawImage(art, -s.x, -s.y); g.restore(); touch(s.c, r); this.commit(name); return true
  }
  gray(h = this.fg) { const [r, g, b] = hex2(h), v = r * .3 + g * .59 + b * .11; return rgb2(v, v, v) }
}
