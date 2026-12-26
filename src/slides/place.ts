import { type Deck, type El, type Slide } from './model'
import { sites } from './geom'
import { measure } from './text'
import { textBox, textCtx } from './View'
/** Positions on the slide: groups inside groups, turning, snapping, lining up and connecting. */
export type Pt = { x: number; y: number }
export type Box = { x: number; y: number; w: number; h: number }
export const find = (l: El[], id: string, up: El[] = []): { e: El; up: El[] } | null => { for (const e of l) { if (e.id === id) return { e, up }; if (e.kids) { const r = find(e.kids, id, [...up, e]); if (r) return r } } return null }
export const edit = (l: El[], ids: Set<string> | string[], f: (e: El) => El | null): El[] => { const S = ids instanceof Set ? ids : new Set(ids); let same = true; const o: El[] = []; for (const e of l) { let n: El | null = e; if (S.has(e.id)) n = f(e); else if (e.kids) { const k = edit(e.kids, S, f); if (k !== e.kids) n = k.length ? refit({ ...e, kids: k }) : null } if (n !== e) same = false; if (n) o.push(n) } return same ? l : o }
const local = (e: El) => { const m = new DOMMatrix().translateSelf(e.x + e.w / 2, e.y + e.h / 2); if (e.rot) m.rotateSelf(e.rot); if (e.fh || e.fv) m.scaleSelf(e.fh ? -1 : 1, e.fv ? -1 : 1); return m.translateSelf(-e.w / 2, -e.h / 2) }
/** From inside a stack of groups to the slide. */
export const world = (up: El[]) => up.reduce((m, g) => m.multiply(local(g)), new DOMMatrix())
export const full = (e: El, up: El[] = []) => world(up).multiply(local({ ...e, fh: undefined, fv: undefined }))
export const at = (m: DOMMatrix, x: number, y: number): Pt => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f })
export const corners = (e: El, up: El[] = []): Pt[] => { const m = full(e, up); return [at(m, 0, 0), at(m, e.w, 0), at(m, e.w, e.h), at(m, 0, e.h)] }
export const boxOf = (ps: Pt[]): Box => { const x = Math.min(...ps.map(p => p.x)), y = Math.min(...ps.map(p => p.y)); return { x, y, w: Math.max(...ps.map(p => p.x)) - x, h: Math.max(...ps.map(p => p.y)) - y } }
export const bounds = (l: El[], up: El[] = []): Box => boxOf(l.flatMap(e => corners(e, up)))
/** After something in a group moved, the group's frame fits its content again without anything jumping. */
export function refit(g: El): El { if (!g.kids?.length) return g; const b = bounds(g.kids); if (Math.abs(b.x) < .01 && Math.abs(b.y) < .01 && Math.abs(b.w - g.w) < .01 && Math.abs(b.h - g.h) < .01) return g; const m = local(g), c = at(m, b.x + b.w / 2, b.y + b.h / 2); return { ...g, x: c.x - b.w / 2, y: c.y - b.h / 2, w: b.w, h: b.h, kids: g.kids.map(k => ({ ...k, x: k.x - b.x, y: k.y - b.y })) } }
/** Put an element from inside groups onto the slide at the same place. */
export const lift = (e: El, up: El[]): El => { let r = e; for (let i = up.length - 1; i >= 0; i--) { const g = up[i], c = at(local(g), r.x + r.w / 2, r.y + r.h / 2), flip = !!g.fh !== !!g.fv; r = { ...r, x: c.x - r.w / 2, y: c.y - r.h / 2, rot: norm((g.rot ?? 0) + (flip ? -(r.rot ?? 0) : r.rot ?? 0)) || undefined, fh: !!r.fh !== !!g.fh || undefined, fv: !!r.fv !== !!g.fv || undefined } } return r }
export const norm = (a: number) => ((a % 360) + 360) % 360

