import { getStroke } from 'perfect-freehand'
import type { Cut, Shape } from './model'

export const BRUSHES: { id: string; name: string; size: number; op: number; hard?: number }[] = [
  { id: 'pen', name: 'Pen', size: 4, op: 1 }, { id: 'ink', name: 'Fountain pen', size: 8, op: 1 }, { id: 'pencil', name: 'Pencil', size: 7, op: 1 }, { id: 'brush', name: 'Paintbrush', size: 26, op: 1 },
  { id: 'calligraphy', name: 'Calligraphy', size: 16, op: 1 }, { id: 'marker', name: 'Marker', size: 16, op: .8 }, { id: 'highlighter', name: 'Highlighter', size: 24, op: .4 }, { id: 'airbrush', name: 'Airbrush', size: 50, op: .8, hard: 0 },
  { id: 'spray', name: 'Spray can', size: 50, op: 1, hard: .5 }, { id: 'watercolor', name: 'Watercolor', size: 34, op: .9 }, { id: 'chalk', name: 'Chalk', size: 16, op: 1 }, { id: 'crayon', name: 'Crayon', size: 14, op: 1 }, { id: 'neon', name: 'Neon', size: 6, op: 1, hard: .5 }, { id: 'pixel', name: 'Pixel', size: 8, op: 1 }]
/** How crisp the edge is, 0 to 1. Pixel art has no soft edge. */
export const hardOf = (b?: string) => b === 'pixel' ? null : BRUSHES.find(x => x.id === b)?.hard ?? 1
/** Brushes that soften by blurring the finished stroke, and by how much of their width. */
export const feather = (s: Shape) => s.hard !== undefined && s.hard < 1 && !['airbrush', 'spray', 'neon', 'pixel'].includes(s.brush ?? '') ? (1 - s.hard) * s.size / 2 : 0
const FAR = 16000
/** Draw with a soft edge. Shadows are used because Safari has no blur filter. blur is in pixels. */
export function softly(g: CanvasRenderingContext2D, blur: number, f: () => void, col = '#000') { const t = g.getTransform(); g.save(); g.shadowColor = col; g.shadowBlur = blur; g.shadowOffsetX = FAR; g.setTransform(t.a, t.b, t.c, t.d, t.e - FAR, t.f); f(); g.restore() }
export const GRAIN: Record<string, 'fine' | 'rough' | 'wax'> = { pencil: 'fine', chalk: 'rough', crayon: 'wax' }
/** These paint over themselves, so transparency has to be applied to the finished stroke. */
export const MULTI = new Set(['brush', 'airbrush', 'watercolor', 'neon', 'pencil', 'chalk', 'crayon'])

const rng = (seed: string) => { let h = 1779033703; for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353) | 0; return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296 } }
const memo = new WeakMap<object, any>(), once = <T,>(k: object, f: () => T): T => { let v = memo.get(k); if (v === undefined) memo.set(k, v = f()); return v }
export const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }

