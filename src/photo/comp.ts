import { ADJ, adjBy, adjFn } from './adjust'
import { DIST, GL, rgbf, type Tex } from './gl'
import { gradEnds, gradTex, KINDS, tile, patterns } from './raster'
import { bool, col, n, sel, type Doc, type Layer, type Param, type Params } from './types'
import { MODES } from './gl'

const BM = sel('mode', 'Blend', MODES.slice(1)), md = (d: string) => ({ ...BM, def: d }), op = (d = 75) => n('op', 'Opacity', 0, 100, d, 1, '%'), an = (d = 120) => n('ang', 'Angle', -180, 180, d, 1, '°'), px = (k: string, l: string, d: number, m = 250) => n(k, l, 0, m, d, 1, ' px')
export const FX: { id: string; name: string; ps: Param[] }[] = [
  { id: 'drop', name: 'Drop shadow', ps: [md('multiply'), col('c', 'Color', '#000000'), op(60), an(), px('d', 'Distance', 8), px('s', 'Size', 14), n('ch', 'Spread', 0, 100, 0, 1, '%')] },
  { id: 'inner', name: 'Inner shadow', ps: [md('multiply'), col('c', 'Color', '#000000'), op(60), an(), px('d', 'Distance', 6), px('s', 'Size', 10)] },
  { id: 'outer', name: 'Outer glow', ps: [md('screen'), col('c', 'Color', '#ffe27a'), op(75), px('s', 'Size', 20), n('ch', 'Spread', 0, 100, 0, 1, '%')] },
  { id: 'glow', name: 'Inner glow', ps: [md('screen'), col('c', 'Color', '#ffe27a'), op(75), sel('from', 'From', [['edge', 'Edge'], ['center', 'Center']]), px('s', 'Size', 14)] },
  { id: 'bevel', name: 'Bevel and emboss', ps: [sel('st', 'Style', [['inner', 'Inner bevel'], ['outer', 'Outer bevel'], ['emboss', 'Emboss'], ['pillow', 'Pillow emboss']]), sel('te', 'Edge', [['smooth', 'Smooth'], ['hard', 'Chisel hard'], ['soft', 'Chisel soft']]), n('dep', 'Depth', 1, 1000, 100, 1, '%'), px('s', 'Size', 10), px('so', 'Soften', 0, 16), sel('dir', 'Direction', [[1, 'Up'], [-1, 'Down']]), an(), n('alt', 'Height of the light', 0, 90, 30, 1, '°'), col('hc', 'Highlight', '#ffffff'), n('ho', 'Highlight opacity', 0, 100, 75, 1, '%'), col('sc', 'Shade', '#000000'), n('sop', 'Shade opacity', 0, 100, 60, 1, '%')] },
  { id: 'satin', name: 'Satin', ps: [md('multiply'), col('c', 'Color', '#000000'), op(50), an(19), px('d', 'Distance', 11), px('s', 'Size', 14), bool('inv', 'Invert', true)] },
  { id: 'color', name: 'Color overlay', ps: [md('normal'), col('c', 'Color', '#d92d20'), op(100)] },
  { id: 'grad', name: 'Gradient overlay', ps: [md('normal'), op(100), { k: 'g', label: 'Gradient', type: 'gradient', def: [{ at: 0, color: '#12303b' }, { at: 1, color: '#ffc629' }] }, sel('kind', 'Style', KINDS.map(k => [k, k[0].toUpperCase() + k.slice(1)])), an(90), n('sc', 'Scale', 10, 200, 100, 1, '%'), bool('rev', 'Reverse')] },
  { id: 'pat', name: 'Pattern overlay', ps: [md('normal'), op(100), { k: 'p', label: 'Pattern', type: 'pattern', def: 'Dots' }, col('c', 'Pattern color', '#12303b'), n('sc', 'Scale', 10, 400, 60, 1, '%')] },
  { id: 'stroke', name: 'Stroke', ps: [px('s', 'Size', 4), sel('pos', 'Position', [['outside', 'Outside'], ['inside', 'Inside'], ['center', 'Center']]), md('normal'), op(100), col('c', 'Color', '#12303b')] }]
type Part = { t: Tex; mode: string; op: number }
export type Sub = { t: Tex; x: number; y: number; own?: boolean }

