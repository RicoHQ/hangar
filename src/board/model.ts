// Whiteboard data and geometry. Everything on a board is a shape that lives on a layer.
export type Cut = { pts: number[][]; size: number; soft?: boolean; op?: number; hard?: number }
export type Adjust = { b?: number; c?: number; s?: number; h?: number; blur?: number; sepia?: boolean; invert?: boolean }
export type Shape = {
  id: string; z: number; type: string; layer?: string; group?: string; locked?: boolean
  x: number; y: number; w: number; h: number; rot?: number
  color: string; size: number; opacity?: number; style?: 'dash' | 'dot'; noStroke?: boolean; r?: number
  fill?: string; fillA?: number; fill2?: string; grad?: 'linear' | 'radial'
  brush?: string; hard?: number; sim?: boolean; pts?: number[][]; closed?: boolean; smooth?: boolean; loops?: number[][][]; cuts?: Cut[]
  text?: string; font?: string; fs?: number; bold?: boolean; italic?: boolean; under?: boolean; align?: 'left' | 'center' | 'right'
  path?: string; flipX?: boolean; flipY?: boolean; crop?: [number, number, number, number]; adj?: Adjust
}
export type Layer = { id: string; name: string; z: number; hidden?: boolean; locked?: boolean; opacity: number; blend: string; clip?: boolean }
export type Box = { x: number; y: number; w: number; h: number }
export const BLENDS: [string, string][] = [['source-over', 'Normal'], ['multiply', 'Multiply'], ['darken', 'Darken'], ['color-burn', 'Color burn'], ['screen', 'Screen'], ['lighten', 'Lighten'], ['color-dodge', 'Color dodge'], ['lighter', 'Add'], ['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['hard-light', 'Hard light'], ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Color'], ['luminosity', 'Luminosity']]
export const BASE: Layer = { id: 'base', name: 'Layer 1', z: 0, opacity: 1, blend: 'source-over' }

export const isLine = (s: Shape) => s.type === 'line' || s.type === 'arrow' || s.type === 'arrow2'
export const isStroke = (s: Shape) => s.type === 'pen' || s.type === 'marker'
export const isText = (s: Shape) => s.type === 'text' || s.type === 'note'
export const isSolid = (s: Shape) => !isLine(s) && !isStroke(s) && !isText(s) && s.type !== 'image'
export const box = (s: Shape): Box => ({ x: Math.min(s.x, s.x + s.w), y: Math.min(s.y, s.y + s.h), w: Math.abs(s.w), h: Math.abs(s.h) })
export const mid = (s: Shape | Box) => [s.x + s.w / 2, s.y + s.h / 2]
export const turn = (x: number, y: number, cx: number, cy: number, a: number) => { const c = Math.cos(a), s = Math.sin(a); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c] }
/** World point to the shape's own unrotated space. */
export const toLocal = (s: Shape, x: number, y: number) => { if (!s.rot) return [x, y]; const [cx, cy] = mid(s); return turn(x, y, cx, cy, -s.rot) }

/** How far ink spreads beyond the box. */
export const spread = (s: Shape) => isStroke(s) ? s.size * (s.brush === 'neon' ? 2.6 + Math.max(0, .5 - (s.hard ?? .5)) * 3 : s.brush === 'spray' || s.brush === 'pencil' ? 1.6 : s.brush === 'pixel' ? 1.1 : .85) + 1 : isLine(s) ? s.size * 2 + 8 : s.type === 'image' || isText(s) || s.noStroke ? 1 : s.size / 2 + 1
export function bounds(l: Shape[], ink = false): Box {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity
  for (const s of l) {
    const b = box(s), m = ink ? spread(s) : isStroke(s) ? s.size / 2 : 0, [cx, cy] = mid(s)
    for (const [px, py] of [[b.x - m, b.y - m], [b.x + b.w + m, b.y - m], [b.x + b.w + m, b.y + b.h + m], [b.x - m, b.y + b.h + m]]) { const [x, y] = s.rot ? turn(px, py, cx, cy, s.rot) : [px, py]; x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y) }
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}
export const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export const segDist = (x: number, y: number, a: number[], b: number[]) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) }
export const pathDist = (x: number, y: number, p: number[][]) => { if (p.length === 1) return Math.hypot(x - p[0][0], y - p[0][1]); let d = Infinity; for (let i = 1; i < p.length; i++) d = Math.min(d, segDist(x, y, p[i - 1], p[i])); return d }
export function inside(x: number, y: number, poly: number[][]) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c }
export function hit(s: Shape, wx: number, wy: number, tol: number): boolean {
  const [x, y] = toLocal(s, wx, wy), b = box(s), m = tol + (isStroke(s) || isLine(s) ? s.size : s.size / 2)
  if (x < b.x - m || y < b.y - m || x > b.x + b.w + m || y > b.y + b.h + m) return false
  if (s.cuts?.some(c => !c.soft && (c.op ?? 1) > .9 && pathDist(x - s.x, y - s.y, c.pts) < c.size / 2 - tol * .5)) return false
  if (isStroke(s)) return pathDist(x - s.x, y - s.y, s.pts!) <= tol + s.size / 2
  if (isLine(s)) return segDist(x, y, [s.x, s.y], [s.x + s.w, s.y + s.h]) <= tol + s.size / 2
  if (s.loops) { let c = false; for (const l of s.loops) if (inside(x - s.x, y - s.y, l)) c = !c; return c }
  if (s.type === 'path') { const p = s.closed ? [...s.pts!, s.pts![0]] : s.pts!; return pathDist(x - s.x, y - s.y, p) <= tol + s.size / 2 + (s.smooth ? 6 : 0) || !!(s.closed && inside(x - s.x, y - s.y, s.pts!)) }
  return true
}
/** Points that stand for the shape when lassoing or erasing. */
export function samples(s: Shape): number[][] {
  const [cx, cy] = mid(s), b = box(s); let p: number[][]
  if (s.pts) { const n = Math.max(1, Math.floor(s.pts.length / 40)); p = s.pts.filter((_, i) => i % n === 0).map(q => [q[0] + s.x, q[1] + s.y]) }
  else if (isLine(s)) p = [0, .25, .5, .75, 1].map(t => [s.x + s.w * t, s.y + s.h * t])
  else p = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h], [cx, cy]]
  return s.rot ? p.map(q => turn(q[0], q[1], cx, cy, s.rot!)) : p
}

