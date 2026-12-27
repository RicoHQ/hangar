import { fileUrl } from '../lib'
import { canvas, curve, drawCut, drawStroke, feather, GRAIN, grain, MULTI, softly } from './brushes'
import { bounds, isLine, isStroke, isText, meets, mid, type Adjust, type Box, type Cut, type Layer, type Shape } from './model'

export type Cam = { x: number; y: number; z: number }
type G = CanvasRenderingContext2D
// ---- text ----
const meas = canvas(1, 1).getContext('2d')!
export const fontOf = (s: Shape) => `${s.italic ? 'italic ' : ''}${s.bold ? '700' : '400'} ${s.fs ?? 24}px "${s.font ?? 'Figtree Variable'}", sans-serif`
export function wrap(s: Shape, width: number) {
  meas.font = fontOf(s); const out: string[] = []
  for (const para of (s.text ?? '').split('\n')) { let line = ''; for (const word of para.split(/(?<=\s)/)) { if (line && meas.measureText(line + word.trimEnd()).width > width) { out.push(line); line = '' } line += word; while (meas.measureText(line.trimEnd()).width > width && line.length > 1) { let n = line.length - 1; while (n > 1 && meas.measureText(line.slice(0, n)).width > width) n--; out.push(line.slice(0, n)); line = line.slice(n) } } out.push(line) } return out
}
export const textHeight = (s: Shape) => wrap(s, Math.max(20, s.w - (s.type === 'note' ? 24 : 0))).length * (s.fs ?? 24) * 1.3 + (s.type === 'note' ? 24 : 0)

// ---- shapes ----
export const SHAPES: [string, string][] = [['line', 'Line'], ['arrow', 'Arrow'], ['arrow2', 'Double arrow'], ['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['triangle', 'Triangle'], ['rtriangle', 'Right triangle'], ['diamond', 'Diamond'], ['pentagon', 'Pentagon'], ['hexagon', 'Hexagon'], ['star', 'Star'], ['heart', 'Heart'], ['bubble', 'Speech bubble'], ['cloud', 'Cloud'], ['plus', 'Plus'], ['block', 'Block arrow'], ['cylinder', 'Cylinder']]
const poly = (p: number[][]) => { const d = new Path2D(); p.forEach(([x, y], i) => i ? d.lineTo(x, y) : d.moveTo(x, y)); d.closePath(); return d }
const ring = (n: number, w: number, h: number, inner = 0) => poly(Array.from({ length: inner ? n * 2 : n }, (_, i) => { const a = i * Math.PI * 2 / (inner ? n * 2 : n) - Math.PI / 2, r = inner && i % 2 ? inner : 1; return [w / 2 + Math.cos(a) * w / 2 * r, h / 2 + Math.sin(a) * h / 2 * r] }))
function outlineOf(s: Shape, w: number, h: number): Path2D {
  const d = new Path2D()
  switch (s.type) {
    case 'rect': d.roundRect(0, 0, w, h, Math.min(s.r ?? 8, w / 2, h / 2)); return d
    case 'ellipse': d.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 7); return d
    case 'triangle': return poly([[w / 2, 0], [w, h], [0, h]])
    case 'rtriangle': return poly([[0, 0], [w, h], [0, h]])
    case 'diamond': return poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]])
    case 'pentagon': return ring(5, w, h)
    case 'hexagon': return poly([[w * .25, 0], [w * .75, 0], [w, h / 2], [w * .75, h], [w * .25, h], [0, h / 2]])
    case 'star': return ring(5, w, h, .42)
    case 'heart': d.moveTo(w / 2, h); d.bezierCurveTo(w * -.35, h * .45, w * .12, h * -.22, w / 2, h * .22); d.bezierCurveTo(w * .88, h * -.22, w * 1.35, h * .45, w / 2, h); d.closePath(); return d
    case 'bubble': { const r = Math.min(16, w / 4, h / 4), b = h * .8; d.moveTo(r, 0); d.arcTo(w, 0, w, b, r); d.arcTo(w, b, 0, b, r); d.lineTo(w * .42, b); d.lineTo(w * .2, h); d.lineTo(w * .24, b); d.arcTo(0, b, 0, 0, r); d.arcTo(0, 0, w, 0, r); d.closePath(); return d }
    case 'cloud': d.moveTo(w * .25, h * .9); d.bezierCurveTo(-w * .08, h * .9, -w * .05, h * .42, w * .17, h * .45); d.bezierCurveTo(w * .15, h * .05, w * .5, -h * .06, w * .58, h * .22); d.bezierCurveTo(w * .78, h * .05, w * .95, h * .25, w * .86, h * .45); d.bezierCurveTo(w * 1.08, h * .5, w * 1.04, h * .9, w * .78, h * .9); d.closePath(); return d
    case 'plus': return poly([[w / 3, 0], [w * 2 / 3, 0], [w * 2 / 3, h / 3], [w, h / 3], [w, h * 2 / 3], [w * 2 / 3, h * 2 / 3], [w * 2 / 3, h], [w / 3, h], [w / 3, h * 2 / 3], [0, h * 2 / 3], [0, h / 3], [w / 3, h / 3]])
    case 'block': return poly([[0, h * .28], [w * .6, h * .28], [w * .6, 0], [w, h / 2], [w * .6, h], [w * .6, h * .72], [0, h * .72]])
    case 'cylinder': { const e = Math.min(h * .16, w * .25); d.moveTo(0, e); d.ellipse(w / 2, e, w / 2, e, 0, Math.PI, 0); d.lineTo(w, h - e); d.ellipse(w / 2, h - e, w / 2, e, 0, 0, Math.PI); d.closePath(); d.moveTo(w, e); d.ellipse(w / 2, e, w / 2, e, 0, 0, Math.PI); return d }
  }
  if (s.loops) { for (const l of s.loops) { l.forEach((q, i) => i ? d.lineTo(q[0], q[1]) : d.moveTo(q[0], q[1])); d.closePath() } return d }
  if (s.pts) { if (s.smooth) return curve(s.pts, s.closed); s.pts.forEach((q, i) => i ? d.lineTo(q[0], q[1]) : d.moveTo(q[0], q[1])); if (s.closed) d.closePath() }
  return d
}
const paths = new WeakMap<Shape, Path2D>()

