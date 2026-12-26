import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as Y from 'yjs'
import { ArrowDownToLine, ArrowUpRight, ArrowUpToLine, Bold, Circle, Copy, Diamond, Download, Eraser, Hand, Highlighter, ImagePlus, Italic, Maximize, Minus, MousePointer2, Pencil, Plus, Redo2, Square, StickyNote, Trash2, Type, Undo2 } from 'lucide-react'
import { fileUrl, putFile, saveBlob, type Item } from '../lib'
import { confirmDo, IconBtn, oops, Pop, Problem, Spinner, Swatches, useTheme } from '../ui'
import { useApp } from '../App'
import { useProject } from '../pages/Project'
import { useCollab, type Collab } from '../collab'
import { FONTS, Presence } from './Doc'

type Pt = [number, number]
type Shape = { id: string; z: number; type: 'pen' | 'marker' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'diamond' | 'text' | 'note' | 'image'; x: number; y: number; w: number; h: number; color: string; size: number; fill?: string; pts?: Pt[]; text?: string; font?: string; fs?: number; bold?: boolean; italic?: boolean; path?: string }
type Tool = 'select' | 'hand' | 'eraser' | Shape['type']
const TOOLS: [Tool, string, any, string][] = [['select', 'Select', MousePointer2, 'V'], ['hand', 'Move around', Hand, 'H'], ['pen', 'Pen', Pencil, 'P'], ['marker', 'Highlighter', Highlighter, 'M'], ['eraser', 'Eraser', Eraser, 'E'], ['text', 'Text', Type, 'T'], ['note', 'Sticky note', StickyNote, 'N'], ['line', 'Line', Minus, 'L'], ['arrow', 'Arrow', ArrowUpRight, 'A'], ['rect', 'Rectangle', Square, 'R'], ['ellipse', 'Ellipse', Circle, 'O'], ['diamond', 'Diamond', Diamond, 'D']]
const INK = ['auto', '#d92d20', '#e8730c', '#d9a400', '#0b8a5f', '#0a7f96', '#2f6fed', '#7a5af0', '#d23a8e', '#7b8c93'], NOTE = ['#ffe27a', '#ffc9a8', '#ffc2d6', '#bfe8c9', '#b9e3ee', '#e0d0fb']
const linear = (s: Shape) => s.type === 'line' || s.type === 'arrow', stroke = (s: Shape) => s.type === 'pen' || s.type === 'marker'
const box = (s: Shape) => ({ x: Math.min(s.x, s.x + s.w), y: Math.min(s.y, s.y + s.h), w: Math.abs(s.w), h: Math.abs(s.h) })
const fontOf = (s: Shape) => `${s.italic ? 'italic ' : ''}${s.bold ? '700' : '400'} ${s.fs ?? 24}px "${s.font ?? 'Figtree Variable'}", sans-serif`
const meas = document.createElement('canvas').getContext('2d')!
function wrap(s: Shape, width: number) {
  meas.font = fontOf(s); const out: string[] = []
  for (const para of (s.text ?? '').split('\n')) { let line = ''; for (const word of para.split(/(?<=\s)/)) { if (line && meas.measureText(line + word.trimEnd()).width > width) { out.push(line); line = '' } line += word; while (meas.measureText(line.trimEnd()).width > width && line.length > 1) { let n = line.length - 1; while (n > 1 && meas.measureText(line.slice(0, n)).width > width) n--; out.push(line.slice(0, n)); line = line.slice(n) } } out.push(line) } return out
}
const textHeight = (s: Shape) => wrap(s, Math.max(20, s.w - (s.type === 'note' ? 24 : 0))).length * (s.fs ?? 24) * 1.3 + (s.type === 'note' ? 24 : 0)
const segDist = (px: number, py: number, a: Pt, b: Pt) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy) }
function hit(s: Shape, x: number, y: number, tol: number) {
  const b = box(s); if (x < b.x - tol - s.size || y < b.y - tol - s.size || x > b.x + b.w + tol + s.size || y > b.y + b.h + tol + s.size) return false
  if (stroke(s)) { const p = s.pts!; return p.length === 1 || p.some((q, i) => i > 0 && segDist(x - s.x, y - s.y, p[i - 1], q) <= tol + s.size / 2) }
  if (linear(s)) return segDist(x, y, [s.x, s.y], [s.x + s.w, s.y + s.h]) <= tol + s.size / 2
  return true
}
function paint(c: CanvasRenderingContext2D, s: Shape, ink: string, pics: (p: string) => HTMLImageElement | undefined) {
  const col = s.color === 'auto' ? ink : s.color, b = box(s); c.save(); c.strokeStyle = c.fillStyle = col; c.lineWidth = s.size; c.lineCap = c.lineJoin = 'round'
  if (stroke(s)) { if (s.type === 'marker') { c.globalAlpha = .35 } const p = s.pts!; c.translate(s.x, s.y); c.beginPath(); c.moveTo(...p[0]); if (p.length < 3) c.lineTo(p.at(-1)![0] + .01, p.at(-1)![1]); else { for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); c.lineTo(...p.at(-1)!) } c.stroke() }
  else if (linear(s)) { const x2 = s.x + s.w, y2 = s.y + s.h; c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(x2, y2); if (s.type === 'arrow') { const a = Math.atan2(s.h, s.w), l = Math.min(10 + s.size * 3, Math.hypot(s.w, s.h) * .6); for (const d of [-.5, .5]) { c.moveTo(x2, y2); c.lineTo(x2 - l * Math.cos(a + d), y2 - l * Math.sin(a + d)) } } c.stroke() }
  else if (s.type === 'image') { const i = pics(s.path!); if (i) c.drawImage(i, b.x, b.y, b.w, b.h); else { c.globalAlpha = .15; c.fillRect(b.x, b.y, b.w, b.h) } }
  else if (s.type === 'text' || s.type === 'note') { const n = s.type === 'note', pad = n ? 12 : 0, fs = s.fs ?? 24; if (n) { c.fillStyle = s.fill!; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, 4); c.fill(); c.fillStyle = '#12303b' } c.font = fontOf(s); c.textBaseline = 'middle'
    const rtl = /^[^A-Za-z\u00c0-\u024f]*[\u0590-\u08ff]/.test(s.text ?? ''); c.direction = rtl ? 'rtl' : 'ltr'; c.textAlign = rtl ? 'right' : 'left'; wrap(s, Math.max(20, b.w - pad * 2)).forEach((l, i) => c.fillText(l.trimEnd(), rtl ? b.x + b.w - pad : b.x + pad, b.y + pad + (i + .5) * fs * 1.3)) }
  else { c.beginPath(); if (s.type === 'rect') c.roundRect(b.x, b.y, b.w, b.h, Math.min(8, b.w / 4, b.h / 4)); else if (s.type === 'ellipse') c.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, 7); else { c.moveTo(b.x + b.w / 2, b.y); c.lineTo(b.x + b.w, b.y + b.h / 2); c.lineTo(b.x + b.w / 2, b.y + b.h); c.lineTo(b.x, b.y + b.h / 2); c.closePath() } if (s.fill) { c.save(); c.globalAlpha = .25; c.fill(); c.restore() } c.stroke() }
  c.restore()
}
const bounds = (l: Shape[]) => { const b = l.map(s => { const r = box(s), m = stroke(s) || linear(s) ? s.size / 2 : 0; return [r.x - m, r.y - m, r.x + r.w + m, r.y + r.h + m] }); const x = Math.min(...b.map(q => q[0])), y = Math.min(...b.map(q => q[1])); return { x, y, w: Math.max(...b.map(q => q[2])) - x, h: Math.max(...b.map(q => q[3])) - y } }

