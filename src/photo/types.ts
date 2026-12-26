export type C = HTMLCanvasElement
export type Rect = { x: number; y: number; w: number; h: number }
export type Node_ = { x: number; y: number; ix: number; iy: number; ox: number; oy: number } // a point and its two handles (absolute)
export type Path = { closed: boolean; nodes: Node_[] }
export type Stops = { at: number; color: string; a?: number }[]
export type Gradient = { stops: Stops; kind: 'linear' | 'radial' | 'angle' | 'reflected' | 'diamond'; angle: number; scale: number; reverse?: boolean }
export type TextInfo = { str: string; font: string; size: number; color: string; bold: boolean; italic: boolean; under: boolean; strike: boolean; caps: boolean; align: 'left' | 'center' | 'right'; leading: number; tracking: number; vertical: boolean; box: number; x: number; y: number; m: [number, number, number, number]; warp: string; bend: number; sx: number }
export type ShapeInfo = { paths: Path[]; fill: string | null; stroke: string | null; sw: number; dash: string; grad?: Gradient | null }
export type Smart = { src: C; quad: number[]; filters: { id: string; p: Params }[] } // quad: tl, tr, br, bl corners in document pixels
export type Params = Record<string, any>
export type Fx = { id: string; on: boolean; p: Params }
export type Layer = {
  id: string; name: string; kind: 'pixel' | 'text' | 'shape' | 'fill' | 'adjust' | 'group' | 'smart'
  visible: boolean; opacity: number; fillOp: number; blend: string; clip: boolean; lockAlpha?: boolean; lock?: boolean
  c?: C; x: number; y: number
  mask?: { c: C; x: number; y: number; on: boolean; linked: boolean }
  fx?: Fx[]; text?: TextInfo; shape?: ShapeInfo; fill?: { kind: 'solid' | 'gradient' | 'pattern'; color: string; grad?: Gradient; pattern?: string; scale?: number }
  adj?: { id: string; p: Params }; smart?: Smart; children?: Layer[]; open?: boolean; tint?: string
}
export type Pin = { x: number; y: number; text?: string }
export type Doc = { w: number; h: number; dpi: number; layers: Layer[]; sel: C | null; guides: { v: number[]; h: number[] }; paths: { name: string; paths: Path[] }[]; work: Path[]; saved: { name: string; c: C }[]; slices: (Rect & { name: string })[]; samplers: Pin[]; notes: Pin[]; counts: Pin[]; comps: { name: string; state: Record<string, { v: boolean; o: number; x: number; y: number }> }[] }
export type Param = { k: string; label: string; min?: number; max?: number; def: any; step?: number; type?: 'num' | 'sel' | 'bool' | 'color' | 'curves' | 'levels' | 'gradient' | 'kernel' | 'cube' | 'pattern'; opts?: [string | number, string][]; unit?: string; when?: (p: Params) => boolean }
export const n = (k: string, label: string, min: number, max: number, def: number, step = 1, unit = ''): Param => ({ k, label, min, max, def, step, unit })
export const sel = (k: string, label: string, opts: [string | number, string][], def: any = opts[0][0]): Param => ({ k, label, type: 'sel', opts, def })
export const bool = (k: string, label: string, def = false): Param => ({ k, label, type: 'bool', def })
export const col = (k: string, label: string, def: string): Param => ({ k, label, type: 'color', def })
export const defaults = (ps: Param[]): Params => Object.fromEntries(ps.map(p => [p.k, structuredClone(p.def)]))
export const uid = () => crypto.randomUUID()
export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const mk = (w: number, h: number): C => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
/** 2D context kept in main memory, so reading pixels back is quick. */
export const cx = (c: C) => c.getContext('2d', { willReadFrequently: true })!
export const copy = (c: C): C => { const o = mk(c.width, c.height); cx(o).drawImage(c, 0, 0); return o }
export const hex2 = (h: string): [number, number, number] => { const v = parseInt(h.slice(1, 7), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255] }
export const rgb2 = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')
export const inter = (a: Rect, b: Rect): Rect => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) } }
export const union = (a: Rect | null, b: Rect): Rect => { if (!a || !a.w) return b; const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y } }
export const grow = (r: Rect, m: number): Rect => { const x = Math.floor(r.x - m), y = Math.floor(r.y - m); return { x, y, w: Math.ceil(r.x + r.w + m) - x, h: Math.ceil(r.y + r.h + m) - y } }
export const each = (ls: Layer[], f: (l: Layer, parent: Layer[] , group?: Layer) => void, g?: Layer) => { for (const l of [...ls]) { f(l, ls, g); if (l.children) each(l.children, f, l) } }
/** Changes to a canvas are announced here so its graphics-card copy is refreshed. */
export const vers = new WeakMap<C, { v: number; r: Rect | null; from: number }>()
export function touch(c: C, r?: Rect) { const o = vers.get(c) ?? { v: 0, r: null, from: 0 }; const f = r ? inter(r, { x: 0, y: 0, w: c.width, h: c.height }) : { x: 0, y: 0, w: c.width, h: c.height }; vers.set(c, { v: o.v + 1, r: o.from === o.v ? f : union(o.r, f), from: o.from === o.v ? o.v : o.from }) }
/** The box around everything that is not fully clear. */
export function trimBox(c: C, thr = 0): Rect | null {
  const { width: w, height: h } = c, d = new Uint32Array(cx(c).getImageData(0, 0, w, h).data.buffer); let y0 = 0, y1 = h - 1, x0 = w, x1 = -1; const on = (i: number) => (d[i] >>> 24) > thr
  const row = (y: number) => { for (let i = y * w, e = i + w; i < e; i++) if (on(i)) return true; return false }
  while (y0 < h && !row(y0)) y0++; if (y0 === h) return null; while (!row(y1)) y1--
  for (let y = y0; y <= y1; y++) { const o = y * w; for (let x = 0; x < x0; x++) if (on(o + x)) { x0 = x; break } for (let x = w - 1; x > x1; x--) if (on(o + x)) { x1 = x; break } }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}