// ---- snapping ----
export type Guide = { v?: number; h?: number; a: number; b: number }
export function snapper(d: Deck, others: El[], z: number) {
  const X: [number, number, number][] = [[0, 0, d.h], [d.w / 2, 0, d.h], [d.w, 0, d.h]], Y: [number, number, number][] = [[0, 0, d.w], [d.h / 2, 0, d.w], [d.h, 0, d.w]]; for (const e of others) { const b = bounds([e]); for (const q of [b.x, b.x + b.w / 2, b.x + b.w]) X.push([q, b.y, b.y + b.h]); for (const q of [b.y, b.y + b.h / 2, b.y + b.h]) Y.push([q, b.x, b.x + b.w]) }
  const R = 6 / z, near = (L: typeof X, at: number[]) => { let best = R, d0 = 0, hit: [number, number, number] | null = null; for (const q of L) for (const a of at) { const k = Math.abs(q[0] - a); if (k < best) { best = k; d0 = q[0] - a; hit = q } } return { d: d0, hit } }
  const boxes = others.map(e => bounds([e]))
  return { move(b: Box): { dx: number; dy: number; g: Guide[] } { const x = near(X, [b.x, b.x + b.w / 2, b.x + b.w]), y = near(Y, [b.y, b.y + b.h / 2, b.y + b.h]), g: Guide[] = []; if (!x.hit) { const row = boxes.filter(o => o.y < b.y + b.h && o.y + o.h > b.y), l = row.filter(o => o.x + o.w <= b.x + R).sort((p, q) => q.x + q.w - p.x - p.w)[0], r = row.filter(o => o.x >= b.x + b.w - R).sort((p, q) => p.x - q.x)[0]; if (l && r) { const t = (l.x + l.w + r.x) / 2 - b.w / 2; if (Math.abs(t - b.x) < R) { x.d = t - b.x; const my = b.y + b.h / 2; g.push({ h: my, a: l.x + l.w, b: t }, { h: my, a: t + b.w, b: r.x }) } } } if (!y.hit) { const col = boxes.filter(o => o.x < b.x + b.w && o.x + o.w > b.x), t0 = col.filter(o => o.y + o.h <= b.y + R).sort((p, q) => q.y + q.h - p.y - p.h)[0], u = col.filter(o => o.y >= b.y + b.h - R).sort((p, q) => p.y - q.y)[0]; if (t0 && u) { const t = (t0.y + t0.h + u.y) / 2 - b.h / 2; if (Math.abs(t - b.y) < R) { y.d = t - b.y; const mx = b.x + b.w / 2; g.push({ v: mx, a: t0.y + t0.h, b: t }, { v: mx, a: t + b.h, b: u.y }) } } } if (x.hit) g.push({ v: x.hit[0], a: Math.min(x.hit[1], b.y + y.d), b: Math.max(x.hit[2], b.y + y.d + b.h) }); if (y.hit) g.push({ h: y.hit[0], a: Math.min(y.hit[1], b.x + x.d), b: Math.max(y.hit[2], b.x + x.d + b.w) }); return { dx: x.d, dy: y.d, g } },
    pt(p: Pt, sx = true, sy = true): { p: Pt; g: Guide[] } { const x = sx ? near(X, [p.x]) : { d: 0, hit: null }, y = sy ? near(Y, [p.y]) : { d: 0, hit: null }, q = { x: p.x + x.d, y: p.y + y.d }, g: Guide[] = []; if (x.hit) g.push({ v: x.hit[0], a: Math.min(x.hit[1], q.y), b: Math.max(x.hit[2], q.y) }); if (y.hit) g.push({ h: y.hit[0], a: Math.min(y.hit[1], q.x), b: Math.max(y.hit[2], q.x) }); return { p: q, g } } } }

// ---- lines and connectors ----
export const ends = (e: El): [Pt, Pt] => { const m = local(e); return [at(m, 0, 0), at(m, e.w, e.h)] }
export const siteAt = (l: El[], c: [string, number]): (Pt & { a: number }) | null => { const f = find(l, c[0]); if (!f) return null; const s = sites(f.e.prst, f.e.w, f.e.h, f.e.av)[c[1]]; if (!s) return null; const m = world(f.up).multiply(local(f.e)), p = at(m, s.x, s.y), r = s.a * Math.PI / 180, q = at(m, s.x + Math.cos(r), s.y + Math.sin(r)); return { ...p, a: norm(Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI) } }
export function route(e: El, P: Pt, Q: Pt, pa?: number, qa?: number): El {
  const dx = Q.x - P.x, dy = Q.y - P.y, cx = (P.x + Q.x) / 2, cy = (P.y + Q.y) / 2, k = /^(bent|curved)Connector/.exec(e.prst ?? '')?.[1], own = { own: e.ph ? true : e.own }; if (!k) return { ...e, ...own, rot: undefined, x: Math.min(P.x, Q.x), y: Math.min(P.y, Q.y), w: Math.abs(dx), h: Math.abs(dy), fh: dx < 0 || undefined, fv: dy < 0 || undefined }
  const V = (a?: number) => a === undefined ? undefined : Math.abs(Math.sin(a * Math.PI / 180)) > .7, v1 = V(pa) ?? V(qa) ?? Math.abs(dy) > Math.abs(dx) * 1.0001, v2 = V(qa) ?? v1, prst = `${k}Connector${v1 === v2 ? 3 : 2}`, av = prst === e.prst ? e.av : undefined
  return v1 ? { ...e, ...own, prst, av, rot: 90, w: Math.abs(dy), h: Math.abs(dx), x: cx - Math.abs(dy) / 2, y: cy - Math.abs(dx) / 2, fh: dy < 0 || undefined, fv: dx > 0 || undefined } : { ...e, ...own, prst, av, rot: undefined, w: Math.abs(dx), h: Math.abs(dy), x: Math.min(P.x, Q.x), y: Math.min(P.y, Q.y), fh: dx < 0 || undefined, fv: dy < 0 || undefined } }