type Opt = { size: number; thin: number; sim?: boolean; taper?: number; flat?: boolean }
export function outline(pts: number[][], o: Opt): Path2D {
  const p = getStroke(pts.map(q => [q[0], q[1], q[2] ?? .5]), { size: o.size, thinning: o.thin, smoothing: .55, streamline: .25, simulatePressure: !!o.sim, last: true, start: { taper: o.taper ?? 0, cap: !o.flat }, end: { taper: o.taper ?? 0, cap: !o.flat } }), d = new Path2D()
  if (p.length < 3) { d.arc(pts[0][0], pts[0][1], o.size / 2, 0, 7); return d }
  d.moveTo((p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2); for (let i = 1; i <= p.length; i++) { const a = p[i % p.length], b = p[(i + 1) % p.length]; d.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) } d.closePath(); return d
}
export function curve(p: number[][], closed = false): Path2D {
  const d = new Path2D(), n = p.length; if (n < 3) { d.moveTo(p[0][0], p[0][1]); d.lineTo(p[n - 1][0] + (n === 1 ? .01 : 0), p[n - 1][1]); return d }
  if (closed) { d.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); for (let i = 0; i < n; i++) { const b = p[(i + 1) % n]; d.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + b[0]) / 2, (p[i][1] + b[1]) / 2) } d.closePath(); return d }
  d.moveTo(p[0][0], p[0][1]); for (let i = 1; i < n - 1; i++) d.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); d.lineTo(p[n - 1][0], p[n - 1][1]); return d
}
function walk(p: number[][], step: number, f: (x: number, y: number, pr: number, i: number) => void) {
  let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); step = Math.max(step, len / 5000, .2)
  let k = 0, left = 0; f(p[0][0], p[0][1], p[0][2] ?? .5, k++)
  for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = step - left; for (; t <= l; t += step) { const u = t / l; f(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (a[2] ?? .5) + ((b[2] ?? .5) - (a[2] ?? .5)) * u, k++) } left = l - (t - step) }
}
const dots = new Map<string, HTMLCanvasElement>()
function softDot(col: string, hard = 0) { const key = col + '|' + Math.round(hard * 50); let c = dots.get(key); if (!c) { if (dots.size > 60) dots.clear(); c = canvas(64, 64); const g = c.getContext('2d')!; g.fillStyle = col; g.fillRect(0, 0, 64, 64); g.globalCompositeOperation = 'destination-in'; const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (let i = 0; i <= 8; i++) { const t = i / 8; r.addColorStop(Math.min(1, hard * .97 + t * (1 - hard * .97)), `rgba(0,0,0,${(1 - t * t) ** 2})`) } g.fillStyle = r; g.fillRect(0, 0, 64, 64); dots.set(key, c) } return c }
const grains: Record<string, HTMLCanvasElement> = {}
export function grain(kind: string) {
  return grains[kind] ??= (() => { const n = 256, c = canvas(n, n), g = c.getContext('2d')!, im = g.createImageData(n, n), r = rng(kind), base = Float32Array.from({ length: n * n }, r), k = kind === 'fine' ? 1 : 2
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, w = 0; for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const q = 1 / (1 + i * i + j * j); v += q * base[((y + j + n) % n) * n + (x + i + n) % n]; w += q } v = (v / w - .5) * (kind === 'fine' ? 2.6 : 4.2) + .5; const a = kind === 'fine' ? .52 + v * .5 : kind === 'wax' ? .3 + (v - .1) * 1.5 : .12 + (v - .12) * 1.7; im.data[(y * n + x) * 4 + 3] = Math.max(0, Math.min(1, a)) * 255 } g.putImageData(im, 0, 0); return c })()
}
export function drawStroke(g: CanvasRenderingContext2D, s: Shape, col: string, scale: number) {
  const p = s.pts!, z = s.size; g.fillStyle = g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'
  switch (s.brush) {
    case undefined: g.lineWidth = z; if (s.type === 'marker') g.globalAlpha *= .35; g.stroke(once(s, () => curve(p))); return
    case 'pen': g.fill(once(s, () => outline(p, { size: z, thin: s.sim ? 0 : .55 }))); return
    case 'ink': g.fill(once(s, () => outline(p, { size: z, thin: .72, sim: s.sim, taper: z * 1.5 }))); return
    case 'marker': g.fill(once(s, () => outline(p, { size: z, thin: s.sim ? 0 : .15 }))); return
    case 'highlighter': g.lineCap = 'butt'; g.lineWidth = z; g.stroke(once(s, () => curve(p.length > 1 ? p : [p[0], [p[0][0] + z * .4, p[0][1]]]))); return
    case 'pencil': g.fill(once(s, () => outline(p.map(q => [q[0], q[1], Math.min(1, (q[2] ?? .5) * (1 + (q[3] ?? 0) * 2.2))]), { size: z * (p.some(q => (q[3] ?? 0) > .45) ? 2.2 : 1), thin: .6, sim: s.sim }))); return
    case 'chalk': case 'crayon': g.fill(once(s, () => outline(p, { size: z, thin: s.sim ? .1 : .4 }))); return
    case 'airbrush': { const d = softDot(col, s.hard); const a = g.globalAlpha, st = .12 - .085 * (s.hard ?? 0); walk(p, z * st, (x, y, pr) => { g.globalAlpha = a * .16 * st / .12 * (s.sim ? 1 : pr * 1.7); g.drawImage(d, x - z / 2, y - z / 2, z, z) }); g.globalAlpha = a; return }
    case 'spray': g.fill(once(s, () => { const r = rng(s.id), d = new Path2D(), n = Math.min(26, 4 + z * .22), e = (1 - (s.hard ?? .5)) * .6; walk(p, z * .18, (x, y, pr) => { for (let i = 0; i < n * (s.sim ? 1 : pr * 1.8); i++) { const a = r() * 6.283, q = Math.sqrt(r()) * r() ** e * z / 2 * 1.15, w = .6 + r() * z * .022; d.rect(x + Math.cos(a) * q - w / 2, y + Math.sin(a) * q - w / 2, w, w) } }); return d })); return
    case 'brush': { const b = once(s, () => { const r = rng(s.id), n = Math.round(Math.max(7, Math.min(26, z * .7))), nm = p.map((q, i) => { const a = p[Math.max(0, i - 2)], c = p[Math.min(p.length - 1, i + 2)], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l] })
      return Array.from({ length: n }, (_, k) => { const o = (k / (n - 1) - .5) * .92, skip = r() * 4, end = r() * 5; const q = p.map((v, i) => [v, i] as const).filter(([, i]) => p.length < 12 || (i >= skip && i < p.length - end)).map(([v, i]) => { const w = s.sim ? Math.min(1, .45 + Math.min(i, p.length - 1 - i) * .08) : .25 + (v[2] ?? .5) * 1.1; return [v[0] + nm[i][0] * o * z * w, v[1] + nm[i][1] * o * z * w] }); return { d: curve(q.length ? q : [p[0]]), a: .4 + r() * .6, w: z / n * (1.2 + r() * .9) } }) })
      const a = g.globalAlpha; for (const h of b) { g.globalAlpha = a * h.a; g.lineWidth = h.w; g.stroke(h.d) } g.globalAlpha = a; return }
    case 'calligraphy': g.lineWidth = Math.max(.6, z * .1); { const d = once(s, () => { const f = new Path2D(), nib = (q: number[]) => { const a = q[3] ?? -.7, h = z / 2 * (s.sim ? 1 : .35 + (q[2] ?? .5) * 1.1); return [Math.cos(a) * h, Math.sin(a) * h] }, l = p.length > 1 ? p : [p[0], [p[0][0] + .5, p[0][1], ...p[0].slice(2)]]
      for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], u = nib(a), v = nib(b); let q = [[a[0] - u[0], a[1] - u[1]], [a[0] + u[0], a[1] + u[1]], [b[0] + v[0], b[1] + v[1]], [b[0] - v[0], b[1] - v[1]]]; let ar = 0; q.forEach((e, k) => { const n = q[(k + 1) % 4]; ar += e[0] * n[1] - n[0] * e[1] }); if (ar < 0) q = q.reverse(); q.forEach((e, k) => k ? f.lineTo(e[0], e[1]) : f.moveTo(e[0], e[1])); f.closePath() } return f }); g.fill(d); g.stroke(d) } return
    case 'watercolor': { const d = once(s, () => [1.12, 1, .84].map((k, i) => outline(p.map((q, j) => [q[0] + Math.sin(j * .9 + i * 2) * z * .03, q[1] + Math.cos(j * .7 + i) * z * .03, q[2] ?? .5]), { size: z * k, thin: s.sim ? .15 : .5 }))), a = g.globalAlpha; for (const q of d) { g.globalAlpha = a * .24; g.fill(q) } g.globalAlpha = a * .15; g.lineWidth = Math.max(.8, z * .045); g.stroke(d[1]); g.globalAlpha = a; return }
    case 'neon': { const d = once(s, () => curve(p)), a = g.globalAlpha, k = 2 - 2 * (s.hard ?? .5); g.shadowColor = col; g.lineWidth = z; g.shadowBlur = z * 2.4 * scale * k; g.stroke(d); g.shadowBlur = z * scale * k; g.stroke(d); g.shadowBlur = 0; g.shadowColor = 'transparent'; g.globalAlpha = a * .85; g.strokeStyle = '#fff'; g.lineWidth = z * .42; g.stroke(d); g.globalAlpha = a; return }
    case 'pixel': g.fill(once(s, () => { const d = new Path2D(), u = Math.max(1, Math.round(z)), seen = new Set<string>(); walk(p, u / 3, (x, y) => { const i = Math.round(x / u), j = Math.round(y / u), k = i + ',' + j; if (!seen.has(k)) { seen.add(k); d.rect(i * u, j * u, u, u) } }); return d }))
  }
}
/** Rub out along a path. The context must already be in the shape's own space. */
export function drawCut(g: CanvasRenderingContext2D, c: Cut) {
  g.globalCompositeOperation = 'destination-out'; const a = g.globalAlpha
  if (c.soft) { const d = softDot('#000000', c.hard); walk(c.pts, c.size * .1, (x, y, pr) => { g.globalAlpha = a * .3 * (c.op ?? 1) * (c.pts[0].length > 2 ? pr * 1.7 : 1); g.drawImage(d, x - c.size / 2, y - c.size / 2, c.size, c.size) }) }
  else { g.globalAlpha = a * (c.op ?? 1); g.fillStyle = '#000'; const f = (1 - (c.hard ?? 1)) * c.size / 2, d = once(c, () => outline(c.pts, { size: c.size - f, thin: c.pts[0].length > 2 ? .5 : 0 })), t = g.getTransform(); if (f > 0) softly(g, f / 2 * Math.hypot(t.a, t.b), () => g.fill(d)); else g.fill(d) }
  g.globalAlpha = a; g.globalCompositeOperation = 'source-over'
}