// ---- image edits ----
function adjusted(im: HTMLImageElement, a: Adjust): HTMLCanvasElement {
  const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k)), c = canvas(w, h), g = c.getContext('2d')!
  if (a.blur) { const q = 1 + a.blur * .35, t = canvas(Math.max(1, Math.round(w / q)), Math.max(1, Math.round(h / q))), tg = t.getContext('2d')!; tg.imageSmoothingQuality = 'high'; tg.drawImage(im, 0, 0, t.width, t.height); const u = canvas(t.width, t.height), ug = u.getContext('2d')!; for (let r = 0; r < 3; r++) { ug.clearRect(0, 0, u.width, u.height); for (const [i, [x, y]] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].entries()) { ug.globalAlpha = 1 / (i + 1); ug.drawImage(t, x, y) } tg.globalCompositeOperation = 'copy'; tg.drawImage(u, 0, 0) } g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, w, h) } else g.drawImage(im, 0, 0, w, h)
  const B = 1 + (a.b ?? 0) / 100, C = 1 + (a.c ?? 0) / 100, S = 1 + (a.s ?? 0) / 100, H = (a.h ?? 0) * Math.PI / 180, id = g.getImageData(0, 0, w, h), d = id.data, cs = Math.cos(H), sn = Math.sin(H)
  const m = [.213 + cs * .787 - sn * .213, .715 - cs * .715 - sn * .715, .072 - cs * .072 + sn * .928, .213 - cs * .213 + sn * .143, .715 + cs * .285 + sn * .14, .072 - cs * .072 - sn * .283, .213 - cs * .213 - sn * .787, .715 - cs * .715 + sn * .715, .072 + cs * .928 + sn * .072]
  for (let i = 0; i < d.length; i += 4) { let r = d[i], q = d[i + 1], b = d[i + 2]; if (H) { const x = r * m[0] + q * m[1] + b * m[2], y = r * m[3] + q * m[4] + b * m[5]; b = r * m[6] + q * m[7] + b * m[8]; r = x; q = y } const l = r * .213 + q * .715 + b * .072; r = l + (r - l) * S; q = l + (q - l) * S; b = l + (b - l) * S; if (a.sepia) { const x = r * .393 + q * .769 + b * .189, y = r * .349 + q * .686 + b * .168; b = r * .272 + q * .534 + b * .131; r = x; q = y } if (a.invert) { r = 255 - r; q = 255 - q; b = 255 - b } d[i] = (r * B - 128) * C + 128; d[i + 1] = (q * B - 128) * C + 128; d[i + 2] = (b * B - 128) * C + 128 }
  g.putImageData(id, 0, 0); return c
}