/** Connectors stay attached when what they join moves. */
export const follow = (l: El[], moved?: Set<string>): El[] => { let ch = false; const o = l.map(e => { if (e.kind !== 'line' || !e.ca && !e.cb) return e; const hit = (c?: [string, number]) => c && (!moved || moved.has(c[0]) || find(l, c[0])?.up.some(g => moved.has(g.id))); if (!hit(e.ca) && !hit(e.cb)) return e; const [p, q] = ends(e), a = e.ca ? siteAt(l, e.ca) : null, b = e.cb ? siteAt(l, e.cb) : null, n = route({ ...e, ca: a ? e.ca : undefined, cb: b ? e.cb : undefined }, a ?? p, b ?? q, a?.a, b?.a); if (Math.abs(n.x - e.x) + Math.abs(n.y - e.y) + Math.abs(n.w - e.w) + Math.abs(n.h - e.h) < .01 && !!n.fh === !!e.fh && !!n.fv === !!e.fv && n.prst === e.prst && !!a === !!e.ca && !!b === !!e.cb) return e; ch = true; return n }); return ch ? o : l }

// ---- text that sets the size, or the other way round ----
const STEPS: [number, number][] = [[1, 0], [.925, .1], [.85, .2], [.775, .2], [.7, .2], [.625, .2], [.55, .2], [.475, .2], [.4, .2], [.325, .2], [.25, .2]]
export function autofit(d: Deck, s: Pick<Slide, 'layout'>, e: El): El {
  if (!e.body || e.kind !== 'shape') return e; const { css, b } = textBox(d, s, e), ins = b.ins ?? [9.6, 4.8, 9.6, 4.8], W = +css.width! - ins[0] - ins[2], H = +css.height! - ins[1] - ins[3]; if (b.vert && b.vert !== 'horz') return e
  if (b.fit === 'grow') { const x = textCtx(d, s, e), m = measure(b, x, b.nowrap ? null : W), h = Math.max(m.h, 8) + ins[1] + ins[3] + (e.h - +css.height!), w = b.nowrap ? Math.max(m.w, 6) + ins[0] + ins[2] + 1 + (e.w - +css.width!) : e.w; if (Math.abs(h - e.h) < .6 && Math.abs(w - e.w) < .6) return e; const al = b.paras[0]?.al, dx = b.nowrap ? al === 'ctr' ? (e.w - w) / 2 : al === 'r' ? e.w - w : 0 : 0, dy = e.rot ? 0 : b.anchor === 'ctr' ? (e.h - h) / 2 : b.anchor === 'b' ? e.h - h : 0; if (e.rot) { const c0 = at(full(e), 0, 0), n = { ...e, w, h }, c1 = at(full(n), 0, 0); return { ...n, x: n.x + c0.x - c1.x, y: n.y + c0.y - c1.y, own: true } } return { ...e, x: e.x + dx, y: e.y + dy, w, h, own: true } }
  if (b.fit === 'shrink') { for (const [k, ls] of STEPS) { const x = { ...textCtx(d, s, e), k, ls }; if (measure(b, x, W).h <= H + 1 || k === .25) { if ((e.body.scale ?? 1) === k && (e.body.lsRed ?? 0) === ls) return e; const { scale: _a, lsRed: _b, ...r } = e.body; return { ...e, body: { ...r, fit: 'shrink', ...(k < 1 ? { scale: k, lsRed: ls } : {}) } } } } }
  return e }