export default function BoardPage({ item, bar }: { item: Item; bar: HTMLElement }) {
  const { me } = useApp(), { canEdit } = useProject(), edit = canEdit && !item.trashed_at, c = useCollab(item.id, me, edit)
  if (c?.error) return <Problem text={c.error} />
  if (!c?.ready) return <Spinner label="Opening whiteboard" />
  return <><Presence c={c} bar={bar} canEdit={canEdit} /><Canvas c={c} item={item} bar={bar} edit={edit} /></>
}
type Drag = { kind: 'pan' | 'draw' | 'move' | 'size' | 'marquee' | 'erase'; x: number; y: number; cam: { x: number; y: number }; from?: Shape[]; corner?: number; moved?: boolean }
function Canvas({ c, item, bar, edit }: { c: Collab; item: Item; bar: HTMLElement; edit: boolean }) {
  const { dark } = useTheme(), cv = useRef<HTMLCanvasElement>(null), wrapEl = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null)
  const map = useMemo(() => c.doc.getMap<Shape>('shapes'), [c]), undo = useMemo(() => new Y.UndoManager(map, { captureTimeout: 0, trackedOrigins: new Set(['me']) }), [map])
  const [tool, setTool_] = useState<Tool>(edit ? 'pen' : 'hand'), [color, setColor] = useState('auto'), [size, setSize] = useState(4), [noteCol, setNoteCol] = useState(NOTE[0]), [filled, setFilled] = useState(false), [font, setFont] = useState('Figtree Variable'), [fs, setFs] = useState(28), [bold, setBold] = useState(false), [italic, setItalic] = useState(false), [sel, setSel] = useState<Set<string>>(new Set()), [editing, setEditing] = useState<Shape | null>(null), [, tick] = useState(0), [zoomPct, setZoomPct] = useState(100)
  const cam = useRef({ x: 0, y: 0, z: 1 }), live = useRef(new Map<string, Shape>()), gone = useRef(new Set<string>()), drag = useRef<Drag | null>(null), pts = useRef(new Map<number, Pt>()), mar = useRef<number[] | null>(null), images = useRef(new Map<string, HTMLImageElement | null>()), raf = useRef(0), space = useRef(false), lastTap = useRef({ t: 0, x: 0, y: 0 }), sorted = useRef<Shape[]>([])
  const refresh = () => { sorted.current = [...map.values()].sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1)) }
  const shapes = () => { const l = sorted.current.filter(s => !gone.current.has(s.id)).map(s => live.current.get(s.id) ?? s); for (const s of live.current.values()) if (!map.has(s.id)) l.push(s); return l }
  const pic = (p: string) => { if (!images.current.has(p)) { images.current.set(p, null); fileUrl(p).then(u => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { images.current.set(p, i); draw() }; i.src = u }).catch(() => {}) } return images.current.get(p) ?? undefined }
  const state = useRef({ sel, editing, dark }); state.current = { sel, editing, dark }
  const render = () => {
    const el = cv.current; if (!el) return
    const { sel, editing, dark } = state.current, d = devicePixelRatio || 1, W = el.clientWidth, H = el.clientHeight, k = cam.current, g = el.getContext('2d')!, css = getComputedStyle(document.documentElement), ink = dark ? '#e4eff1' : '#12303b'
    if (el.width !== Math.round(W * d) || el.height !== Math.round(H * d)) { el.width = Math.round(W * d); el.height = Math.round(H * d) }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H)
    let gap = 28 * k.z; while (gap < 16) gap *= 2; while (gap > 60) gap /= 2
    g.fillStyle = css.getPropertyValue('--grid'); for (let x = ((k.x % gap) + gap) % gap; x < W; x += gap) for (let y = ((k.y % gap) + gap) % gap; y < H; y += gap) g.fillRect(x - .75, y - .75, 1.5, 1.5)
    g.setTransform(d * k.z, 0, 0, d * k.z, d * k.x, d * k.y)
    const vx = -k.x / k.z, vy = -k.y / k.z, vw = W / k.z, vh = H / k.z
    for (const s of shapes()) { const b = box(s), m = s.size + 12; if (b.x > vx + vw + m || b.y > vy + vh + m || b.x + b.w < vx - m || b.y + b.h < vy - m) continue; if (editing?.id === s.id) { if (s.type === 'note') paint(g, { ...editing, text: '' }, ink, pic) } else paint(g, s, ink, pic) }
    if (editing && !map.has(editing.id) && editing.type === 'note') paint(g, { ...editing, text: '' }, ink, pic)
    const chosen = shapes().filter(s => sel.has(s.id)); g.strokeStyle = css.getPropertyValue('--focus'); g.lineWidth = 1.5 / k.z
    if (chosen.length && !editing) { const b = bounds(chosen), p = 5 / k.z; g.strokeRect(b.x - p, b.y - p, b.w + p * 2, b.h + p * 2); g.fillStyle = css.getPropertyValue('--panel'); for (const [x, y] of handles(b, p)) { g.beginPath(); g.arc(x, y, 5.5 / k.z, 0, 7); g.fill(); g.stroke() } }
    if (mar.current) { const [x, y, x2, y2] = mar.current; g.setLineDash([5 / k.z, 4 / k.z]); g.strokeRect(Math.min(x, x2), Math.min(y, y2), Math.abs(x2 - x), Math.abs(y2 - y)) }
  }
  const draw = () => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(render) }
  useEffect(draw)
  useEffect(() => { refresh(); const f = () => { refresh(); setSel(s => [...s].every(i => map.has(i)) ? s : new Set([...s].filter(i => map.has(i)))); tick(n => n + 1) }; map.observe(f); const ro = new ResizeObserver(draw); ro.observe(wrapEl.current!); if (sorted.current.length) fit(); document.fonts?.ready.then(draw); return () => { map.unobserve(f); ro.disconnect(); undo.destroy(); cancelAnimationFrame(raf.current) } }, [map])
  const handles = (b: { x: number; y: number; w: number; h: number }, p = 0): Pt[] => [[b.x - p, b.y - p], [b.x + b.w + p, b.y - p], [b.x + b.w + p, b.y + b.h + p], [b.x - p, b.y + b.h + p]]
  const put = (l: Shape[]) => c.doc.transact(() => l.forEach(s => map.set(s.id, s)), 'me')
  const del = (ids: Iterable<string>) => c.doc.transact(() => { for (const i of ids) map.delete(i) }, 'me')
  const topZ = () => (sorted.current.at(-1)?.z ?? 0) + 1
  const world = (e: { clientX: number; clientY: number }): Pt => { const r = cv.current!.getBoundingClientRect(), k = cam.current; return [(e.clientX - r.left - k.x) / k.z, (e.clientY - r.top - k.y) / k.z] }
  const zoomAt = (f: number, cx = cv.current!.clientWidth / 2, cy = cv.current!.clientHeight / 2) => { const k = cam.current, z = Math.max(.1, Math.min(8, k.z * f)), r = z / k.z; cam.current = { z, x: cx - (cx - k.x) * r, y: cy - (cy - k.y) * r }; setZoomPct(Math.round(z * 100)); draw() }
  const fit = () => { const el = cv.current!, l = shapes(); if (!l.length) { cam.current = { x: 0, y: 0, z: 1 } } else { const b = bounds(l), z = Math.max(.1, Math.min(1.5, (el.clientWidth - 80) / b.w, (el.clientHeight - 160) / b.h)); cam.current = { z, x: el.clientWidth / 2 - (b.x + b.w / 2) * z, y: el.clientHeight / 2 - (b.y + b.h / 2) * z } } setZoomPct(Math.round(cam.current.z * 100)); draw() }
  const setTool = (t: Tool) => { commitText(); setTool_(t); if (t !== 'select') setSel(new Set()) }
  const fresh = (type: Shape['type'], x: number, y: number): Shape => ({ id: crypto.randomUUID(), z: topZ(), type, x, y, w: 0, h: 0, color, size: type === 'marker' ? size * 4 + 6 : size, ...(filled && (type === 'rect' || type === 'ellipse' || type === 'diamond') ? { fill: color } : {}) })
  // ---- text ----
  const ed = useRef<Shape | null>(null)
  const startText = (s: Shape) => { ed.current = s; setEditing(s); setSel(new Set()) }
  const commitText = () => { const s = ed.current; if (!s) return; ed.current = null; setEditing(null); if (!s.text?.trim() && s.type === 'text') { if (map.has(s.id)) del([s.id]) } else if (JSON.stringify(map.get(s.id)) !== JSON.stringify(s)) put([s]) }
  const changeText = (v: Partial<Shape>) => { const s = { ...ed.current!, ...v }; s.h = Math.max(s.type === 'note' ? 160 : 0, textHeight(s)); ed.current = s; setEditing(s) }
  useEffect(() => () => commitText(), []) // eslint-disable-line
  // ---- pointer ----
  const pick = (x: number, y: number) => { const t = 7 / cam.current.z; return shapes().reverse().find(s => hit(s, x, y, t)) }
  const erase = (x: number, y: number) => { const t = 10 / cam.current.z; for (const s of shapes()) if (hit(s, x, y, t)) gone.current.add(s.id) }
  const down = (e: React.PointerEvent) => {
    if (e.button === 2) return
    cv.current!.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, [e.clientX, e.clientY])
    if (pts.current.size === 2) { live.current.clear(); gone.current.clear(); mar.current = null; drag.current = null; return draw() }
    if (pts.current.size > 2) return
    if (ed.current) { commitText(); if (tool === 'text' || tool === 'note') { setTool_('select'); return } }
    const [x, y] = world(e), base = { x, y, cam: { x: cam.current.x - e.clientX, y: cam.current.y - e.clientY } }
    if (tool === 'hand' || e.button === 1 || space.current || !edit) { drag.current = { kind: 'pan', ...base }; return }
    if (tool === 'eraser') { drag.current = { kind: 'erase', ...base }; erase(x, y); return draw() }
    if (tool === 'text' || tool === 'note') return // placed on release so the keyboard opens on phones
    if (tool !== 'select') { const s = fresh(tool as any, x, y); if (stroke(s)) s.pts = [[0, 0]]; live.current.set(s.id, s); drag.current = { kind: 'draw', ...base, from: [s] }; return draw() }
    const chosen = shapes().filter(s => sel.has(s.id))
    if (chosen.length) { const h = handles(bounds(chosen), 5 / cam.current.z).findIndex(([a, b]) => Math.hypot(a - x, b - y) < (e.pointerType === 'touch' ? 20 : 10) / cam.current.z); if (h >= 0) { drag.current = { kind: 'size', ...base, from: chosen, corner: h }; return } }
    const s = pick(x, y)
    if (!s) { if (!e.shiftKey) setSel(new Set()); mar.current = [x, y, x, y]; drag.current = { kind: 'marquee', ...base }; return }
    let next = sel; if (e.shiftKey) { next = new Set(sel); next.has(s.id) ? next.delete(s.id) : next.add(s.id) } else if (!sel.has(s.id)) next = new Set([s.id])
    setSel(next); drag.current = { kind: 'move', ...base, from: shapes().filter(q => next.has(q.id)) }
  }
  const move = (e: React.PointerEvent) => {
    const was = pts.current.get(e.pointerId); if (!was) return
    if (pts.current.size === 2) { const o = [...pts.current].find(([k]) => k !== e.pointerId)![1], r = cv.current!.getBoundingClientRect(), k = cam.current; cam.current = { ...k, x: k.x + (e.clientX - was[0]) / 2, y: k.y + (e.clientY - was[1]) / 2 }; pts.current.set(e.pointerId, [e.clientX, e.clientY]); return zoomAt(Math.hypot(e.clientX - o[0], e.clientY - o[1]) / (Math.hypot(was[0] - o[0], was[1] - o[1]) || 1), (e.clientX + o[0]) / 2 - r.left, (e.clientY + o[1]) / 2 - r.top) }
    const d = drag.current; if (!d) return
    const [x, y] = world(e); let dx = x - d.x, dy = y - d.y; if (Math.hypot(e.clientX - was[0], e.clientY - was[1]) > 3) d.moved = true
    if (d.kind === 'pan') cam.current = { ...cam.current, x: d.cam.x + e.clientX, y: d.cam.y + e.clientY }
    else if (d.kind === 'erase') erase(x, y)
    else if (d.kind === 'marquee') mar.current = [d.x, d.y, x, y]
    else if (d.kind === 'move') { if (!d.moved) return; for (const s of d.from!) live.current.set(s.id, { ...s, x: s.x + dx, y: s.y + dy }) }
    else if (d.kind === 'size') { const b = bounds(d.from!), L = d.corner === 0 || d.corner === 3, T = d.corner! < 2, ax = L ? b.x + b.w : b.x, ay = T ? b.y + b.h : b.y; d.moved = true; let sx = Math.max(.05, (b.w + (L ? -dx : dx)) / (b.w || 1)), sy = Math.max(.05, (b.h + (T ? -dy : dy)) / (b.h || 1)); const one = d.from!.length === 1 ? d.from![0] : null
      if (e.shiftKey || !one || one.type === 'image' || stroke(one)) sx = sy = Math.max(sx, sy)
      for (const s of d.from!) { const n: Shape = { ...s, x: ax + (s.x - ax) * sx, y: ay + (s.y - ay) * sy, w: s.w * sx, h: s.h * sy }; if (s.pts) n.pts = s.pts.map(([a, b]) => [a * sx, b * sy]); if (s.type === 'text' || s.type === 'note') { if (one) { n.w = Math.max(40, n.w); n.h = Math.max(s.type === 'note' ? n.h : 0, textHeight(n)); if (T) n.y = b.y + b.h - n.h } else { n.fs = Math.max(6, (s.fs ?? 24) * sx) } } live.current.set(s.id, n) } }
    else { const s = { ...live.current.get(d.from![0].id)! }; if (stroke(s)) { const evs = e.nativeEvent.getCoalescedEvents?.() ?? []; const add = (evs.length ? evs : [e.nativeEvent]).map(world); let l = s.pts!.at(-1)!; const p = [...s.pts!]; for (const [a, b] of add) { const q: Pt = [Math.round((a - s.x) * 10) / 10, Math.round((b - s.y) * 10) / 10]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 1.2 / cam.current.z) { p.push(q); l = q } } s.pts = p } else { if (e.shiftKey) { if (linear(s)) { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * Math.PI / 12, r = Math.hypot(dx, dy); dx = r * Math.cos(a); dy = r * Math.sin(a) } else { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = m * Math.sign(dx || 1); dy = m * Math.sign(dy || 1) } } s.w = dx; s.h = dy } live.current.set(s.id, s) }
    draw()
  }
  const up = (e: React.PointerEvent) => {
    const was = pts.current.has(e.pointerId), n = pts.current.size; pts.current.delete(e.pointerId); const d = drag.current; drag.current = null; if (!was || n > 1) return
    const [x, y] = world(e)
    if (d?.kind === 'erase') { const g = [...gone.current]; gone.current.clear(); if (g.length) del(g) }
    else if (d?.kind === 'marquee') { const [a, b, a2, b2] = mar.current!, X = Math.min(a, a2), Y_ = Math.min(b, b2), X2 = Math.max(a, a2), Y2 = Math.max(b, b2); mar.current = null; if (X2 - X > 3) setSel(new Set([...(e.shiftKey ? sel : []), ...shapes().filter(s => { const r = box(s); return r.x >= X && r.y >= Y_ && r.x + r.w <= X2 && r.y + r.h <= Y2 }).map(s => s.id)])) }
    else if (d?.kind === 'move' || d?.kind === 'size') { const l = [...live.current.values()]; live.current.clear(); if (l.length) put(l) }
    else if (d?.kind === 'draw') { const s = live.current.get(d.from![0].id); live.current.clear(); if (s) { if (stroke(s)) { const xs = s.pts!.map(p => p[0]), ys = s.pts!.map(p => p[1]), mx = Math.min(...xs), my = Math.min(...ys); put([{ ...s, x: s.x + mx, y: s.y + my, w: Math.max(...xs) - mx, h: Math.max(...ys) - my, pts: s.pts!.map(([a, b]) => [a - mx, b - my]) }]) } else if (Math.hypot(s.w, s.h) > 4 / cam.current.z) { const f = linear(s) ? s : { ...s, ...box(s) }; put([f]); setTool_('select'); setSel(new Set([s.id])) } } }
    else if (!d && edit && (tool === 'text' || tool === 'note')) { const on = pick(x, y); if (on && on.type === tool) return startText({ ...on }); const note = tool === 'note', s: Shape = { ...fresh(tool, note ? x - 100 : x, note ? y - 80 : y - fs * .65), w: note ? 200 : Math.max(140, Math.min(320, (cv.current!.clientWidth - 16 - cam.current.x) / cam.current.z - x)), h: note ? 160 : fs * 1.3, text: '', font, fs: note ? Math.min(fs, 20) : fs, bold, italic, ...(note ? { fill: noteCol } : {}) }; startText(s) }
    const t = Date.now(), l = lastTap.current; if (edit && tool === 'select' && !d?.moved && t - l.t < 350 && Math.hypot(l.x - e.clientX, l.y - e.clientY) < 20) { const s = pick(x, y); if (s && (s.type === 'text' || s.type === 'note')) startText({ ...s }); lastTap.current = { t: 0, x: 0, y: 0 } } else lastTap.current = { t, x: e.clientX, y: e.clientY }
    draw()
  }
  const cancel = (e: React.PointerEvent) => { pts.current.delete(e.pointerId); drag.current = null; live.current.clear(); gone.current.clear(); mar.current = null; draw() }
  useEffect(() => { const el = cv.current!, f = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); if (e.ctrlKey || e.metaKey || (Math.abs(e.deltaY) >= 100 && !e.deltaX && !e.shiftKey)) zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .004), e.clientX - r.left, e.clientY - r.top); else { cam.current = { ...cam.current, x: cam.current.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX), y: cam.current.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) }; draw() } }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f) }, [])
  // ---- actions on the selection ----
  const chosen = shapes().filter(s => sel.has(s.id)), change = (v: Partial<Shape>) => { if (ed.current) return changeText(v); if (chosen.length) put(chosen.map(s => { const n = { ...s, ...v }; if (v.fill !== undefined && s.type !== 'note' && !['rect', 'ellipse', 'diamond'].includes(s.type)) n.fill = s.fill; if (n.type === 'text' || n.type === 'note') n.h = Math.max(n.type === 'note' ? n.h : 0, textHeight(n)); return n })) }
  const copyShapes = (l: Shape[], by = 24) => { let z = topZ(); const n = l.map(s => ({ ...s, id: crypto.randomUUID(), x: s.x + by, y: s.y + by, z: z++ })); put(n); setTool_('select'); setSel(new Set(n.map(s => s.id))) }
  const order = (top: boolean) => { let z = top ? topZ() : (sorted.current[0]?.z ?? 0) - chosen.length; put(chosen.map(s => ({ ...s, z: z++ }))) }
  const addImages = async (files: File[]) => { for (const f of files) try { const bmp = await createImageBitmap(f), k = Math.min(1, 480 / Math.max(bmp.width, bmp.height)), path = await putFile(item.project_id, item.id, f, f.name || 'image.png'), el = cv.current!, r = el.getBoundingClientRect(), [x, y] = world({ clientX: r.left + el.clientWidth / 2, clientY: r.top + el.clientHeight / 2 }), s: Shape = { ...fresh('image', x - bmp.width * k / 2, y - bmp.height * k / 2), w: bmp.width * k, h: bmp.height * k, path }; put([s]); setTool_('select'); setSel(new Set([s.id])) } catch (e) { oops(e instanceof DOMException ? new Error("That image couldn't be read.") : e) } }
  const png = () => { const l = shapes(); if (!l.length) return oops(new Error('Draw something first, then export it.')); const b = bounds(l), k = Math.min(2, 8000 / Math.max(b.w + 64, b.h + 64)), o = document.createElement('canvas'); o.width = (b.w + 64) * k; o.height = (b.h + 64) * k; const g = o.getContext('2d')!; g.fillStyle = dark ? '#152b34' : '#ffffff'; g.fillRect(0, 0, o.width, o.height); g.scale(k, k); g.translate(32 - b.x, 32 - b.y); for (const s of l) paint(g, s, dark ? '#e4eff1' : '#12303b', pic); o.toBlob(x => x && saveBlob(x, `${item.name}.png`)) }
  const clip = useRef<Shape[]>([])
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select,dialog,.menu')) return
      if (e.key === ' ') { space.current = true; if (e.target === document.body) e.preventDefault(); return }
      const k = e.key.toLowerCase(); if (!edit) return
      if (e.ctrlKey || e.metaKey) { const go: Record<string, () => void> = { z: () => e.shiftKey ? undo.redo() : undo.undo(), y: () => undo.redo(), a: () => { setTool_('select'); setSel(new Set(shapes().map(s => s.id))) }, c: () => { clip.current = chosen }, d: () => copyShapes(chosen) }; if (go[k]) { e.preventDefault(); go[k]() } return }
      if ((k === 'delete' || k === 'backspace') && sel.size) { e.preventDefault(); return del(sel) }
      if (k === 'escape') return setSel(new Set())
      if (k.startsWith('arrow') && chosen.length) { e.preventDefault(); const n = e.shiftKey ? 10 : 1; return put(chosen.map(s => ({ ...s, x: s.x + (k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0), y: s.y + (k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0) }))) }
      const t = TOOLS.find(t => t[3].toLowerCase() === k); if (t) setTool(t[0])
    }
    const ku = (e: KeyboardEvent) => { if (e.key === ' ') space.current = false }
    const pa = (e: ClipboardEvent) => { if (!edit || (e.target as HTMLElement).closest('input,textarea,select,dialog')) return; const f = [...(e.clipboardData?.files ?? [])].filter(f => f.type.startsWith('image/')); if (f.length) addImages(f); else if (clip.current.length) { copyShapes(clip.current); clip.current = clip.current.map(s => ({ ...s, x: s.x + 24, y: s.y + 24 })) } }
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('paste', pa); return () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('paste', pa) }
  })
  const texty = editing || tool === 'text' || tool === 'note' || chosen.some(s => s.type === 'text' || s.type === 'note'), notey = editing?.type === 'note' || tool === 'note' || (chosen.length > 0 && chosen.every(s => s.type === 'note')), shapy = ['rect', 'ellipse', 'diamond'].includes(tool) || chosen.some(s => ['rect', 'ellipse', 'diamond'].includes(s.type)), liney = !texty && (['pen', 'marker', 'line', 'arrow'].includes(tool) || shapy || chosen.some(s => s.type !== 'image'))
  const cur = editing ?? chosen[0], k = cam.current
  return <div className="wb" ref={wrapEl} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (edit) addImages([...e.dataTransfer.files].filter(f => f.type.startsWith('image/'))) }}>
    {createPortal(<IconBtn icon={Download} label="Export as image" onClick={png} />, bar)}
    <canvas ref={cv} className={`t-${edit ? tool : 'hand'}`} aria-label="Whiteboard" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} />
    {!sorted.current.length && !live.current.size && !editing && <p className="wb-hint dim">{edit ? 'Pick a tool and start drawing. Everyone on the team sees it live.' : 'This board is empty.'}</p>}
    {editing && <textarea autoFocus className="wb-text" dir="auto" aria-label="Text" value={editing.text} onChange={e => changeText({ text: e.target.value })} onKeyDown={e => { if (e.key === 'Escape') { commitText(); setTool_('select') } }} style={{ left: k.x + (editing.x + (editing.type === 'note' ? 12 : 0)) * k.z, top: k.y + (editing.y + (editing.type === 'note' ? 12 : 0)) * k.z, width: (editing.w - (editing.type === 'note' ? 24 : 0)) + 2, height: editing.h, transform: `scale(${k.z})`, font: fontOf(editing), lineHeight: 1.3, color: editing.type === 'note' ? '#12303b' : editing.color === 'auto' ? undefined : editing.color }} />}
    {edit && <><div className="wb-tools" role="toolbar" aria-label="Drawing tools">{TOOLS.map(([t, n, I, key]) => <IconBtn key={t} icon={I} label={`${n} (${key})`} on={tool === t} onClick={() => setTool(t)} />)}<IconBtn icon={ImagePlus} label="Image" onClick={() => file.current!.click()} /></div>
      <div className="wb-opts" onMouseDown={e => { if (editing && !(e.target as HTMLElement).closest('select,input')) e.preventDefault() }}>
        {notey ? <Swatches value={cur?.fill ?? noteCol} colors={NOTE} onPick={v => { setNoteCol(v); change({ fill: v }) }} /> : (texty || liney) && <Swatches value={cur?.color ?? color} colors={INK} onPick={v => { setColor(v); change(cur?.fill && cur.type !== 'note' ? { color: v, fill: v } : { color: v }) }} />}
        {texty && <><select aria-label="Font" value={cur?.font ?? font} onChange={e => { setFont(e.target.value); change({ font: e.target.value }) }}>{FONTS.map(([n, f]) => <option key={f} value={f}>{n}</option>)}</select><select aria-label="Font size" value={Math.round(cur?.fs ?? fs)} onChange={e => { setFs(+e.target.value); change({ fs: +e.target.value }) }}>{[...new Set([12, 16, 20, 24, 28, 36, 48, 64, 96, 144, Math.round(cur?.fs ?? fs)])].sort((a, b) => a - b).map(n => <option key={n}>{n}</option>)}</select><IconBtn icon={Bold} size={18} label="Bold" on={cur?.bold ?? bold} onClick={() => { const v = !(cur?.bold ?? bold); setBold(v); change({ bold: v }) }} /><IconBtn icon={Italic} size={18} label="Italic" on={cur?.italic ?? italic} onClick={() => { const v = !(cur?.italic ?? italic); setItalic(v); change({ italic: v }) }} /></>}
        {liney && <Pop label="Thickness" button={<span className="thick"><i style={{ height: Math.min(14, cur?.size ?? size) }} /></span>}>{() => <label className="slider">Thickness<input type="range" min={1} max={40} value={cur?.size ?? size} onChange={e => { setSize(+e.target.value); change({ size: +e.target.value }) }} /></label>}</Pop>}
        {shapy && <button className={`text ${(cur ? cur.fill : filled) ? 'on' : ''}`} aria-pressed={!!(cur ? cur.fill : filled)} onClick={() => { const v = !(cur ? cur.fill : filled); setFilled(v); if (chosen.length) put(chosen.map(s => { const n = { ...s }; if (['rect', 'ellipse', 'diamond'].includes(s.type)) { if (v) n.fill = s.color; else delete n.fill } return n })) }}>Fill</button>}
        {chosen.length > 0 && <><hr /><IconBtn icon={Copy} size={18} label="Duplicate" onClick={() => copyShapes(chosen)} /><IconBtn icon={ArrowUpToLine} size={18} label="Bring to front" onClick={() => order(true)} /><IconBtn icon={ArrowDownToLine} size={18} label="Send to back" onClick={() => order(false)} /><IconBtn icon={Trash2} size={18} label="Delete" onClick={() => del(sel)} /></>}
        {tool === 'eraser' && <button className="text" onClick={async () => { if (sorted.current.length && await confirmDo('Clear the whole board?', 'Everything on it goes away for the whole team. You can undo right after.', 'Clear board')) del([...map.keys()]) }}>Clear board</button>}</div></>}
    <div className="wb-view">{edit && <><IconBtn icon={Undo2} label="Undo" disabled={!undo.undoStack.length} onClick={() => undo.undo()} /><IconBtn icon={Redo2} label="Redo" disabled={!undo.redoStack.length} onClick={() => undo.redo()} /></>}<span className="wide-only row"><IconBtn icon={Minus} label="Zoom out" onClick={() => zoomAt(1 / 1.25)} /></span><button className="text" title="Back to 100%" onClick={() => zoomAt(1 / cam.current.z)}>{zoomPct}%</button><span className="wide-only row"><IconBtn icon={Plus} label="Zoom in" onClick={() => zoomAt(1.25)} /></span><IconBtn icon={Maximize} size={18} label="Fit everything" onClick={fit} /></div>
    <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => { addImages([...e.target.files!]); e.target.value = '' }} /></div>
}