const scalePts = (p: number[][], sx: number, sy: number) => p.map(q => [q[0] * sx, q[1] * sy, ...q.slice(2)])
/** Stretch a shape from one box to another, taking its ink and erased parts along. */
export function fit(s: Shape, b: Box, n: Box, scaleText = false): Shape {
  const sx = b.w > .01 ? n.w / b.w : 1, sy = b.h > .01 ? n.h / b.h : 1, k = Math.sqrt(Math.abs(sx * sy))
  const o: Shape = { ...s, x: n.x + (s.x - b.x) * sx, y: n.y + (s.y - b.y) * sy, w: s.w * sx, h: s.h * sy }
  if (s.pts) o.pts = scalePts(s.pts, sx, sy)
  if (s.loops) o.loops = s.loops.map(l => scalePts(l, sx, sy))
  if (s.cuts) o.cuts = s.cuts.map(c => ({ ...c, pts: scalePts(c.pts, sx, sy), size: c.size * k }))
  if (isStroke(s)) o.size = Math.max(.3, s.size * k)
  if (scaleText && isText(s)) o.fs = Math.max(4, (s.fs ?? 24) * k)
  return o
}
/** Mirror a shape inside its own box. */
export function flip(s: Shape, horizontal: boolean): Shape {
  const m = (p: number[][]) => p.map(q => horizontal ? [s.w - q[0], ...q.slice(1)] : [q[0], s.h - q[1], ...q.slice(2)]), o: Shape = { ...s }
  if (s.rot) o.rot = -s.rot
  if (s.pts) o.pts = m(s.pts)
  if (s.loops) o.loops = s.loops.map(m)
  if (isLine(s)) { if (horizontal) { o.x = s.x + s.w; o.w = -s.w } else { o.y = s.y + s.h; o.h = -s.h }; if (s.cuts) o.cuts = s.cuts.map(c => ({ ...c, pts: c.pts.map(q => horizontal ? [-q[0], ...q.slice(1)] : [q[0], -q[1], ...q.slice(2)]) })) }
  else { if (s.cuts) o.cuts = s.cuts.map(c => ({ ...c, pts: m(c.pts) })); if (!isStroke(s) && !isText(s) && !s.pts && !s.loops) { if (horizontal) o.flipX = !s.flipX; else o.flipY = !s.flipY } }
  return o
}
const round = (n: number) => Math.round(n * 10) / 10
/** Move a stroke's origin to its top left corner. */
export function settle(s: Shape): Shape {
  if (!s.pts) return s
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity
  for (const [x, y] of s.pts) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y) }
  return { ...s, x: s.x + x1, y: s.y + y1, w: x2 - x1, h: y2 - y1, pts: s.pts.map(p => [round(p[0] - x1), round(p[1] - y1), ...p.slice(2).map(v => Math.round(v * 100) / 100)]) }
}
export type Sym = 'off' | 'v' | 'h' | 'quad' | 'r6' | 'r8'
export function mirror(s: Shape, sym: Sym, cx: number, cy: number): Shape[] {
  if (sym === 'off') return []
  const H = (q: Shape) => { const f = flip(q, true); return { ...f, x: 2 * cx - (q.x + q.w) + (isLine(q) ? q.w : 0) } }, V = (q: Shape) => { const f = flip(q, false); return { ...f, y: 2 * cy - (q.y + q.h) + (isLine(q) ? q.h : 0) } }
  if (sym === 'v') return [H(s)]
  if (sym === 'h') return [V(s)]
  if (sym === 'quad') return [H(s), V(s), H(V(s))]
  const n = sym === 'r6' ? 6 : 8, [mx, my] = mid(s)
  return Array.from({ length: n - 1 }, (_, i) => { const a = (i + 1) * Math.PI * 2 / n, [x, y] = turn(mx, my, cx, cy, a); return { ...s, x: s.x + x - mx, y: s.y + y - my, rot: (s.rot ?? 0) + a } })
}
/** Shorten a point list without changing how it looks. */
export function simplify(p: number[][], eps: number): number[][] {
  if (p.length < 3) return p
  const keep = new Uint8Array(p.length), st: [number, number][] = [[0, p.length - 1]]; keep[0] = keep[p.length - 1] = 1
  while (st.length) { const [a, b] = st.pop()!; let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const d = segDist(p[i][0], p[i][1], p[a], p[b]); if (d > m) { m = d; k = i } } if (m > eps) { keep[k] = 1; st.push([a, k], [k, b]) } }
  return p.filter((_, i) => keep[i])
}
/** Turn a rough drawing into a clean line, circle, box or triangle. */
export function recognise(s: Shape): Shape | null {
  const t = settle(s), p = t.pts!; if (p.length < 6) return null
  const a = p[0], z = p.at(-1)!, diag = Math.hypot(t.w, t.h); let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])
  const chord = Math.hypot(z[0] - a[0], z[1] - a[1]), { pts, brush, sim, ...rest } = t; if (diag < 12) return null
  if (chord > len * .92) return { ...rest, type: 'line', x: t.x + a[0], y: t.y + a[1], w: z[0] - a[0], h: z[1] - a[1] }
  if (chord > diag * .28) return null
  const loop = [...p, a]; let far = 0, fd = 0; p.forEach((q, i) => { const d = Math.hypot(q[0] - a[0], q[1] - a[1]); if (d > fd) { fd = d; far = i } })
  const c = [...simplify(loop.slice(0, far + 1), diag * .07).slice(0, -1), ...simplify(loop.slice(far), diag * .07).slice(0, -1)]
  const area = Math.abs(p.reduce((n, q, i) => { const r = p[(i + 1) % p.length]; return n + q[0] * r[1] - r[0] * q[1] }, 0)) / 2 / (t.w * t.h || 1)
  if (c.length === 3 || (area < .6 && c.length < 5)) return { ...rest, type: 'path', pts: c.map(q => [q[0], q[1]]), closed: true }
  if (area > .87) return { ...rest, type: 'rect', r: 0 }
  if (area < .62 && c.length === 4) return { ...rest, type: 'diamond' }
  return { ...rest, type: 'ellipse' }
}
/** Flood fill on a picture. Returns outlines in pixels, or null when the paint would leak out of the picture. */
export function flood(img: ImageData, px: number, py: number, tol: number): number[][][] | null {
  const { width: W, height: H, data: d } = img, m = new Uint8Array(W * H), o = (py * W + px) * 4, R = d[o], G = d[o + 1], B = d[o + 2], T = 6 + tol * 2.2, ok = (i: number) => { const k = i * 4; return !m[i] && Math.abs(d[k] - R) + Math.abs(d[k + 1] - G) + Math.abs(d[k + 2] - B) <= T * 1.6 }
  const st = [py * W + px]; m[st[0]] = 1
  while (st.length) { const i = st.pop()!, x = i % W, y = (i / W) | 0; if (!x || !y || x === W - 1 || y === H - 1) return null; for (const n of [i - 1, i + 1, i - W, i + W]) if (ok(n)) { m[n] = 1; st.push(n) } }
  const g = new Uint8Array(m); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!m[i] && (m[i - 1] || m[i + 1] || m[i - W] || m[i + W])) g[i] = 1 } // cover the soft edge of the line
  const next = new Map<number, number[]>(), S = W + 1, add = (a: number, b: number) => { const l = next.get(a); l ? l.push(b) : next.set(a, [b]) }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!g[i]) continue; const a = y * S + x; if (!y || !g[i - W]) add(a, a + 1); if (x === W - 1 || !g[i + 1]) add(a + 1, a + S + 1); if (y === H - 1 || !g[i + W]) add(a + S + 1, a + S); if (!x || !g[i - 1]) add(a + S, a) }
  const loops: number[][][] = []
  while (next.size) { const start = next.keys().next().value!; let at = start; const l: number[][] = []; do { const to = next.get(at)!; const n = to.pop()!; if (!to.length) next.delete(at); l.push([at % S, (at / S) | 0]); at = n } while (at !== start && next.has(at)); if (l.length > 10) { const h = l.length >> 1; loops.push([...simplify(l.slice(0, h + 1), .8).slice(0, -1), ...simplify([...l.slice(h), l[0]], .8).slice(0, -1)]) } }
  return loops.length ? loops : null
}