type Live = { add?: Shape[]; erase?: Cut[] }
type Cached = { c: HTMLCanvasElement; key: string; list: Shape[] }
export class Renderer {
  ver = 0; private cache = new Map<string, Cached>(); private scratch = canvas(1, 1); private side = canvas(1, 1); private thin = new WeakMap<Shape, Shape>(); private tmp = [canvas(1, 1), canvas(1, 1)]
  private images = new Map<string, HTMLImageElement | null>(); private edits = new Map<string, HTMLCanvasElement>()
  constructor(private wake: () => void) {}
  pic(p: string) { if (!this.images.has(p)) { this.images.set(p, null); fileUrl(p).then(u => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { this.images.set(p, i); this.ver++; this.wake() }; i.src = u }).catch(() => {}) } return this.images.get(p) ?? undefined }
  /** Wait until every picture used by these shapes has loaded (or a few seconds have passed). */
  async ready(l: Shape[]) { const t = Date.now(); while (l.some(s => s.type === 'image' && !this.pic(s.path!)) && Date.now() - t < 6000) await new Promise(r => setTimeout(r, 100)) }
  private draw(g: G, s: Shape, ink: string, scale: number) {
    const col = s.color === 'auto' ? ink : s.color; g.lineCap = g.lineJoin = 'round'; g.lineWidth = s.size; g.strokeStyle = g.fillStyle = col
    if (isStroke(s)) return drawStroke(g, s, col, scale)
    const dash = s.style === 'dash' ? [s.size * 3 + 4, s.size * 2 + 4] : s.style === 'dot' ? [.1, s.size * 2 + 2] : []
    if (isLine(s)) { const L = Math.hypot(s.w, s.h), a = Math.atan2(s.h, s.w), l = Math.min(10 + s.size * 3, L * .6), d = new Path2D(); g.setLineDash(dash); g.beginPath(); g.moveTo(0, 0); g.lineTo(s.w, s.h); g.stroke(); g.setLineDash([]); for (const [x, y, q] of [...(s.type !== 'line' ? [[s.w, s.h, a]] : []), ...(s.type === 'arrow2' ? [[0, 0, a + Math.PI]] : [])]) for (const o of [-.5, .5]) { d.moveTo(x, y); d.lineTo(x - l * Math.cos(q + o), y - l * Math.sin(q + o)) } g.stroke(d); return }
    if (s.flipX || s.flipY) { g.translate(s.flipX ? s.w : 0, s.flipY ? s.h : 0); g.scale(s.flipX ? -1 : 1, s.flipY ? -1 : 1) }
    if (s.type === 'image') { const im = this.pic(s.path!); if (!im) { g.globalAlpha *= .15; g.fillRect(0, 0, s.w, s.h); return } let src: CanvasImageSource = im, W = im.naturalWidth, H = im.naturalHeight; if (s.adj && Object.values(s.adj).some(Boolean)) { const k = s.path + JSON.stringify(s.adj); let e = this.edits.get(k); if (!e) { if (this.edits.size > 12) this.edits.clear(); this.edits.set(k, e = adjusted(im, s.adj)) } src = e; W = e.width; H = e.height } const [l, t, r, b] = s.crop ?? [0, 0, 0, 0]; g.imageSmoothingQuality = 'high'; g.drawImage(src, l * W, t * H, (1 - l - r) * W, (1 - t - b) * H, 0, 0, s.w, s.h); return }
    if (isText(s)) { const note = s.type === 'note', pad = note ? 12 : 0, fs = s.fs ?? 24; if (note) { g.fillStyle = s.fill!; g.beginPath(); g.roundRect(0, 0, s.w, s.h, 4); g.fill(); g.fillStyle = '#12303b' } g.font = fontOf(s); g.textBaseline = 'middle'
      const rtl = /^[^A-Za-z\u00c0-\u024f]*[\u0590-\u08ff]/.test(s.text ?? ''), al = s.align ?? (rtl ? 'right' : 'left'), x = al === 'left' ? pad : al === 'right' ? s.w - pad : s.w / 2; g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = al
      wrap(s, Math.max(20, s.w - pad * 2)).forEach((l, i) => { const t = l.trimEnd(), y = pad + (i + .5) * fs * 1.3; g.fillText(t, x, y); if (s.under && t) { const w = g.measureText(t).width; g.fillRect(al === 'left' ? x : al === 'right' ? x - w : x - w / 2, y + fs * .42, w, Math.max(1, fs * .06)) } }); return }
    let d = paths.get(s); if (!d) paths.set(s, d = outlineOf(s, s.w, s.h))
    if (s.fill && (s.closed !== false || s.loops)) { const f = s.fill === 'auto' ? ink : s.fill, a = g.globalAlpha; g.globalAlpha = a * (s.fillA ?? .25); if (s.grad) { const f2 = !s.fill2 || s.fill2 === 'auto' ? ink : s.fill2, q = s.grad === 'linear' ? g.createLinearGradient(0, 0, 0, s.h) : g.createRadialGradient(s.w / 2, s.h / 2, 0, s.w / 2, s.h / 2, Math.max(s.w, s.h) / 2); q.addColorStop(0, f); q.addColorStop(1, f2); g.fillStyle = q } else g.fillStyle = f; g.fill(d, s.loops ? 'evenodd' : 'nonzero'); g.globalAlpha = a }
    if (!s.noStroke) { g.setLineDash(dash); g.stroke(d); g.setLineDash([]) }
  }
  /** Paint one shape. The context's transform maps board units to pixels. */
  paint(g: G, s: Shape, ink: string) {
    const T = g.getTransform(), scale = Math.hypot(T.a, T.b), place = (q: G) => { if (s.rot) { const [cx, cy] = mid(s); q.translate(cx, cy); q.rotate(s.rot); q.translate(-cx, -cy) } q.translate(s.x, s.y) }, op = s.opacity ?? 1, gr = isStroke(s) && s.brush ? GRAIN[s.brush] : undefined, fe = isStroke(s) ? feather(s) : 0
    if (!fe && !s.cuts?.length && !gr && (op === 1 || (isStroke(s) ? !MULTI.has(s.brush ?? '') : s.type === 'image' || s.type === 'text' || isLine(s) && s.type === 'line'))) { g.save(); g.globalAlpha *= op; place(g); this.draw(g, s, ink, scale); g.restore(); return }
    // finish the shape on a side canvas first, so grain, transparency and erased parts affect only this shape
    // soft edges need what lies just past the edge too, so the side canvas is a little bigger than the picture
    const m = Math.min(400, Math.ceil(Math.max(fe, ...(s.cuts ?? []).map(c => (1 - (c.hard ?? 1)) * c.size)) * scale)), W = g.canvas.width + 2 * m, H = g.canvas.height + 2 * m, A = new DOMMatrix([T.a, T.b, T.c, T.d, T.e + m, T.f + m]), b = bounds([s], true), x = Math.max(0, Math.floor(b.x * T.a + A.e) - 2), y = Math.max(0, Math.floor(b.y * T.d + A.f) - 2), x2 = Math.min(W, Math.ceil((b.x + b.w) * T.a + A.e) + 2), y2 = Math.min(H, Math.ceil((b.y + b.h) * T.d + A.f) + 2), w = x2 - x, h = y2 - y
    if (w <= 0 || h <= 0) return
    const c = this.scratch; if (c.width < W || c.height < H) { c.width = Math.max(W, c.width); c.height = Math.max(H, c.height) }
    const q = c.getContext('2d')!; q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.beginPath(); q.rect(x, y, w, h); q.clip(); q.clearRect(x, y, w, h); q.setTransform(A); place(q)
    if (fe) { // the core on one canvas, then its blurred copy
      let n = this.thin.get(s); if (!n) this.thin.set(s, n = { ...s, size: s.size - fe }); const e = this.side; if (e.width < W || e.height < H) { e.width = Math.max(W, e.width); e.height = Math.max(H, e.height) }
      const u = e.getContext('2d')!; u.save(); u.setTransform(1, 0, 0, 1, 0, 0); u.beginPath(); u.rect(x, y, w, h); u.clip(); u.clearRect(x, y, w, h); u.setTransform(A); place(u); this.draw(u, n, ink, scale); u.restore()
      q.save(); q.setTransform(1, 0, 0, 1, 0, 0); softly(q, fe / 2 * scale, () => q.drawImage(e, x, y, w, h, x, y, w, h), s.color === 'auto' ? ink : s.color); q.restore()
    } else { q.save(); this.draw(q, s, ink, scale); q.restore() }
    if (gr) { q.save(); q.globalCompositeOperation = 'destination-in'; const p = q.createPattern(grain(gr), 'repeat')!, k = gr === 'fine' ? .8 : .55; p.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0])); q.fillStyle = p; const r = s.size * 4 + 4; q.fillRect(-r, -r, s.w + r * 2, s.h + r * 2); q.restore() }
    for (const e of s.cuts ?? []) drawCut(q, e)
    q.restore(); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha *= op; g.drawImage(c, x, y, w, h, x - m, y - m, w, h); g.restore()
  }
  private layerPic(id: string, list: Shape[], W: number, H: number, cam: Cam, ink: string) {
    const key = [W, H, cam.x, cam.y, cam.z, ink, this.ver].join(); let e = this.cache.get(id)
    if (e && e.key === key && e.list.length <= list.length && e.list.every((s, i) => s === list[i])) { if (e.list.length === list.length) return e.c } else { if (!e) this.cache.set(id, e = { c: canvas(W, H), key: '', list: [] }); if (e.c.width !== W || e.c.height !== H) { e.c.width = W; e.c.height = H } else e.c.getContext('2d')!.clearRect(0, 0, W, H); e.list = [] }
    const g = e.c.getContext('2d')!, view = { x: -cam.x / cam.z, y: -cam.y / cam.z, w: W / cam.z, h: H / cam.z }; g.setTransform(cam.z, 0, 0, cam.z, cam.x, cam.y)
    for (let i = e.list.length; i < list.length; i++) if (meets(bounds([list[i]], true), view)) this.paint(g, list[i], ink)
    g.setTransform(1, 0, 0, 1, 0, 0); e.key = key; e.list = list; return e.c
  }
  /** Blend all layers onto the context. cam is in device pixels. */
  compose(g: G, W: number, H: number, cam: Cam, layers: Layer[], list: (l: Layer) => Shape[], ink: string, live?: Map<string, Live>, id = '', only?: Box) {
    const cut = (q: G) => { if (only) { q.beginPath(); q.rect(only.x, only.y, only.w, only.h); q.clip() } }
    for (const k of this.cache.keys()) if (k.startsWith(id) && !layers.some(l => id + l.id === k)) this.cache.delete(k)
    let below: HTMLCanvasElement | null = null
    for (const l of layers) {
      if (l.hidden) { if (!l.clip) below = null; continue }
      let c = this.layerPic(id + l.id, list(l), W, H, cam, ink); const v = live?.get(l.id)
      if (v || (l.clip && layers[0] !== l)) {
        const t = this.tmp[l.clip ? 1 : 0], q = t.getContext('2d')!; if (t.width !== W || t.height !== H) { t.width = W; t.height = H } q.save(); q.setTransform(1, 0, 0, 1, 0, 0); cut(q); q.globalCompositeOperation = 'copy'; q.drawImage(c, 0, 0); q.globalCompositeOperation = 'source-over'
        q.save(); q.setTransform(cam.z, 0, 0, cam.z, cam.x, cam.y); for (const s of v?.add ?? []) this.paint(q, s, ink); for (const e of v?.erase ?? []) drawCut(q, e); q.restore()
        if (l.clip && layers[0] !== l) { if (!below) { q.restore(); continue } q.globalCompositeOperation = 'destination-in'; q.drawImage(below, 0, 0); q.globalCompositeOperation = 'source-over' }
        q.restore(); c = t
      }
      if (!l.clip || layers[0] === l) below = c
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); cut(g); g.globalAlpha = l.opacity; g.globalCompositeOperation = l.blend as GlobalCompositeOperation; g.drawImage(c, 0, 0); g.restore()
    }
  }
  /** Render an area of the board to its own picture, for export, filling, color picking and thumbnails. */
  picture(area: Box, scale: number, layers: Layer[], list: (l: Layer) => Shape[], ink: string, bg?: string) {
    const c = canvas(Math.max(1, Math.round(area.w * scale)), Math.max(1, Math.round(area.h * scale))), g = c.getContext('2d', { willReadFrequently: true })!; if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height) }
    this.compose(g, c.width, c.height, { x: -area.x * scale, y: -area.y * scale, z: scale }, layers, list, ink, undefined, 'pic:'); for (const k of [...this.cache.keys()]) if (k.startsWith('pic:')) this.cache.delete(k); return c
  }
}