export class Comp {
  sub = new Map<string, Sub>(); hide = new Set<string>(); private fxc = new Map<string, { key: string; under: Part[]; body: Tex; over: Part[] }>(); private below: { i: number; t: Tex } | null = null; hot: string | null = null; private ids = new WeakMap<object, number>(); private n = 0
  constructor(public g: GL) {}
  private oid(o: object | undefined) { if (!o) return 0; let i = this.ids.get(o); if (!i) this.ids.set(o, i = ++this.n); return i }
  /** Keep everything under one layer ready-made while that layer is being worked on. */
  heat(id: string | null) { this.hot = id; if (this.below) { this.g.free(this.below.t); this.below = null } }
  compose(doc: Doc, only?: Layer[]): Tex {
    const g = this.g, out = g.get(doc.w, doc.h); if (only) { this.list(only, out); return out } let i = 0
    if (this.hot) { const has = (l: Layer): boolean => l.id === this.hot || !!l.children?.some(has); let k = doc.layers.findIndex(has); while (k > 0 && doc.layers[k].clip) k--; if (k > 0) { if (!this.below || this.below.i !== k) { if (this.below) g.free(this.below.t); const c = g.clip; g.clip = null; const t = g.get(doc.w, doc.h); this.list(doc.layers.slice(0, k), t); this.below = { i: k, t }; g.clip = c } g.blend(out, this.below.t, 0, 0); i = k } }
    this.list(i ? doc.layers.slice(i) : doc.layers, out); return out
  }
  list(ls: Layer[], dst: Tex) { for (let i = 0; i < ls.length;) { let j = i + 1; while (j < ls.length && ls[j].clip) j++; const base = ls[i], cl = ls.slice(i + 1, j).filter(l => l.visible && !this.hide.has(l.id)); i = j; if (base.visible && !this.hide.has(base.id)) this.one(base, cl, dst) } }
  private maskOf(l: Layer) { const q = this.sub.get('m:' + l.id); return q ?? (l.mask?.on ? { t: this.g.up(l.mask.c), x: l.mask.x, y: l.mask.y } : null) }
  private src(l: Layer): Sub | null { const s = this.sub.get(l.id); if (s) return s; return l.c ? { t: this.g.up(l.c), x: l.x, y: l.y } : null }
  adjust(l: Layer, dst: Tex) { if (!l.adj) return; const a = adjBy(l.adj.id); if (a) this.g.adjust(dst, adjFn(a, l.adj.p), a.uni!(l.adj.p, this.g), l.opacity * l.fillOp, l.blend, this.maskOf(l)) }
  private one(l: Layer, cl: Layer[], dst: Tex) {
    const g = this.g, mask = this.maskOf(l); if (l.kind === 'adjust') { this.adjust(l, dst); return }
    const fx = l.fx?.filter(f => f.on) ?? []
    if (l.kind === 'group' && l.blend === 'pass' && !cl.length && !fx.length) { if (l.opacity === 1 && !mask) return this.list(l.children!, dst); const c = g.get(dst.w, dst.h); g.blend(c, dst, 0, 0); this.list(l.children!, c); g.pass(dst, 'uniform sampler2D Nw,M; uniform vec2 mo; uniform float mk,op; void main(){ float k=op; if(mk>.5){ ivec2 q=ivec2(P-mo),z=textureSize(M,0); if(q.x>=0&&q.y>=0&&q.x<z.x&&q.y<z.y){ vec4 c=texelFetch(M,q,0); k*=c.r+1.-c.a; } } O=mix(texelFetch(T,ivec2(P),0),texelFetch(Nw,ivec2(P),0),k); }', { Nw: c, M: mask?.t, mo: [mask?.x ?? 0, mask?.y ?? 0], mk: mask ? 1 : 0, op: l.opacity }); g.free(c); return }
    if (!cl.length && !fx.length && l.kind !== 'group') { const s = this.src(l); if (s) g.blend(dst, s.t, s.x, s.y, { op: l.opacity * l.fillOp, mode: l.blend, mask }); return }
    const s = l.kind === 'group' ? null : this.src(l), key = !cl.length && s && fx.length ? [s.t.t && this.oid(s.t.t), (s.t as any).v, s.x, s.y, mask && (mask.t as any).v, mask?.x, mask?.y, l.fillOp, dst.w, dst.h, JSON.stringify(fx), l.mask?.on].join() : '', hit = key ? this.fxc.get(l.id) : null
    let under: Part[] = [], over: Part[] = [], body: Tex, keep = false
    if (hit && hit.key === key) { ({ under, over, body } = hit); keep = true }
    else {
      body = g.get(dst.w, dst.h); if (l.kind === 'group') this.list(l.children!, body); else if (s) g.blend(body, s.t, s.x, s.y); if (mask) { const b = g.get(dst.w, dst.h); g.blend(b, body, 0, 0, { mask }); g.free(body); body = b }
      for (const c of cl) { if (c.kind === 'adjust') this.adjust(c, body); else if (c.kind === 'group') { const t = g.get(dst.w, dst.h); this.list(c.children!, t); g.blend(body, t, 0, 0, { op: c.opacity, mode: c.blend, atop: true, mask: this.maskOf(c) }); g.free(t) } else { const q = this.src(c); if (q) g.blend(body, q.t, q.x, q.y, { op: c.opacity * c.fillOp, mode: c.blend, atop: true, mask: this.maskOf(c) }) } }
      if (fx.length) { const r = this.effects(body, fx.map(f => [f.id, f.p]), l.fillOp); g.free(body); ({ under, over, body } = r); if (key) { if (hit) g.free(...hit.under.map(u => u.t), ...hit.over.map(u => u.t), hit.body); this.fxc.set(l.id, { key, under, over, body }); keep = true } }
    }
    for (const u of under) g.blend(dst, u.t, 0, 0, { op: u.op * l.opacity, mode: u.mode }); g.blend(dst, body, 0, 0, { op: l.opacity * (fx.length ? 1 : l.fillOp), mode: l.blend }); for (const u of over) g.blend(dst, u.t, 0, 0, { op: u.op * l.opacity, mode: u.mode })
    if (!keep) g.free(body, ...under.map(u => u.t), ...over.map(u => u.t))
  }
  /** Layer styles. Everything is worked out from the layer's own outline. */
  effects(src: Tex, fx: [string, Params][], fillOp: number) {
    const g = this.g, W = src.w, Hh = src.h, under: Part[] = [], over: Part[] = []; let body = g.get(W, Hh, false), dist: Tex | null = null; const D = () => dist ??= g.dist(src), off = (p: Params) => [Math.cos(p.ang * Math.PI / 180) * -p.d, Math.sin(p.ang * Math.PI / 180) * p.d]
    g.run('uniform float k; void main(){ O=texelFetch(T,ivec2(P),0)*k; }', body, { T: src, k: fillOp })
    const inner = (cov: string, u: Params, mode: string, o: number) => { const BL = BLSRC; g.pass(body, `uniform sampler2D A,X,Y; uniform vec3 c; uniform float op,sz; uniform vec2 of; uniform int m; ${DIST} ${BL} vec4 cov(){ ${cov} } void main(){ float a=texelFetch(A,ivec2(P),0).a; vec4 b=texelFetch(T,ivec2(P),0); if(a<=0.){ O=b; return; } vec4 e=cov(); float f=clamp(e.a*op,0.,1.),fa=clamp(b.a/a,0.,1.); vec3 cr=U(b).rgb,r=mix(e.rgb,bl(cr,e.rgb,m),fa); float na=fa+f-fa*f; vec3 q=(cr*fa*(1.-f)+r*f)/max(na,1e-4); O=vec4(q*na*a,na*a); }`, { A: src, ...u, op: o, m: MODES.findIndex(q => q[0] === mode) }) }
    const wide = (size: number, ch: number, inv = false) => { let t = src, tmp: Tex | null = null; if (ch > 0 || inv) { tmp = g.get(W, Hh, false); if (inv) g.run('void main(){ O=vec4(1.-texelFetch(T,ivec2(P),0).a); }', tmp, { T: src }); else g.run(`uniform sampler2D X; uniform float r; ${DIST} void main(){ O=vec4(clamp(r-D(P)+.5,0.,1.)); }`, tmp, { T: src, X: D(), r: size * ch }); t = tmp } const o = g.gauss(t, size * (1 - ch) / 2); if (tmp) g.free(tmp); return o }
    const by = (id: string) => fx.filter(f => f[0] === id).map(f => f[1])
    for (const [id, cast] of [['drop', true], ['outer', false]] as [string, boolean][]) for (const p of by(id)) { const b = wide(p.s, p.ch / 100), o = g.get(W, Hh, false); g.run('uniform sampler2D A; uniform vec2 of; uniform vec3 c; void main(){ float a=S(P-of).a*(1.-texelFetch(A,ivec2(P),0).a); O=vec4(c*a,a); }', o, { T: b, A: src, of: cast ? off(p) : [0, 0], c: rgbf(p.c) }); g.free(b); under.push({ t: o, mode: p.mode, op: p.op / 100 }) }
    for (const p of by('pat')) { const t = tile(p.p, p.c, p.sc / 100 * 48 / (patterns.get(p.p)?.width ?? 48) * (patterns.get(p.p)?.width ?? 48) / 48); const q = g.up(t); inner('ivec2 z=textureSize(Y,0); vec4 s=texelFetch(Y,ivec2(mod(P,vec2(z))),0); return U(s);', { Y: q }, p.mode, p.op / 100) }
    for (const p of by('grad')) { const [a, b] = gradEnds({ x: 0, y: 0, w: W, h: Hh }, { stops: p.g, kind: p.kind, angle: p.ang, scale: p.sc }), bx = this.box(src), e = bx ? gradEnds(bx, { stops: p.g, kind: p.kind, angle: p.ang, scale: p.sc }) : [a, b], t = gradTex(g, W, Hh, e[0], e[1], { stops: p.g, kind: p.kind, reverse: p.rev }); inner('return U(texelFetch(Y,ivec2(P),0));', { Y: t }, p.mode, p.op / 100); g.free(t) }
    for (const p of by('color')) inner('return vec4(c,1.);', { c: rgbf(p.c) }, p.mode, p.op / 100)
    for (const p of by('satin')) { const b = g.gauss(src, p.s / 2), o = off(p); inner(`float v=abs(texture(Y,(P+of)/R).a-texture(Y,(P-of)/R).a); return vec4(c,${p.inv ? '1.-v' : 'v'});`, { Y: b, of: o, c: rgbf(p.c) }, p.mode, p.op / 100); g.free(b) }
    for (const p of by('glow')) { const b = wide(p.s, 0, true); inner(p.from === 'edge' ? 'return vec4(c,min(1.,texture(Y,P/R).a*1.6));' : 'return vec4(c,clamp(1.-texture(Y,P/R).a*2.,0.,1.));', { Y: b, c: rgbf(p.c) }, p.mode, p.op / 100); g.free(b) }
    for (const p of by('inner')) { const b = wide(p.s, 0, true); inner('vec2 q=P-of; float v=q.x<0.||q.y<0.||q.x>R.x||q.y>R.y?1.:texture(Y,q/R).a; return vec4(c,v);', { Y: b, of: off(p), c: rgbf(p.c) }, p.mode, p.op / 100); g.free(b) }
    for (const p of by('bevel')) {
      const t = g.get(W, Hh, false), a = p.ang * Math.PI / 180, al = p.alt * Math.PI / 180, sm = p.te === 'smooth'
      g.run(`uniform sampler2D X; uniform float sz,dep; uniform vec3 li; uniform int st; ${DIST} float h(vec2 p){ float d=D(p),x; if(st==0) x=clamp(-d/sz,0.,1.); else if(st==1) x=1.-clamp(d/sz,0.,1.); else if(st==2) x=clamp(.5-d/sz*.5,0.,1.); else x=abs(clamp(-d/sz,-1.,1.)); ${sm ? 'x=sin(x*PI*.5);' : ''} return x*sz; } void main(){ vec2 e=vec2(1,0); vec2 d=vec2(h(P+e.xy)-h(P-e.xy),h(P+e.yx)-h(P-e.yx))*.5*dep; vec3 q=normalize(vec3(-d,1.)); float v=dot(q,li)-li.z; O=vec4(max(v,0.)/max(1.-li.z,.05),max(-v,0.)/max(li.z,.05),0,1); }`, t, { T: src, X: D(), sz: Math.max(1, p.s), dep: p.dep / 100 * +p.dir, li: [Math.cos(a) * Math.cos(al), -Math.sin(a) * Math.cos(al), Math.sin(al)], st: ['inner', 'outer', 'emboss', 'pillow'].indexOf(p.st) })
      const b = g.gauss(t, (sm ? p.s * .12 : p.te === 'soft' ? .8 : 0) + p.so / 2); g.free(t)
      if (p.st !== 'outer') { inner('return vec4(c,min(1.,texelFetch(Y,ivec2(P),0).g));', { Y: b, c: rgbf(p.sc) }, 'multiply', p.sop / 100); inner('return vec4(c,min(1.,texelFetch(Y,ivec2(P),0).r));', { Y: b, c: rgbf(p.hc) }, 'screen', p.ho / 100) }
      if (p.st !== 'inner') for (const [ch, cl, o, m] of [['g', p.sc, p.sop, 'multiply'], ['r', p.hc, p.ho, 'screen']]) { const q = g.get(W, Hh, false); g.run(`uniform sampler2D A; uniform vec3 c; void main(){ float a=min(1.,texelFetch(T,ivec2(P),0).${ch})*(1.-texelFetch(A,ivec2(P),0).a); O=vec4(c*a,a); }`, q, { T: b, A: src, c: rgbf(cl) }); under.push({ t: q, mode: m, op: o / 100 }) } g.free(b)
    }
    for (const p of by('stroke')) { const X = D(); if (p.pos === 'inside') inner('float d=-D(P); return vec4(c,clamp(sz-d+.5,0.,1.));', { X, sz: p.s, c: rgbf(p.c) }, p.mode, p.op / 100); else { const o = g.get(W, Hh, false); g.run(`uniform sampler2D X; uniform vec3 c; uniform float sz; ${DIST} void main(){ float a=clamp(sz-${p.pos === 'center' ? 'abs(D(P))' : 'D(P)'}+.5,0.,1.); O=vec4(c*a,a); }`, o, { T: src, X, sz: p.pos === 'center' ? p.s / 2 : p.s, c: rgbf(p.c) });(p.pos === 'center' ? over : under).push({ t: o, mode: p.mode, op: p.op / 100 }) } }
    if (dist) g.free(dist); return { under, over, body }
  }
  /** Forget ready-made layer styles for layers that are gone. */
  sweep(ids: Set<string>) { for (const [k, e] of this.fxc) if (!ids.has(k)) { this.g.free(e.body, ...e.under.map(u => u.t), ...e.over.map(u => u.t)); this.fxc.delete(k) } }
  /** Swap in a stand-in picture for a layer while it is being changed. */
  stand(id: string, s: Sub | null) { const o = this.sub.get(id); if (o?.own) this.g.free(o.t); if (s) this.sub.set(id, { own: true, ...s }); else this.sub.delete(id) }
  settle() { for (const k of [...this.sub.keys()]) this.stand(k, null); this.hide.clear() }
  /** Can a small part be redrawn alone? Not when some style spreads beyond its layer. */
  simple(ls: Layer[]): boolean { return ls.every(l => !l.visible || (!l.fx?.some(f => f.on) && (!l.children || this.simple(l.children)))) }
  /** Rough outline of a surface, from a small copy. */
  box(t: Tex) { const g = this.g, k = Math.max(1, Math.max(t.w, t.h) / 160), w = Math.ceil(t.w / k), h = Math.ceil(t.h / k), o = g.get(w, h, false); g.run('uniform vec2 Z; void main(){ float a=0.; for(int y=0;y<4;y++) for(int x=0;x<4;x++) a=max(a,texture(T,(P-.5+(vec2(x,y)+.5)/4.)/Z).a); O=vec4(a); }', o, { T: t, Z: [w, h] }); const d = g.read(o).data; g.free(o); let a = w, b = h, c = -1, e = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 20) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); e = Math.max(e, y) } return c < 0 ? null : { x: a * k, y: b * k, w: (c - a + 1) * k, h: (e - b + 1) * k } }
  /** The look of just one layer, alone on clear ground. */
  solo(doc: Doc, l: Layer): Tex { const o = this.g.get(doc.w, doc.h); if (l.kind !== 'adjust') this.one({ ...l, visible: true, clip: false, blend: l.kind === 'group' ? 'pass' : 'normal' }, [], o); return o }
}
import { BLEND as BLSRC } from './gl'
void ADJ
