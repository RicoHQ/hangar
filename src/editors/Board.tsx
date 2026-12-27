import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as Y from 'yjs'
import { Bold, BringToFront, Copy, Download, Eraser, Fullscreen, Hand, ImagePlus, Italic, Keyboard, Lasso, Layers as LayersIcon, Maximize, Minus, MousePointer2, PaintBucket, Paintbrush, Pipette, Plus, Redo2, SendToBack, Shapes, SlidersHorizontal, Spline, StickyNote, Trash2, Type, Underline, Undo2 } from 'lucide-react'
import { putFile, saveBlob, store, type Item } from '../lib'
import { Btn, confirmDo, IconBtn, Modal, oops, Pop, Problem, Spinner, Swatches, toast, useMenu, useTheme } from '../ui'
import { useApp } from '../App'
import { useProject } from '../pages/Project'
import { useCollab, type Collab } from '../collab'
import { FONTS, Presence } from './Doc'
import { BASE, bounds, box, fit, flip, hit, inside, isLine, isSolid, isStroke, isText, meets, mid, mirror, pathDist, recognise, samples, settle, spread, toLocal, turn, flood, type Box, type Cut, type Layer, type Shape, type Sym } from '../board/model'
import { BRUSHES, canvas, hardOf } from '../board/brushes'
import { fontOf, Renderer, SHAPES, textHeight, type Cam } from '../board/render'
import { chip, ColorPicker, used } from '../board/Color'
import { BrushPick, LayersPanel, ObjectPanel, PanelShell, Slide, type LayerOps, type ObjOps } from '../board/Panels'

type Pt = [number, number]
type Tool = 'select' | 'lasso' | 'hand' | 'brush' | 'eraser' | 'fill' | 'pick' | 'shape' | 'poly' | 'text' | 'note'
const TOOLS: [Tool, string, any, string][] = [['select', 'Select', MousePointer2, 'V'], ['lasso', 'Lasso select', Lasso, 'S'], ['hand', 'Move around', Hand, 'H'], ['brush', 'Brush', Paintbrush, 'B'], ['eraser', 'Eraser', Eraser, 'E'], ['fill', 'Fill', PaintBucket, 'G'], ['pick', 'Pick a color', Pipette, 'I'], ['shape', 'Shapes', Shapes, 'U'], ['poly', 'Curve and polygon', Spline, 'P'], ['text', 'Text', Type, 'T'], ['note', 'Sticky note', StickyNote, 'N']]
const NOTE = ['#ffe27a', '#ffc9a8', '#ffc2d6', '#bfe8c9', '#b9e3ee', '#e0d0fb']
const DEF = { brush: 'pen', sizes: {} as Record<string, number>, ops: {} as Record<string, number>, hards: {} as Record<string, number>, eHard: 1, eSoft: 0, smooth: 20, eMode: 'pixel' as 'pixel' | 'soft' | 'object', eSize: 28, eOp: 1, eAll: false, color: 'auto', color2: '#ffc629', shape: 'rect', sw: 4, style: '' as '' | 'dash' | 'dot', fill: 'none' as 'none' | 'solid' | 'linear' | 'radial', line: true, sop: 1, note: NOTE[0], font: 'Figtree Variable', fs: 28, bold: false, italic: false, under: false, align: '' as '' | 'left' | 'center' | 'right', tol: 20, curvy: true, grid: 'dots' as 'dots' | 'lines' | 'iso' | 'none', snap: false, guides: true, pressure: 'normal' as 'soft' | 'normal' | 'firm' | 'off', finger: 'auto' as 'auto' | 'draw' | 'move', penBtn: 'eraser' as Tool, tidy: true }
type Settings = typeof DEF
const KEYS: [string, string][] = [['B  E  G  I', 'Brush, eraser, fill, pick a color'], ['V  S  H', 'Select, lasso, move around'], ['U  P  T  N', 'Shapes, curve, text, note'], ['[  and  ]', 'Smaller or bigger brush'], ['Shift [  and  ]', 'Softer or harder brush'], ['1 to 9, 0', 'Opacity 10% to 90%, 100%'], ['X', 'Swap the two colors'], ['Alt', 'Pick a color while drawing'], ['Shift', 'Straight line, even sides, 15° turns'], ['Hold still', 'Turns a rough shape into a clean one'], ['Ctrl Z, Ctrl Shift Z', 'Undo, redo'], ['Ctrl C, X, V, D', 'Copy, cut, paste, duplicate'], ['Ctrl G, Ctrl Shift G', 'Group, ungroup'], ['Ctrl ], Ctrl [', 'Forward, backward'], ['Space, middle button', 'Drag to move around'], ['Two fingers', 'Move and zoom. Tap to undo'], ['Three fingers', 'Tap to redo'], ['Tab', 'Hide or show the tools']]

export default function BoardPage({ item, bar }: { item: Item; bar: HTMLElement }) {
  const { me } = useApp(), { canEdit } = useProject(), edit = canEdit && !item.trashed_at, c = useCollab(item.id, me, edit)
  if (c?.error) return <Problem text={c.error} />
  if (!c?.ready) return <Spinner label="Opening whiteboard" />
  return <><Presence c={c} bar={bar} canEdit={canEdit} /><Canvas c={c} item={item} bar={bar} edit={edit} /></>
}
type Drag = { kind: 'pan' | 'brush' | 'erase' | 'wipe' | 'shape' | 'move' | 'size' | 'rot' | 'end' | 'marquee' | 'lasso' | 'pick'; x: number; y: number; cx: number; cy: number; cam: Cam; from: Shape[]; h?: string; moved?: boolean; stroke?: Shape; q?: Pt; last?: Pt; clean?: Shape; path?: number[][]; lines?: [number[], number[]]; pen?: boolean; back?: Tool; shift?: boolean }
const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114) / 255 }

function Canvas({ c, item, bar, edit }: { c: Collab; item: Item; bar: HTMLElement; edit: boolean }) {
  const { dark } = useTheme(), { open: openMenu, menu } = useMenu(), cv = useRef<HTMLCanvasElement>(null), wrapEl = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null)
  const map = useMemo(() => c.doc.getMap<Shape>('shapes'), [c]), lmap = useMemo(() => c.doc.getMap<Layer>('layers'), [c]), meta = useMemo(() => c.doc.getMap<any>('meta'), [c])
  const undo = useMemo(() => new Y.UndoManager([map, lmap, meta], { captureTimeout: 0, trackedOrigins: new Set(['me']) }), [map])
  const [S, setS] = useState<Settings>(() => { try { return { ...DEF, ...JSON.parse(store.get('board') ?? '{}') } } catch { return DEF } }), save = (v: Partial<Settings>) => setS(o => { const n = { ...o, ...v }; store.set('board', JSON.stringify(n)); return n })
  const [tool, setTool_] = useState<Tool>(edit ? 'brush' : 'hand'), [sel, setSel] = useState<Set<string>>(new Set()), [editing, setEditing] = useState<Shape | null>(null), [active, setActive] = useState('base'), [, tick] = useState(0), [zoomPct, setZoomPct] = useState(100), [panel, setPanel] = useState(() => edit && innerWidth > 1100 && store.get('board-panel') !== '0'), [tab, setTab] = useState('layers'), [sym, setSym] = useState<Sym>('off'), [focus, setFocus] = useState(false), [help, setHelp] = useState(false), [penSeen, setPenSeen] = useState(store.get('pen') === '1')
  const cam = useRef<Cam>({ x: 0, y: 0, z: 1 }), live = useRef(new Map<string, Shape>()), rub = useRef<{ cuts: Cut[]; layers: Set<string> } | null>(null), gone = useRef(new Set<string>()), drag = useRef<Drag | null>(null), pts = useRef(new Map<number, Pt>()), mar = useRef<number[] | null>(null), guides = useRef<number[][]>([]), polyPts = useRef<Pt[]>([]), hover = useRef<Pt>([0, 0]), symAt = useRef<Pt>([0, 0]), raf = useRef(0), space = useRef(false), tap = useRef({ t: 0, x: 0, y: 0 }), gest = useRef({ t: 0, max: 0, moved: false }), penAt = useRef(0), hold = useRef<any>(0), spin = useRef(0)
  const all = useRef<Shape[]>([]), by = useRef(new Map<string, Shape[]>()), vers = useRef(new Map<string, number>()), layers = useRef<Layer[]>([BASE]), moving = useRef(false), idle = useRef<any>(0), comp = useRef<{ c: HTMLCanvasElement; cam: Cam | null; cost: number; part?: boolean }>({ c: canvas(1, 1), cam: null, cost: 0 })
  const R = useMemo(() => new Renderer(() => draw()), []) // eslint-disable-line
  const layerOf = (s: Shape) => s.layer && layers.current.some(l => l.id === s.layer) ? s.layer : layers.current[0].id
  const refresh = () => {
    layers.current = lmap.size ? [...lmap.values()].sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1)) : [BASE]
    all.current = [...map.values()].sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1)); const n = new Map<string, Shape[]>(layers.current.map(l => [l.id, []])); for (const s of all.current) n.get(layerOf(s))!.push(s)
    for (const [k, l] of n) { const o = by.current.get(k); if (!o || o.length !== l.length || o.some((s, i) => s !== l[i])) vers.current.set(k, (vers.current.get(k) ?? 0) + 1) } by.current = n
  }
  const act = layers.current.find(l => l.id === active) ?? layers.current.at(-1)!, usable = (s: Shape) => { const l = layers.current.find(q => q.id === layerOf(s))!; return !l.hidden && !l.locked && !s.locked }
  const bg: string = meta.get('bg') ?? 'auto', paper = bg === 'auto' ? (dark ? '#18313b' : '#ffffff') : bg, ink = bg === 'auto' ? (dark ? '#e4eff1' : '#12303b') : lum(bg) > .5 ? '#12303b' : '#e4eff1'
  const chosen = all.current.filter(s => sel.has(s.id)).map(s => live.current.get(s.id) ?? s)
  const st = useRef({ sel, editing, S, sym, tool, paper, ink, act, focus }); st.current = { sel, editing, S, sym, tool, paper, ink, act, focus }

  // ---- drawing the screen ----
  const HX: Record<string, [number, number]> = { nw: [0, 0], n: [.5, 0], ne: [1, 0], e: [1, .5], se: [1, 1], s: [.5, 1], sw: [0, 1], w: [0, .5] }
  const frame = (l: Shape[]) => {
    const z = cam.current.z, p = 6 / z
    if (l.length === 1 && isLine(l[0])) { const s = l[0], m = mid(s), e = (x: number, y: number) => s.rot ? turn(x, y, m[0], m[1], s.rot) : [x, y]; return { corners: null, hs: [['a', ...e(s.x, s.y)], ['b', ...e(s.x + s.w, s.y + s.h)]] as [string, number, number][], rot: null } }
    const one = l.length === 1 ? l[0] : null, b = one ? box(one) : bounds(l), a = one?.rot ?? 0, m = mid(b), at = (u: number, v: number) => turn(b.x - p + (b.w + p * 2) * u, b.y - p + (b.h + p * 2) * v, m[0], m[1], a)
    const ks = !one ? ['nw', 'ne', 'se', 'sw'] : one.type === 'text' ? ['nw', 'ne', 'se', 'sw', 'e', 'w'] : Object.keys(HX)
    return { corners: [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => at(u, v)), hs: ks.map(k => [k, ...at(...HX[k])] as [string, number, number]), rot: turn(m[0], b.y - p - 26 / z, m[0], m[1], a) }
  }
  const render = () => {
    const el = cv.current; if (!el) return
    const { sel, editing, S, sym, tool, paper, ink } = st.current, d = Math.min(devicePixelRatio || 1, 2), W = Math.round(el.clientWidth * d), H = Math.round(el.clientHeight * d), k = cam.current, g = el.getContext('2d')!, o = comp.current; if (!W || !H) return
    // The picture reaches well past the screen, so moving shows what is already there. It is drawn again only when the view leaves it.
    const n = layers.current.length, f = n < 4 ? .3 : n < 9 ? .18 : .1, X = Math.round(W * f), Y = Math.round(H * f), CW = W + 2 * X, CH = H + 2 * Y
    if (el.width !== W || el.height !== H) { el.width = W; el.height = H; o.cam = null } if (o.c.width !== CW || o.c.height !== CH) { o.c.width = CW; o.c.height = CH; o.cam = null }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.setLineDash([]) // never inherit a dashed or faded state from the last frame
    const fill = (k: Cam, all: boolean) => {
      const t0 = performance.now(), q = o.c.getContext('2d')!, only = { x: X, y: Y, w: W, h: H }; q.save(); q.setTransform(1, 0, 0, 1, 0, 0); if (!all) { q.beginPath(); q.rect(X, Y, W, H); q.clip() } q.globalAlpha = 1; q.globalCompositeOperation = 'source-over'; q.fillStyle = paper; q.fillRect(0, 0, CW, CH); const at = { x: k.x + X / d, y: k.y + Y / d, z: k.z }; grid(q, CW, CH, d, S.grid, ink, at)
      const m = new Map<string, { add?: Shape[]; erase?: Cut[] }>(), hide = new Set([...live.current.keys(), ...gone.current, ...(editing ? [editing.id] : [])])
      for (const s of live.current.values()) { const id = layerOf(s), e = m.get(id) ?? {}; (e.add ??= []).push(s); m.set(id, e) }
      if (editing?.type === 'note') { const id = layerOf(editing), e = m.get(id) ?? {}; (e.add ??= []).push({ ...editing, text: '' }); m.set(id, e) }
      if (rub.current) for (const id of rub.current.layers) m.set(id, { ...m.get(id), erase: rub.current.cuts })
      R.compose(q, CW, CH, { x: at.x * d, y: at.y * d, z: k.z * d }, layers.current, l => { const a = by.current.get(l.id) ?? []; return hide.size && a.some(s => hide.has(s.id)) ? a.filter(s => !hide.has(s.id)) : a }, ink, m, '', all ? undefined : only)
      q.restore(); o.cam = { ...k }; o.part = !all; if (!live.current.size && !rub.current) o.cost = Math.max(performance.now() - t0, o.cost * .8)
    }
    if (moving.current && o.cam && o.cost > 9) {
      if (o.part) fill(o.cam, true) // the parts past the edge were skipped while nothing moved
      const place = () => { const r = k.z / o.cam!.z; return [(k.x - o.cam!.x * r) * d - X * r, (k.y - o.cam!.y * r) * d - Y * r, CW * r, CH * r] }; let q = place()
      if (q[0] > 0 || q[1] > 0 || q[0] + q[2] < W || q[1] + q[3] < H) { fill(k, true); q = place() } g.drawImage(o.c, q[0], q[1], q[2], q[3])
    } else { fill(k, false); g.drawImage(o.c, X, Y, W, H, 0, 0, W, H) }
    // tools on top of the picture
    g.save(); g.setTransform(d * k.z, 0, 0, d * k.z, d * k.x, d * k.y); const css = getComputedStyle(document.documentElement), fc = css.getPropertyValue('--focus'), px = 1 / k.z; g.strokeStyle = fc; g.lineWidth = 1.5 * px
    const vx = -k.x * px, vy = -k.y * px, vw = W / d * px, vh = H / d * px, dash = (a: number[], f: () => void) => { g.save(); g.setLineDash(a.map(n => n * px)); f(); g.restore() }, line = (p: number[][], close = false) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); if (close) g.closePath(); g.stroke() }, knob = (x: number, y: number) => { g.beginPath(); g.arc(x, y, 5.5 * px, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke() }
    if (sym !== 'off') { const [x, y] = symAt.current, n = sym === 'r6' ? 6 : sym === 'r8' ? 8 : 0; g.globalAlpha = .6; dash([7, 5], () => { if (sym === 'v' || sym === 'quad') line([[x, vy], [x, vy + vh]]); if (sym === 'h' || sym === 'quad') line([[vx, y], [vx + vw, y]]); for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n - Math.PI / 2; line([[x, y], [x + Math.cos(a) * vw, y + Math.sin(a) * vw]]) } }); g.globalAlpha = 1 }
    const pickd = all.current.filter(s => sel.has(s.id)).map(s => live.current.get(s.id) ?? s)
    if (pickd.length && !editing && (tool === 'select' || tool === 'lasso')) { const f = frame(pickd); if (f.corners) line(f.corners, true); if (drag.current?.kind !== 'move') { if (f.rot && f.corners) { line([[(f.corners[0][0] + f.corners[1][0]) / 2, (f.corners[0][1] + f.corners[1][1]) / 2], f.rot]); knob(f.rot[0], f.rot[1]) } for (const [, x, y] of f.hs) knob(x, y) } }
    g.strokeStyle = '#e5358a'; for (const l of guides.current) line([[l[0], l[1]], [l[2], l[3]]]); g.strokeStyle = fc
    if (mar.current) { const [x, y, x2, y2] = mar.current; dash([5, 4], () => g.strokeRect(Math.min(x, x2), Math.min(y, y2), Math.abs(x2 - x), Math.abs(y2 - y))) }
    const dr = drag.current; if (dr?.kind === 'lasso' && dr.path) dash([5, 4], () => line(dr.path!, true))
    if (polyPts.current.length) { dash([5, 4], () => line([polyPts.current.at(-1)!, hover.current])); for (const [x, y] of polyPts.current) knob(x, y) }
    if (dr?.moved && (dr.kind === 'shape' || dr.kind === 'size' || dr.kind === 'rot')) { const s = [...live.current.values()][0]; if (s) { const t = dr.kind === 'rot' ? `${Math.round((s.rot ?? 0) * 180 / Math.PI) % 360}°` : isLine(s) ? `${Math.round(Math.hypot(s.w, s.h))}` : `${Math.round(Math.abs(s.w))} × ${Math.round(Math.abs(s.h))}`, b = bounds([...live.current.values()]); g.font = `600 ${12 * px}px "Figtree Variable",sans-serif`; const w = g.measureText(t).width + 14 * px, x = b.x + b.w / 2 - w / 2, y = b.y + b.h + 14 * px; g.fillStyle = fc; g.beginPath(); g.roundRect(x, y, w, 22 * px, 5 * px); g.fill(); g.fillStyle = dark ? '#0f2229' : '#fff'; g.textBaseline = 'middle'; g.fillText(t, x + 7 * px, y + 11.5 * px) } }
    g.restore()
  }
  const grid = (q: CanvasRenderingContext2D, W: number, H: number, d: number, kind: string, ink: string, k: Cam) => {
    if (kind === 'none') return
    let u = 20 * k.z * d; while (u < 14 * d) u *= 2; while (u > 56 * d) u /= 2; const ox = ((k.x * d % u) + u) % u, oy = ((k.y * d % u) + u) % u
    q.save(); q.globalAlpha = kind === 'dots' ? .2 : .1; q.fillStyle = q.strokeStyle = ink; q.lineWidth = d
    if (kind === 'dots') { const r = 1.5 * d; for (let x = ox; x < W; x += u) for (let y = oy; y < H; y += u) q.fillRect(x - r / 2, y - r / 2, r, r) }
    else if (kind === 'lines') { q.beginPath(); for (let x = ox; x < W; x += u) { q.moveTo(x, 0); q.lineTo(x, H) } for (let y = oy; y < H; y += u) { q.moveTo(0, y); q.lineTo(W, y) } q.stroke() }
    else { const s = u * 2, t = Math.tan(Math.PI / 6), h = s * t, x0 = k.x * d, y0 = k.y * d; q.beginPath(); for (let x = ((x0 % s) + s) % s; x < W; x += s) { q.moveTo(x, 0); q.lineTo(x, H) } for (const m of [t, -t]) { const at = y0 - m * x0, lo = Math.min(0, -m * W), hi = Math.max(H, H - m * W); for (let b = at + Math.ceil((lo - at) / (h * 2)) * h * 2; b < hi; b += h * 2) { q.moveTo(0, b); q.lineTo(W, b + m * W) } } q.stroke() }
    q.restore()
  }
  const draw = () => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(render) }
  const moved = () => { setZoomPct(Math.round(cam.current.z * 100)); moving.current = true; clearTimeout(idle.current); idle.current = setTimeout(() => { moving.current = false; draw() }, 120); draw() }
  useEffect(draw)
  useEffect(() => {
    refresh(); setActive(layers.current.at(-1)!.id); const f = () => { refresh(); setSel(s => [...s].every(i => map.has(i)) ? s : new Set([...s].filter(i => map.has(i)))); tick(n => n + 1) }
    map.observe(f); lmap.observe(f); meta.observe(f); undo.on('stack-item-added', f); undo.on('stack-item-popped', f); const ro = new ResizeObserver(draw); ro.observe(wrapEl.current!); if (all.current.length) fitView(); document.fonts?.ready.then(() => { R.ver++; draw() })
    const el = cv.current!, stop = (e: TouchEvent) => e.preventDefault(); el.addEventListener('touchstart', stop, { passive: false }); el.addEventListener('touchmove', stop, { passive: false }) // keeps iPad Scribble and long-press menus off the canvas
    return () => { map.unobserve(f); lmap.unobserve(f); meta.unobserve(f); ro.disconnect(); undo.destroy(); cancelAnimationFrame(raf.current); clearTimeout(idle.current); clearTimeout(hold.current); el.removeEventListener('touchstart', stop); el.removeEventListener('touchmove', stop) }
  }, [map])

  // ---- changes ----
  const tx = (f: () => void) => c.doc.transact(f, 'me'), put = (l: Shape[]) => tx(() => l.forEach(s => map.set(s.id, s))), del = (ids: Iterable<string>) => { const l = [...ids]; tx(() => l.forEach(i => map.delete(i))) }
  const topZ = () => (all.current.at(-1)?.z ?? 0) + 1, uid = () => crypto.randomUUID()
  const world = (e: { clientX: number; clientY: number }): Pt => { const r = cv.current!.getBoundingClientRect(), k = cam.current; return [(e.clientX - r.left - k.x) / k.z, (e.clientY - r.top - k.y) / k.z] }
  const centre = (): Pt => { const el = cv.current!, k = cam.current; return [(el.clientWidth / 2 - k.x) / k.z, (el.clientHeight / 2 - k.y) / k.z] }
  const zoomAt = (f: number, cx = cv.current!.clientWidth / 2, cy = cv.current!.clientHeight / 2) => { const k = cam.current, z = Math.max(.05, Math.min(32, k.z * f)), r = z / k.z; cam.current = { z, x: cx - (cx - k.x) * r, y: cy - (cy - k.y) * r }; moved() }
  const seen = () => all.current.filter(s => !layers.current.find(l => l.id === layerOf(s))!.hidden)
  const fitView = () => { const el = cv.current!, l = seen(); if (!l.length) cam.current = { x: 0, y: 0, z: 1 }; else { const b = bounds(l, true), z = Math.max(.05, Math.min(1.5, (el.clientWidth - (el.clientWidth > 700 ? 170 : 40)) / b.w, (el.clientHeight - 170) / b.h)); cam.current = { z, x: el.clientWidth / 2 - (b.x + b.w / 2) * z, y: el.clientHeight / 2 - (b.y + b.h / 2) * z } } moved() }
  const setTool = (t: Tool) => { commitText(); if (t !== 'poly') finishPoly(false); setTool_(t); if (t !== 'select' && t !== 'lasso' && t !== 'hand') setSel(new Set()) }
  const step = (n: number) => S.snap ? Math.round(n / 20) * 20 : n
  const bSize = S.sizes[S.brush] ?? BRUSHES.find(b => b.id === S.brush)!.size, bOp = S.ops[S.brush] ?? BRUSHES.find(b => b.id === S.brush)!.op, bBase = hardOf(S.brush), bHard = bBase === null ? null : S.hards[S.brush] ?? bBase, eHard = S.eMode === 'soft' ? S.eSoft : S.eHard
  const looks = (): Partial<Shape> => ({ layer: act.id, color: S.color, size: S.sw, ...(S.sop < 1 ? { opacity: S.sop } : {}), ...(S.style ? { style: S.style } : {}) }), fills = (): Partial<Shape> => S.fill === 'none' ? {} : { fill: S.color2, fillA: 1, ...(S.fill !== 'solid' ? { grad: S.fill, fill2: S.color } : {}), ...(S.line ? {} : { noStroke: true }) }
  const blocked = () => { if (act.locked) { toast(`${act.name} is locked. Unlock it in the Layers panel to draw on it.`); return true } if (act.hidden) { toast(`${act.name} is hidden. Show it in the Layers panel to draw on it.`); return true } return false }
  const withGroup = (l: Shape[]) => { const g = new Set(l.map(s => s.group).filter(Boolean)); return new Set([...l, ...(g.size ? all.current.filter(s => s.group && g.has(s.group) && usable(s)) : [])].map(s => s.id)) }
  const stacked = () => layers.current.flatMap(l => l.hidden ? [] : by.current.get(l.id) ?? []), pickAt = (x: number, y: number, locked = false) => stacked().reverse().find(s => (locked || usable(s)) && hit(s, x, y, 7 / cam.current.z))

  // ---- text ----
  const ed = useRef<Shape | null>(null)
  const startText = (s: Shape) => { ed.current = s; setEditing(s); setSel(new Set()) }
  const commitText = () => { const s = ed.current; if (!s) return; ed.current = null; setEditing(null); if (!s.text?.trim() && s.type === 'text') { if (map.has(s.id)) del([s.id]) } else if (JSON.stringify(map.get(s.id)) !== JSON.stringify(s)) put([s]) }
  const changeText = (v: Partial<Shape>) => { const s = { ...ed.current!, ...v }; s.h = Math.max(s.type === 'note' ? 160 : 0, textHeight(s)); ed.current = s; setEditing(s) }
  useEffect(() => () => commitText(), []) // eslint-disable-line

  // ---- curve and polygon ----
  const polyShape = (closed: boolean): Shape => { const p = polyPts.current; return settle({ id: 'poly', z: topZ(), type: 'path', x: 0, y: 0, w: 0, h: 0, ...looks(), ...(closed ? fills() : {}), pts: p.map(q => [...q]), closed, smooth: S.curvy } as Shape) }
  const polyLive = () => { live.current.clear(); if (polyPts.current.length > 1) { const s = polyShape(false); live.current.set(s.id, s) } draw() }
  const finishPoly = (keep: boolean, closed = false) => { if (!polyPts.current.length) return; const s = polyPts.current.length > 1 ? { ...polyShape(closed), id: uid() } : null; polyPts.current = []; live.current.clear(); if (keep && s) { put([s, ...symmetric(s)]); used(S.color) } draw() }

  // ---- symmetry ----
  const symmetric = (s: Shape) => mirror(s, sym, ...symAt.current).map(q => ({ ...q, id: uid(), z: s.z }))
  const symPath = (p: number[][]): number[][][] => { const [cx, cy] = symAt.current, m = (f: (x: number, y: number) => number[]) => p.map(q => [...f(q[0], q[1]), ...q.slice(2)]), X = (x: number, y: number) => [2 * cx - x, y], Y_ = (x: number, y: number) => [x, 2 * cy - y]; return sym === 'off' ? [p] : sym === 'v' ? [p, m(X)] : sym === 'h' ? [p, m(Y_)] : sym === 'quad' ? [p, m(X), m(Y_), m((x, y) => [2 * cx - x, 2 * cy - y])] : Array.from({ length: sym === 'r6' ? 6 : 8 }, (_, i, n = sym === 'r6' ? 6 : 8) => m((x, y) => turn(x, y, cx, cy, i * Math.PI * 2 / n))) }

  // ---- pens ----
  const sense = (e: PointerEvent) => {
    if (e.pointerType !== 'pen' || S.pressure === 'off') return null
    const pr = Math.max(.02, Math.pow(e.pressure || .02, S.pressure === 'soft' ? .6 : S.pressure === 'firm' ? 1.6 : 1)); let alt = (e as any).altitudeAngle, az = (e as any).azimuthAngle
    if (alt === undefined) { const tx_ = Math.tan(e.tiltX * Math.PI / 180), ty = Math.tan(e.tiltY * Math.PI / 180); alt = Math.atan(1 / Math.max(1e-6, Math.hypot(tx_, ty))); az = Math.atan2(ty, tx_) }
    const tilt = Math.max(0, Math.min(1, 1 - alt / (Math.PI / 2))); return { pr, tilt, az }
  }
  const penPt = (e: PointerEvent, x: number, y: number): number[] => { const n = sense(e); if (!n) return [x, y]; if (S.brush === 'calligraphy') return [x, y, n.pr, n.tilt > .15 ? n.az + Math.PI / 2 : -.7]; return S.brush === 'pencil' ? [x, y, n.pr, n.tilt] : [x, y, n.pr] }
  const cell = Math.max(1, Math.round(bSize)), snapPx = ([x, y]: Pt): Pt => S.brush === 'pixel' ? [Math.round(x / cell) * cell, Math.round(y / cell) * cell] : [x, y]

  // ---- erasing ----
  const eraseCuts = (path: number[][]): Cut[] => symPath(path).map(p => ({ pts: p, size: S.eSize, ...(S.eMode === 'soft' ? { soft: true, ...(S.eSoft > 0 ? { hard: S.eSoft } : {}) } : S.eHard < 1 ? { hard: S.eHard } : {}), ...(S.eOp < 1 ? { op: S.eOp } : {}) }))
  const wipe = (x: number, y: number) => { const t = Math.max(8 / cam.current.z, 0); for (const s of stacked()) if (usable(s) && (S.eAll || layerOf(s) === act.id) && hit(s, x, y, t)) for (const id of withGroup([s])) gone.current.add(id) }
  const applyCuts = (cuts: Cut[], on: Set<string>) => {
    const out: Shape[] = [], dead: string[] = []
    for (const s of all.current) {
      if (!on.has(layerOf(s)) || s.locked) continue
      const b = box(s), add: Cut[] = []
      for (const k of cuts) {
        const m = spread(s) + k.size / 2 + 2, near = (p: number[]) => p[0] > b.x - s.x - m && p[1] > b.y - s.y - m && p[0] < b.x - s.x + b.w + m && p[1] < b.y - s.y + b.h + m, l = k.pts.map(p => { const [x, y] = toLocal(s, p[0], p[1]); return [Math.round((x - s.x) * 10) / 10, Math.round((y - s.y) * 10) / 10, ...p.slice(2)] })
        const reach = (p: number[]) => isStroke(s) ? pathDist(p[0], p[1], s.pts!) <= k.size / 2 + s.size * (s.brush === 'pen' || !s.brush ? .55 : 1) : isLine(s) ? pathDist(p[0], p[1], [[0, 0], [s.w, s.h]]) <= k.size / 2 + s.size + 6 : true
        let run: number[][] = [], touch = false; const flush = () => { if (run.length && touch) add.push({ ...k, pts: run }); run = []; touch = false }
        l.forEach((p, i) => { const n = near(p) || (i + 1 < l.length && near(l[i + 1])) || (i > 0 && near(l[i - 1])) || (l.length < 8); if (n) { run.push(p); touch ||= near(p) && reach(p) } else flush() }); flush()
      }
      if (!add.length) continue
      const cutsNow = [...(s.cuts ?? []), ...add], hard = cutsNow.filter(k => !k.soft && (k.op ?? 1) > .95 && (k.hard ?? 1) >= .5), r = isStroke(s) || isLine(s) ? s.size * .5 : 0
      const spots = isStroke(s) ? s.pts! : isLine(s) ? Array.from({ length: 21 }, (_, i) => [s.w * i / 20, s.h * i / 20]) : Array.from({ length: 81 }, (_, i) => [s.w * (i % 9) / 8, s.h * Math.floor(i / 9) / 8])
      if (hard.length && spots.every(p => hard.some(k => pathDist(p[0], p[1], k.pts) + r <= k.size / 2 * (k.hard ?? 1)))) dead.push(s.id); else out.push({ ...s, cuts: cutsNow })
    }
    if (out.length || dead.length) tx(() => { out.forEach(s => map.set(s.id, s)); dead.forEach(i => map.delete(i)) }); else if (!S.eAll && layers.current.length > 1 && all.current.some(s => layerOf(s) !== act.id && usable(s) && cuts.some(k => k.pts.some(p => hit(s, p[0], p[1], k.size / 2))))) toast(`The eraser works on ${act.name}. Turn on "All layers" or pick another layer.`)
  }

  // ---- fill ----
  const fillAt = (x: number, y: number) => {
    const top = pickAt(x, y); used(S.color)
    if (top && (top.loops || (isSolid(top) && top.fill && (top.fillA ?? .25) === 1))) return put([{ ...top, fill: S.color, grad: undefined, fill2: undefined }])
    const el = cv.current!, k = cam.current, view: Box = { x: -k.x / k.z, y: -k.y / k.z, w: el.clientWidth / k.z, h: el.clientHeight / k.z }, l = seen(); let res: number[][][] | null = null, area = view, sc = 1
    if (l.length) { const b = bounds(l, true), whole = { x: b.x - 12, y: b.y - 12, w: b.w + 24, h: b.h + 24 }; for (const a of [view, whole]) { if (x <= a.x || y <= a.y || x >= a.x + a.w || y >= a.y + a.h) continue; area = a; sc = Math.min(3 * k.z, 1500 / Math.max(a.w, a.h)); const p = R.picture(a, sc, layers.current, q => by.current.get(q.id) ?? [], ink, paper); res = flood(p.getContext('2d')!.getImageData(0, 0, p.width, p.height), Math.min(p.width - 1, Math.round((x - a.x) * sc)), Math.min(p.height - 1, Math.round((y - a.y) * sc)), S.tol); if (res) break } }
    if (!res) return toast('This area has a gap, so the color would spill out. Close the outline, or set the background in the Board tab.')
    const ps = res.map(o => o.map(p => [p[0] / sc + area.x, p[1] / sc + area.y])), f = ps.flat(), x1 = Math.min(...f.map(p => p[0])), y1 = Math.min(...f.map(p => p[1])), r = (n: number) => Math.round(n * 10) / 10
    put([{ id: uid(), z: topZ(), type: 'path', layer: act.id, x: x1, y: y1, w: Math.max(...f.map(p => p[0])) - x1, h: Math.max(...f.map(p => p[1])) - y1, color: S.color, size: 0, noStroke: true, fill: S.color, fillA: 1, ...(S.sop < 1 ? { opacity: S.sop } : {}), loops: ps.map(o => o.map(p => [r(p[0] - x1), r(p[1] - y1)])) }])
  }
  const colorAt = (e: { clientX: number; clientY: number }) => { const r = cv.current!.getBoundingClientRect(), d = cv.current!.width / r.width, p = comp.current.c.getContext('2d')!.getImageData(Math.max(0, Math.round((e.clientX - r.left) * d)), Math.max(0, Math.round((e.clientY - r.top) * d)), 1, 1).data; return '#' + [p[0], p[1], p[2]].map(n => n.toString(16).padStart(2, '0')).join('') }

  // ---- pointer ----
  const showRing = (e: React.PointerEvent | null, col?: string) => {
    const el = ring.current!; const s = tool === 'brush' ? bSize : tool === 'eraser' && S.eMode !== 'object' ? S.eSize : 0
    if (!e || !edit || e.pointerType === 'touch' || (!s && !col) || space.current) { el.style.display = 'none'; return }
    const r = cv.current!.getBoundingClientRect(), w = col ? 34 : Math.max(4, s * cam.current.z); el.style.cssText = `display:block;width:${w}px;height:${w}px;transform:translate(${e.clientX - r.left - w / 2}px,${e.clientY - r.top - w / 2}px);${col ? `background:${col};margin-top:-30px` : ''}`; const hd = col ? 1 : tool === 'eraser' ? eHard : bHard ?? 1; el.style.setProperty('--in', `${(1 - hd) * 50}%`); el.classList.toggle('soft', hd < 1 && w > 14); el.classList.toggle('sq', tool === 'brush' && S.brush === 'pixel' && !col)
  }
  const cancelDrag = () => { clearTimeout(hold.current); drag.current = null; live.current.clear(); gone.current.clear(); rub.current = null; mar.current = null; guides.current = []; if (polyPts.current.length) polyLive() }
  const down = (e: React.PointerEvent) => {
    const now = Date.now(), pen = e.pointerType === 'pen', touch = e.pointerType === 'touch'
    if (pen) { penAt.current = Infinity; if (!penSeen) { setPenSeen(true); store.set('pen', '1'); toast('Pen found. Pressure and tilt are on, and one finger now moves the board.') } if (pts.current.size) { cancelDrag(); pts.current.clear() } }
    else if (touch && now - penAt.current < 500) return // a palm resting near the pen
    try { cv.current!.setPointerCapture(e.pointerId) } catch {}
    pts.current.set(e.pointerId, [e.clientX, e.clientY]); if (pts.current.size === 1) gest.current = { t: now, max: 1, moved: false }; gest.current.max = Math.max(gest.current.max, pts.current.size)
    if (pts.current.size > 1) { cancelDrag(); return draw() }
    let t: Tool = tool; const nib = pen && (e.button === 5 || (e.buttons & 32) > 0), side = pen && !nib && (e.button === 2 || (e.buttons & 2) > 0)
    if (e.pointerType === 'mouse' && e.button === 2) return
    if (!edit || e.button === 1 || space.current) t = 'hand'; else if (nib) t = 'eraser'; else if (side) t = S.penBtn; else if (e.altKey && ['brush', 'fill', 'shape', 'poly'].includes(tool)) t = 'pick'; else if (touch && ['brush', 'eraser'].includes(tool) && (S.finger === 'move' || (S.finger === 'auto' && penSeen))) t = 'hand'
    if (ed.current) { commitText(); if (tool === 'text' || tool === 'note') { setTool_('select'); return } }
    const [x, y] = world(e), base = { x, y, cx: e.clientX, cy: e.clientY, cam: { ...cam.current }, from: [] as Shape[], pen }
    if (t === 'hand') { drag.current = { kind: 'pan', ...base }; return }
    if (t === 'pick') { drag.current = { kind: 'pick', ...base, back: tool === 'pick' ? 'brush' : tool }; const k = colorAt(e); save({ color: k }); return showRing(e, k) }
    if (['brush', 'eraser', 'shape', 'fill', 'poly', 'text', 'note'].includes(t) && !(t === 'eraser' && S.eAll) && blocked()) { pts.current.delete(e.pointerId); return }
    if (t === 'brush') {
      const [sx, sy] = snapPx([x, y]), s: Shape = { id: uid(), z: topZ(), type: 'pen', brush: S.brush, layer: act.id, x: sx, y: sy, w: 0, h: 0, color: S.color, size: S.brush === 'pixel' ? cell : bSize, ...(bOp < 1 ? { opacity: bOp } : {}), ...(bHard !== null && bHard !== bBase ? { hard: bHard } : {}), pts: [penPt(e.nativeEvent, 0, 0)], ...(sense(e.nativeEvent) ? {} : { sim: true }) }
      drag.current = { kind: 'brush', ...base, stroke: s, q: [x, y], last: [x, y] }; showLive(s); return draw()
    }
    if (t === 'eraser') {
      if (S.eMode === 'object') { drag.current = { kind: 'wipe', ...base }; wipe(x, y); return draw() }
      const n = sense(e.nativeEvent), p = [n ? [x, y, n.pr] : [x, y]]; drag.current = { kind: 'erase', ...base, path: p }; rub.current = { cuts: eraseCuts(p), layers: new Set(S.eAll ? layers.current.filter(l => !l.hidden && !l.locked).map(l => l.id) : [act.id]) }; return draw()
    }
    if (t === 'shape') { const s = { id: uid(), z: topZ(), type: S.shape, x: step(x), y: step(y), w: 0, h: 0, ...looks(), ...(S.shape === 'line' || S.shape.startsWith('arrow') ? {} : fills()), ...(S.shape === 'rect' ? { r: 0 } : {}) } as Shape; drag.current = { kind: 'shape', ...base, x: s.x, y: s.y, from: [s] }; return }
    if (t === 'text' || t === 'note' || t === 'fill' || t === 'poly') return // these act when the finger lifts
    if (t === 'lasso') { drag.current = { kind: 'lasso', ...base, path: [[x, y]] }; return }
    if (chosen.length) {
      const f = frame(chosen), r = (touch ? 20 : 10) / cam.current.z, from = chosen
      if (f.rot && Math.hypot(f.rot[0] - x, f.rot[1] - y) < r) { drag.current = { kind: 'rot', ...base, from }; return }
      const h = f.hs.find(([, a, b]) => Math.hypot(a - x, b - y) < r); if (h) { drag.current = { kind: h[0] === 'a' || h[0] === 'b' ? 'end' : 'size', ...base, from, h: h[0] }; return }
    }
    const s = pickAt(x, y); if (!s) { if (!e.shiftKey) setSel(new Set()); mar.current = [x, y, x, y]; drag.current = { kind: 'marquee', ...base }; return }
    let next = sel; const g = withGroup([s]); if (e.shiftKey) { next = new Set(sel); const on = next.has(s.id); g.forEach(i => on ? next.delete(i) : next.add(i)) } else if (!sel.has(s.id)) { next = g; setActive(layerOf(s)) }
    setSel(next); let from = all.current.filter(q => next.has(q.id))
    if (e.altKey && from.length) { let z = topZ(); from = from.map(q => ({ ...q, id: uid(), z: z++ })); setSel(new Set(from.map(q => q.id))) }
    const o = stacked().filter(q => !next.has(q.id)).slice(-150).map(q => bounds([q])); drag.current = { kind: 'move', ...base, from, lines: [o.flatMap(b => [b.x, b.x + b.w / 2, b.x + b.w]), o.flatMap(b => [b.y, b.y + b.h / 2, b.y + b.h])] }
  }
  const showLive = (s: Shape, extra?: number[][]) => { live.current.clear(); const q = extra?.length ? { ...s, pts: [...s.pts!, ...extra] } : s; const f = s.pts && isStroke(s) ? settle(q) : q; live.current.set(f.id, f); if (sym !== 'off') for (const m of symmetric(f)) live.current.set(m.id, m) }
  const move = (e: React.PointerEvent) => {
    if (e.pointerType === 'pen' && !pts.current.has(e.pointerId)) penAt.current = Date.now()
    const w0 = world(e); hover.current = w0; const d = drag.current; if (d?.kind !== 'pick') showRing(e); if (polyPts.current.length) draw()
    const was = pts.current.get(e.pointerId); if (!was) return
    if (pts.current.size >= 2) { const o = [...pts.current].find(([k]) => k !== e.pointerId)![1], r = cv.current!.getBoundingClientRect(), k = cam.current; if (Math.hypot(e.clientX - was[0], e.clientY - was[1]) > 4) gest.current.moved = true; if (!gest.current.moved) return; cam.current = { ...k, x: k.x + (e.clientX - was[0]) / 2, y: k.y + (e.clientY - was[1]) / 2 }; pts.current.set(e.pointerId, [e.clientX, e.clientY]); return zoomAt(Math.hypot(e.clientX - o[0], e.clientY - o[1]) / (Math.hypot(was[0] - o[0], was[1] - o[1]) || 1), (e.clientX + o[0]) / 2 - r.left, (e.clientY + o[1]) / 2 - r.top) }
    if (!d) return
    if (Math.hypot(e.clientX - d.cx, e.clientY - d.cy) > 3) d.moved = true
    const [x, y] = w0, z = cam.current.z; let dx = x - d.x, dy = y - d.y; const native = e.nativeEvent, evs = (native.getCoalescedEvents?.() ?? []).length ? native.getCoalescedEvents() : [native]
    if (d.kind === 'pan') { cam.current = { ...cam.current, x: d.cam.x + e.clientX - d.cx, y: d.cam.y + e.clientY - d.cy }; return moved() }
    if (d.kind === 'pick') { const k = colorAt(e); save({ color: k }); return showRing(e, k) }
    if (d.kind === 'brush') {
      const s = d.stroke!; if (d.clean) { if (Math.hypot(x - d.last![0], y - d.last![1]) * z > 14 && d.clean.type !== 'line') { const c0 = d.clean, m = mid(c0), f = Math.max(.2, Math.hypot(x - m[0], y - m[1]) / (Math.hypot(d.last![0] - m[0], d.last![1] - m[1]) || 1)), b = box(c0); showLive(fit(c0, b, { x: m[0] - b.w * f / 2, y: m[1] - b.h * f / 2, w: b.w * f, h: b.h * f })) } else if (d.clean.type === 'line') { showLive({ ...d.clean, w: x - d.clean.x, h: y - d.clean.y }) } return draw() }
      if (e.shiftKey) { let ex = dx, ey = dy; if (e.ctrlKey) { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * Math.PI / 12, l = Math.hypot(dx, dy); ex = l * Math.cos(a); ey = l * Math.sin(a) } const p0 = s.pts![0]; s.pts = [p0, [ex / 2, ey / 2, ...p0.slice(2)], [ex, ey, ...p0.slice(2)]]; d.shift = true; showLive(s); return draw() }
      if (d.shift) { d.q = [x, y] ; d.shift = false }
      const k = S.brush === 'pixel' ? 1 : 1 - Math.min(.94, S.smooth / 100 * .94)
      for (const n of evs) { const [a, b] = world(n); d.q = [d.q![0] + (a - d.q![0]) * k, d.q![1] + (b - d.q![1]) * k]; const [u, v] = snapPx(d.q), l = s.pts!.at(-1)!, p = penPt(n, u - s.x, v - s.y); if (Math.hypot(p[0] - l[0], p[1] - l[1]) > .9 / z) s.pts!.push(p) }
      if (Math.hypot(x - d.last![0], y - d.last![1]) * z > 4) { d.last = [x, y]; clearTimeout(hold.current); if (S.tidy && !['airbrush', 'spray', 'pixel'].includes(S.brush)) hold.current = setTimeout(() => { const t = recognise({ ...s, pts: [...s.pts!, [x - s.x, y - s.y, .5]] }); if (t && drag.current === d) { d.clean = t; navigator.vibrate?.(12); showLive(t); draw() } }, 650) }
      const ahead = S.smooth > 40 ? [] : (native as any).getPredictedEvents?.()?.slice(0, 2).map((n: PointerEvent) => { const [a, b] = snapPx(world(n)); return [a - s.x, b - s.y, ...s.pts!.at(-1)!.slice(2)] }) ?? []; showLive(s, S.brush === 'pixel' ? [] : ahead); return draw()
    }
    if (d.kind === 'erase') { for (const n of evs) { const [a, b] = world(n), l = d.path!.at(-1)!; if (Math.hypot(a - l[0], b - l[1]) > Math.max(1 / z, S.eSize * .06)) { const q = sense(n); d.path!.push(q ? [a, b, q.pr] : [a, b]) } } rub.current!.cuts = eraseCuts([...d.path!]); return draw() }
    if (d.kind === 'wipe') { for (const n of evs) wipe(...world(n)); return draw() }
    if (d.kind === 'marquee') { mar.current = [d.x, d.y, x, y]; return draw() }
    if (d.kind === 'lasso') { d.path!.push([x, y]); return draw() }
    if (!d.moved) return
    if (d.kind === 'shape') {
      let s = d.from[0], X = step(x) - d.x, Y_ = step(y) - d.y
      if (e.shiftKey) { if (isLine(s)) { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * Math.PI / 12, r = Math.hypot(dx, dy); X = r * Math.cos(a); Y_ = r * Math.sin(a) } else { const m = Math.max(Math.abs(X), Math.abs(Y_)); X = m * Math.sign(X || 1); Y_ = m * Math.sign(Y_ || 1) } }
      s = { ...s, x: d.x, y: d.y, w: X, h: Y_ }; if (e.altKey) s = { ...s, x: d.x - X, y: d.y - Y_, w: X * 2, h: Y_ * 2 }; showLive(isLine(s) ? s : { ...s, ...box(s) }); return draw()
    }
    if (d.kind === 'move') {
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
      const b = bounds(d.from); guides.current = []
      if (S.snap) { dx = step(b.x + dx) - b.x; dy = step(b.y + dy) - b.y }
      else if (S.guides && !e.ctrlKey && d.lines) { const near = (vals: number[], at: number[]) => { let best = 6 / z, off = 0, g: number | null = null; for (const v of vals) for (const l of at) if (Math.abs(l - v) < best) { best = Math.abs(l - v); off = l - v; g = l } return [off, g] as const }, [ox, gx] = near([b.x + dx, b.x + b.w / 2 + dx, b.x + b.w + dx], d.lines[0]), [oy, gy] = near([b.y + dy, b.y + b.h / 2 + dy, b.y + b.h + dy], d.lines[1]); dx += ox; dy += oy; const k = cam.current, el = cv.current!; if (gx !== null) guides.current.push([gx, -k.y / z, gx, (el.clientHeight - k.y) / z]); if (gy !== null) guides.current.push([-k.x / z, gy, (el.clientWidth - k.x) / z, gy]) }
      for (const s of d.from) live.current.set(s.id, { ...s, x: s.x + dx, y: s.y + dy }); return draw()
    }
    if (d.kind === 'end') { const s = d.from[0], m = mid(s), e2 = (px: number, py: number) => s.rot ? turn(px, py, m[0], m[1], s.rot) : [px, py]; let a = e2(s.x, s.y), b = e2(s.x + s.w, s.y + s.h), p = [step(x), step(y)]; const o = d.h === 'a' ? b : a; if (e.shiftKey) { const g = Math.round(Math.atan2(p[1] - o[1], p[0] - o[0]) / (Math.PI / 12)) * Math.PI / 12, l = Math.hypot(p[0] - o[0], p[1] - o[1]); p = [o[0] + l * Math.cos(g), o[1] + l * Math.sin(g)] } if (d.h === 'a') a = p; else b = p; const n: Shape = { ...s, x: a[0], y: a[1], w: b[0] - a[0], h: b[1] - a[1] }; delete n.rot; if (s.cuts) { const L = Math.hypot(s.w, s.h) || 1, f = Math.hypot(n.w, n.h) / L, t = Math.atan2(n.h, n.w) - Math.atan2(s.h, s.w); n.cuts = s.cuts.map(k => ({ ...k, pts: k.pts.map(q => [...turn(q[0] * f, q[1] * f, 0, 0, t), ...q.slice(2)]) })) } live.current.set(s.id, n); return draw() }
    if (d.kind === 'rot') { const m = mid(d.from.length === 1 ? box(d.from[0]) : bounds(d.from)); let a = Math.atan2(y - m[1], x - m[0]) - Math.atan2(d.y - m[1], d.x - m[0]); const r0 = d.from.length === 1 ? d.from[0].rot ?? 0 : 0; if (e.shiftKey) a = Math.round((a + r0) / (Math.PI / 12)) * Math.PI / 12 - r0; spin.current = a; for (const s of d.from) { const c0 = mid(s), n = turn(c0[0], c0[1], m[0], m[1], a); live.current.set(s.id, { ...s, x: s.x + n[0] - c0[0], y: s.y + n[1] - c0[1], rot: (s.rot ?? 0) + a }) } return draw() }
    if (d.kind === 'size') {
      const [u, v] = HX[d.h!], corner = u !== .5 && v !== .5
      if (d.from.length > 1) { const b = bounds(d.from), ax = b.x + b.w * (1 - u), ay = b.y + b.h * (1 - v), f = Math.max(.03, Math.max(Math.abs(x - ax) / (b.w || 1), Math.abs(y - ay) / (b.h || 1))); for (const s of d.from) { const q = box(s), m = mid(q), nx = ax + (m[0] - ax) * f, ny = ay + (m[1] - ay) * f; live.current.set(s.id, fit(s, q, { x: nx - q.w * f / 2, y: ny - q.h * f / 2, w: q.w * f, h: q.h * f }, true)) } return draw() }
      const s = d.from[0], b = box(s), m = mid(b), [lx, ly] = turn(x, y, m[0], m[1], -(s.rot ?? 0)), sx = s.rot ? lx : step(lx), sy = s.rot ? ly : step(ly); let l = b.x, t = b.y, r = b.x + b.w, o = b.y + b.h
      if (u === 0) l = Math.min(sx, r - 3); if (u === 1) r = Math.max(sx, l + 3); if (v === 0) t = Math.min(sy, o - 3); if (v === 1) o = Math.max(sy, t + 3)
      if (corner && (e.shiftKey !== (s.type === 'image' || isStroke(s) || s.type === 'text' || !!s.loops))) { const f = Math.max((r - l) / (b.w || 1), (o - t) / (b.h || 1)), w = b.w * f, h = b.h * f; if (u === 0) l = r - w; else r = l + w; if (v === 0) t = o - h; else o = t + h }
      if (e.altKey) { const ddx = (r - l - b.w), ddy = (o - t - b.h); l = b.x - ddx; r = b.x + b.w + ddx; t = b.y - ddy; o = b.y + b.h + ddy }
      let n = fit(s, b, { x: l, y: t, w: r - l, h: o - t }, corner && s.type === 'text'); if (isText(s)) { n.w = Math.max(30, n.w); const h = textHeight(n); n.h = Math.max(s.type === 'note' ? n.h : 0, h); if (v === 0) n.y = b.y + b.h - n.h }
      if (s.rot) { const a = mid(n), w = turn(a[0], a[1], m[0], m[1], s.rot); n = { ...n, x: n.x + w[0] - a[0], y: n.y + w[1] - a[1] } } live.current.set(s.id, n); return draw()
    }
  }
  const up = (e: React.PointerEvent) => {
    if (e.pointerType === 'pen') penAt.current = Date.now(); clearTimeout(hold.current)
    const was = pts.current.has(e.pointerId); pts.current.delete(e.pointerId); const d = drag.current
    if (was && gest.current.max > 1) { if (!pts.current.size && !gest.current.moved && Date.now() - gest.current.t < 350 && edit) { if (gest.current.max === 2) undo.undo(); else undo.redo() } drag.current = null; return draw() }
    drag.current = null; if (!was) return
    const [x, y] = world(e), k = cam.current.z
    if (d?.kind === 'brush') {
      const s = d.stroke!, shown = [...live.current.values()]; live.current.clear()
      if (d.clean) { const [a, ...m] = shown; const f = { ...a, id: uid() }; put([f, ...m.map(q => ({ ...q, id: uid() }))]); setTool_('select'); setSel(new Set([f.id])) }
      else { if (S.smooth > 0 && !d.shift && S.brush !== 'pixel') { const l = s.pts!.at(-1)!, q = [x - s.x, y - s.y]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 1 / k) s.pts!.push([(l[0] + q[0]) / 2, (l[1] + q[1]) / 2, ...l.slice(2)], [...q, ...l.slice(2)]) } const f = settle(s); put([f, ...symmetric(f)]) } used(S.color)
    }
    else if (d?.kind === 'erase') { const r = rub.current!; rub.current = null; applyCuts(r.cuts, r.layers) }
    else if (d?.kind === 'wipe') { const g = [...gone.current]; gone.current.clear(); if (g.length) del(g) }
    else if (d?.kind === 'pick') { used(st.current.S.color); if (tool === 'pick') setTool_('brush'); showRing(null) }
    else if (d?.kind === 'marquee') { const [a, b, a2, b2] = mar.current!, m = { x: Math.min(a, a2), y: Math.min(b, b2), w: Math.abs(a2 - a), h: Math.abs(b2 - b) }; mar.current = null; if (m.w * k > 3) setSel(new Set([...(e.shiftKey ? sel : []), ...withGroup(stacked().filter(s => { if (!usable(s)) return false; const r = bounds([s]); return a2 > a ? r.x >= m.x && r.y >= m.y && r.x + r.w <= m.x + m.w && r.y + r.h <= m.y + m.h : meets(r, m) }))])) }
    else if (d?.kind === 'lasso') { const p = d.path!; if (p.length > 4) setSel(new Set([...(e.shiftKey ? sel : []), ...withGroup(stacked().filter(s => { if (!usable(s)) return false; const q = samples(s); return q.filter(o => inside(o[0], o[1], p)).length >= q.length * .6 }))])); else { const s = pickAt(x, y); setSel(s ? withGroup([s]) : new Set()) } setTool_('select') }
    else if (d?.kind === 'shape') { let l = [...live.current.values()]; live.current.clear(); if (!l.length) { const s = d.from[0], n = isLine(s) ? { ...s, w: 140 } : { ...s, x: s.x - 60, y: s.y - 50, w: 120, h: 100 }; l = [n, ...symmetric(n)] } l = l.map(q => ({ ...q, id: uid() })); put(l); used(S.color); setTool_('select'); setSel(new Set([l[0].id])) }
    else if (d && ['move', 'size', 'rot', 'end'].includes(d.kind)) { const l = [...live.current.values()]; live.current.clear(); guides.current = []; if (l.length) put(l) }
    else if (!d && edit && tool === 'fill') fillAt(x, y)
    else if (!d && edit && tool === 'poly') { const p: Pt = [step(x), step(y)], f = polyPts.current[0], l = polyPts.current.at(-1); if (f && polyPts.current.length > 2 && Math.hypot(f[0] - p[0], f[1] - p[1]) < 14 / k) finishPoly(true, true); else if (l && Math.hypot(l[0] - p[0], l[1] - p[1]) < 6 / k) finishPoly(true); else { polyPts.current.push(p); polyLive(); tick(n => n + 1) } }
    else if (!d && edit && (tool === 'text' || tool === 'note')) { const on = pickAt(x, y); if (on && on.type === tool) return startText({ ...on }); const note = tool === 'note', s = { id: uid(), z: topZ(), type: tool, layer: act.id, color: S.color, size: 0, x: note ? x - 100 : x, y: note ? y - 80 : y - S.fs * .65, w: note ? 200 : Math.max(140, Math.min(320, (cv.current!.clientWidth - 16 - cam.current.x) / k - x)), h: note ? 160 : S.fs * 1.3, text: '', font: S.font, fs: note ? Math.min(S.fs, 20) : S.fs, bold: S.bold, italic: S.italic, under: S.under, ...(S.align ? { align: S.align } : {}), ...(note ? { fill: S.note } : S.sop < 1 ? { opacity: S.sop } : {}) } as Shape; startText(s) }
    const t = Date.now(), l = tap.current; if (edit && tool === 'select' && !d?.moved && t - l.t < 350 && Math.hypot(l.x - e.clientX, l.y - e.clientY) < 20) { const s = pickAt(x, y); if (s && isText(s)) startText({ ...s }); tap.current = { t: 0, x: 0, y: 0 } } else tap.current = { t, x: e.clientX, y: e.clientY }
    draw()
  }
  const cancel = (e: React.PointerEvent) => { pts.current.delete(e.pointerId); if (e.pointerType === 'pen') penAt.current = Date.now(); cancelDrag(); draw() }
  useEffect(() => { const el = cv.current!, f = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); if (e.ctrlKey || e.metaKey || (Math.abs(e.deltaY) >= 100 && !e.deltaX && !e.shiftKey)) zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .004), e.clientX - r.left, e.clientY - r.top); else { cam.current = { ...cam.current, x: cam.current.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX), y: cam.current.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) }; moved() } }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f) }, [])

  // ---- working on the selection ----
  const change = (f: (s: Shape) => Shape) => { if (ed.current) return changeText(f(ed.current)); if (chosen.length) put(chosen.map(s => { const n = f(s); if (isText(n)) n.h = Math.max(n.type === 'note' ? n.h : 0, textHeight(n)); return n })) }
  const copies = (l: Shape[], by_ = 24) => { let z = topZ(); const g = new Map<string, string>(), n = l.map(s => ({ ...s, id: uid(), x: s.x + by_, y: s.y + by_, z: z++, ...(layers.current.some(q => q.id === layerOf(s) && !q.locked && !q.hidden) ? {} : { layer: act.id }), ...(s.group ? { group: g.get(s.group) ?? (g.set(s.group, uid()), g.get(s.group)!) } : {}) })); put(n); setTool_('select'); setSel(new Set(n.map(s => s.id))) }
  const order = (how: 'top' | 'bottom' | 'up' | 'down') => tx(() => { for (const id of new Set(chosen.map(layerOf))) { const l = [...by.current.get(id)!], mine = l.filter(s => sel.has(s.id)), rest = l.filter(s => !sel.has(s.id)); let n: Shape[]; if (how === 'top') n = [...rest, ...mine]; else if (how === 'bottom') n = [...mine, ...rest]; else { const i = how === 'up' ? rest.findIndex(s => l.indexOf(s) > l.indexOf(mine.at(-1)!)) + 1 || rest.length : rest.findLastIndex(s => l.indexOf(s) < l.indexOf(mine[0])); n = [...rest.slice(0, Math.max(0, i)), ...mine, ...rest.slice(Math.max(0, i))] } const zs = l.map(s => s.z); for (let i = 1; i < zs.length; i++) if (zs[i] <= zs[i - 1]) zs[i] = zs[i - 1] + 1e-3; n.forEach((s, i) => { if (s.z !== zs[i]) map.set(s.id, { ...s, z: zs[i] }) }) } })
  const group = (on: boolean) => { const g = uid(); if (on ? chosen.length > 1 : chosen.length) put(chosen.map(s => { const n = { ...s }; if (on) n.group = g; else delete n.group; return n })) }
  const obj: ObjOps = {
    change, group, lock: () => { put(chosen.map(s => ({ ...s, locked: true }))); setSel(new Set()); toast('Locked. Right-click it to unlock, or use the Board tab.') },
    toLayer: id => { let z = topZ(); put(chosen.map(s => ({ ...s, layer: id, z: z++ }))); setActive(id) },
    flip: h => { const b = bounds(chosen), m = mid(b); put(chosen.map(s => { if (isText(s)) return s; const c0 = mid(s), n = flip(s, h); return h ? { ...n, x: n.x + 2 * (m[0] - c0[0]) } : { ...n, y: n.y + 2 * (m[1] - c0[1]) } })) },
    place: v => { if (chosen.length === 1) { const s = chosen[0], b = box(s); put([{ ...fit(s, b, { x: v.x ?? b.x, y: v.y ?? b.y, w: v.w ?? b.w, h: v.h ?? b.h }), ...(v.rot !== undefined ? { rot: v.rot } : {}) }]) } else { const b = bounds(chosen), f = v.w ? v.w / b.w : v.h ? v.h / b.h : 1, dx = v.x !== undefined ? v.x - b.x : 0, dy = v.y !== undefined ? v.y - b.y : 0; put(chosen.map(s => { const q = box(s); return fit(s, q, { x: b.x + (q.x - b.x) * f + dx, y: b.y + (q.y - b.y) * f + dy, w: q.w * f, h: q.h * f }, true) })) } },
    align: k => { const m = new Map<string, Shape[]>(); for (const s of chosen) { const g = s.group ?? s.id; m.set(g, [...(m.get(g) ?? []), s]) } const units = [...m.values()], B = bounds(chosen), bs = units.map(u => bounds(u)), sh = (u: Shape[], dx: number, dy: number) => u.map(s => ({ ...s, x: s.x + dx, y: s.y + dy }))
      if (k === 'dx' || k === 'dy') { const a = k === 'dx' ? 'x' : 'y', w = k === 'dx' ? 'w' : 'h', o = units.map((_, i) => i).sort((i, j) => bs[i][a] - bs[j][a]), gap = (B[w] - bs.reduce((n, b) => n + b[w], 0)) / (units.length - 1); let at = B[a]; put(o.flatMap(i => { const m = at - bs[i][a]; at += bs[i][w] + gap; return sh(units[i], a === 'x' ? m : 0, a === 'y' ? m : 0) })) }
      else put(units.flatMap((u, i) => { const b = bs[i]; return sh(u, k === 'l' ? B.x - b.x : k === 'r' ? B.x + B.w - b.x - b.w : k === 'cx' ? B.x + B.w / 2 - b.x - b.w / 2 : 0, k === 't' ? B.y - b.y : k === 'b' ? B.y + B.h - b.y - b.h : k === 'cy' ? B.y + B.h / 2 - b.y - b.h / 2 : 0) })) }
  }
  // ---- layers ----
  const ensure = () => { if (!lmap.size) lmap.set('base', { ...BASE }) }, setL = (id: string, v: Partial<Layer>) => { const l = layers.current.find(q => q.id === id)!; lmap.set(id, { ...l, ...v }) }
  const insert = (l: Layer, after: string) => { const o = [...layers.current]; o.splice(o.findIndex(q => q.id === after) + 1, 0, l); o.forEach((q, i) => lmap.set(q.id, { ...q, z: i })) }
  const freshName = () => { let n = layers.current.length + 1; while (layers.current.some(l => l.name === `Layer ${n}`)) n++; return `Layer ${n}` }
  const lops: LayerOps = {
    pick: id => { setActive(id); setSel(s => new Set([...s].filter(i => layerOf(map.get(i)!) === id))) }, set: (id, v) => tx(() => { ensure(); setL(id, v) }),
    add: () => { const id = uid(); tx(() => { ensure(); insert({ id, name: freshName(), z: 0, opacity: 1, blend: 'source-over' }, act.id) }); setActive(id); setSel(new Set()) },
    copy: id => { const n = uid(), l = layers.current.find(q => q.id === id)!; tx(() => { ensure(); insert({ ...l, id: n, name: `${l.name} copy`.slice(0, 60) }, id); let z = topZ(); for (const s of by.current.get(id)!) { const k = uid(); map.set(k, { ...s, id: k, layer: n, z: z++ }) } }); setActive(n) },
    remove: id => { const l = layers.current.find(q => q.id === id)!, i = layers.current.indexOf(l), next = layers.current[i - 1] ?? layers.current[1]; tx(() => { for (const s of by.current.get(id)!) map.delete(s.id); for (const q of layers.current) if (q.id !== id && !lmap.has(q.id)) lmap.set(q.id, q); lmap.delete(id) }); setActive(next.id); toast(`Deleted ${l.name}`, () => { undo.undo(); setActive(id) }) },
    merge: id => { const i = layers.current.findIndex(l => l.id === id), l = layers.current[i], b = layers.current[i - 1]; if (!b) return; tx(() => { ensure(); let z = topZ(); for (const s of by.current.get(id)!) map.set(s.id, { ...s, layer: b.id, z: z++, ...(l.opacity < 1 ? { opacity: (s.opacity ?? 1) * l.opacity } : {}) }); lmap.delete(id) }); setActive(b.id) },
    order: (id, to) => tx(() => { ensure(); const o = layers.current.filter(l => l.id !== id); o.splice(to, 0, layers.current.find(l => l.id === id)!); o.forEach((l, i) => lmap.set(l.id, { ...l, z: i })) })
  }
  const thumb = (id: string) => { const l = by.current.get(id); if (!l?.length) return null; const b = bounds(all.current, true); return R.picture(b, Math.min(80 / b.w, 56 / b.h, 2), [{ ...BASE, id }], () => l, ink) }

  // ---- pictures in and out ----
  const addImages = async (files: File[]) => { for (const f of files) try { const bmp = await createImageBitmap(f), q = Math.min(1, 480 / Math.max(bmp.width, bmp.height)), path = await putFile(item.project_id, item.id, f, f.name || 'image.png'), [x, y] = centre(), s = { id: uid(), z: topZ(), type: 'image', layer: act.id, color: 'auto', size: 0, x: x - bmp.width * q / 2, y: y - bmp.height * q / 2, w: bmp.width * q, h: bmp.height * q, path } as Shape; put([s]); setTool_('select'); setSel(new Set([s.id])) } catch (e) { oops(e instanceof DOMException ? new Error("That image couldn't be read.") : e) } }
  const picture = async (only: boolean, clear: boolean) => { const l = only ? all.current.filter(s => sel.has(s.id)) : seen(); if (!l.length) { oops(new Error('Draw something first, then export it.')); return null } await R.ready(l); const b = bounds(l, true), m = only || clear ? 4 : 32, a = { x: b.x - m, y: b.y - m, w: b.w + m * 2, h: b.h + m * 2 }, ids = new Set(l.map(s => s.id)); return R.picture(a, Math.min(3, 6000 / Math.max(a.w, a.h)), layers.current, q => (by.current.get(q.id) ?? []).filter(s => ids.has(s.id)), ink, clear ? undefined : paper) }
  const out = async (kind: 'png' | 'jpg', only = false, clear = false) => (await picture(only, clear))?.toBlob(b => b && saveBlob(b, `${item.name}.${kind}`), kind === 'jpg' ? 'image/jpeg' : 'image/png', .92)
  const copyPic = async () => { const p = await picture(sel.size > 0, sel.size > 0); p?.toBlob(async b => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': b! })]); toast('Copied as an image') } catch { oops(new Error("Your browser didn't allow copying. Export a PNG instead.")) } }) }
  const exports = (e: any) => openMenu(e, [{ label: 'PNG', icon: Download, run: () => out('png') }, { label: 'PNG, clear background', icon: Download, run: () => out('png', false, true) }, { label: 'JPG', icon: Download, run: () => out('jpg') }, sel.size > 0 && { label: 'Selection as PNG', icon: Download, run: () => out('png', true, true) }, '-', { label: 'Copy as image', icon: Copy, run: copyPic }])
  const context = (e: React.MouseEvent) => { e.preventDefault(); if (!edit || penAt.current === Infinity || Date.now() - penAt.current < 800 || pts.current.size) return; const [x, y] = world(e), s = pickAt(x, y, true); if (s?.locked) return openMenu(e, [{ label: 'Unlock', run: () => { const { locked, ...n } = s; put([n as Shape]); setTool('select'); setSel(new Set([s.id])) } }]); if (!s) return openMenu(e, [clip.current.length > 0 && { label: 'Paste', hint: 'Ctrl V', run: paste }, { label: 'Select all', hint: 'Ctrl A', run: selectAll }, { label: 'Fit everything', run: fitView }]); if (!usable(s)) return; if (!sel.has(s.id)) { setTool('select'); setSel(withGroup([s])) }
    setTimeout(() => act_.current(e.clientX, e.clientY)) }
  const act_ = useRef<(x: number, y: number) => void>(() => {}); act_.current = (x, y) => openMenu({ clientX: x, clientY: y, type: 'contextmenu' }, [{ label: 'Copy', hint: 'Ctrl C', run: () => { clip.current = chosen } }, { label: 'Duplicate', hint: 'Ctrl D', icon: Copy, run: () => copies(chosen) }, { label: 'Copy as image', run: copyPic }, '-', { label: 'Bring to front', icon: BringToFront, run: () => order('top') }, { label: 'Send to back', icon: SendToBack, run: () => order('bottom') }, chosen.length > 1 && { label: 'Group', hint: 'Ctrl G', run: () => group(true) }, chosen.some(s => s.group) && { label: 'Ungroup', run: () => group(false) }, { label: 'Lock', run: obj.lock }, '-', { label: 'Delete', icon: Trash2, danger: true, run: () => del(sel) }])
  const clip = useRef<Shape[]>([]), paste = () => { copies(clip.current); clip.current = clip.current.map(s => ({ ...s, x: s.x + 24, y: s.y + 24 })) }, selectAll = () => { setTool('select'); setSel(new Set(stacked().filter(usable).map(s => s.id))) }
  const harder = (d: number) => { const n = (v: number) => Math.round(Math.max(0, Math.min(1, v + d)) * 100) / 100; if (tool === 'eraser') save(S.eMode === 'soft' ? { eSoft: n(S.eSoft) } : { eHard: n(S.eHard) }); else if (tool === 'brush' && bHard !== null) save({ hards: { ...S.hards, [S.brush]: n(bHard) } }) }
  const resize = (f: number) => { const n = (v: number) => Math.max(1, Math.min(300, f > 1 ? Math.max(v + 1, Math.round(v * f)) : Math.min(v - 1, Math.round(v * f)))); if (tool === 'eraser') save({ eSize: n(S.eSize) }); else if (tool === 'brush') save({ sizes: { ...S.sizes, [S.brush]: n(bSize) } }); else save({ sw: Math.min(80, n(S.sw)) }) }
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; if (el.closest('input:not([type=range],[type=checkbox]),textarea,select,dialog,.menu') || (el.matches('input') && /^(Arrow|Home|End|Page| $)/.test(e.key))) return
      if (e.key === ' ') { space.current = true; showRing(null); if (e.target === document.body) e.preventDefault(); return }
      const k = e.key.toLowerCase(); if (!edit) return
      if (e.ctrlKey || e.metaKey) { const go: Record<string, () => void> = { z: () => e.shiftKey ? undo.redo() : undo.undo(), y: () => undo.redo(), a: selectAll, c: () => { clip.current = chosen }, x: () => { clip.current = chosen; del(sel) }, d: () => copies(chosen), j: () => copies(chosen, 0), g: () => group(!e.shiftKey), ']': () => order(e.shiftKey ? 'top' : 'up'), '[': () => order(e.shiftKey ? 'bottom' : 'down'), '0': fitView, '=': () => zoomAt(1.25), '+': () => zoomAt(1.25), '-': () => zoomAt(.8) }; if (go[k]) { e.preventDefault(); go[k]() } return }
      if (k === 'tab' && (e.target === document.body || (e.target as HTMLElement).closest('.wb'))) { e.preventDefault(); return setFocus(f => !f) }
      if (polyPts.current.length) { if (k === 'enter') return finishPoly(true); if (k === 'escape') return finishPoly(false); if (k === 'backspace') { polyPts.current.pop(); return polyLive() } }
      if ((k === 'delete' || k === 'backspace') && sel.size) { e.preventDefault(); return del(sel) }
      if (k === 'escape') { cancelDrag(); return setSel(new Set()) }
      if (k.startsWith('arrow') && chosen.length) { e.preventDefault(); const n = e.shiftKey ? 10 : 1; return put(chosen.map(s => ({ ...s, x: s.x + (k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0), y: s.y + (k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0) }))) }
      if ((k === '{' || k === '}') && !e.altKey) return harder(k === '}' ? .1 : -.1); if (k === '[') return resize(1 / 1.15); if (k === ']') return resize(1.15); if (k === 'x') return save({ color: S.color2, color2: S.color }); if (k === '?') return setHelp(true)
      if (/^\d$/.test(k)) { const o = k === '0' ? 1 : +k / 10; if (chosen.length) return change(s => ({ ...s, opacity: o })); return tool === 'eraser' ? save({ eOp: o }) : tool === 'brush' ? save({ ops: { ...S.ops, [S.brush]: o } }) : save({ sop: o }) }
      const t = TOOLS.find(t => t[3].toLowerCase() === k); if (t) setTool(t[0])
    }
    const ku = (e: KeyboardEvent) => { if (e.key === ' ') space.current = false }
    const pa = (e: ClipboardEvent) => { if (!edit || (e.target as HTMLElement).closest('input,textarea,select,dialog')) return; const f = [...(e.clipboardData?.files ?? [])].filter(f => f.type.startsWith('image/')); if (f.length) addImages(f); else if (clip.current.length) paste() }
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('paste', pa); return () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('paste', pa) }
  })

  // ---- option bar ----
  const cur = editing ?? chosen[0], texty = editing || tool === 'text' || tool === 'note' || (chosen.length > 0 && chosen.some(isText)), notey = editing?.type === 'note' || tool === 'note' || (chosen.length > 0 && chosen.every(s => s.type === 'note')), picking = chosen.length > 0 && !editing, shapey = tool === 'shape' || tool === 'poly' || (picking && chosen.some(s => isSolid(s) || isLine(s))), solid = (tool === 'shape' && !S.shape.startsWith('arrow') && S.shape !== 'line') || tool === 'poly' || (picking && chosen.some(isSolid))
  const drop = () => { setTool_('pick'); setSel(new Set()) }, col = (v: string) => { save({ color: v }); change(s => s.type === 'image' || s.type === 'note' ? s : s.loops ? { ...s, color: v, fill: v } : { ...s, color: v }) }, col2 = (v: string) => { save({ color2: v }); change(s => isSolid(s) && s.fill ? { ...s, fill: v, fillA: 1 } : s) }
  const colorBtn = (v: string, set: (c: string) => void, label: string, second?: boolean) => <Pop className="color-btn" label={label} button={<span className="chip" style={chip(v)} />}>{close => <ColorPicker value={v} ink={ink} onPick={set} onDrop={second ? undefined : () => { close(); drop() }} other={second ? undefined : S.color2} onSwap={second ? undefined : () => save({ color: S.color2, color2: S.color })} />}</Pop>
  const fillKind = picking ? (cur?.fill ? cur.grad ?? 'solid' : 'none') : S.fill, setFill = (v: Settings['fill']) => { save({ fill: v }); change(s => { if (!isSolid(s)) return s; const { fill, fill2, grad, fillA, ...r } = s; return (v === 'none' ? { ...r, noStroke: undefined } : { ...r, fill: fill ?? S.color2, fillA: 1, ...(v === 'solid' ? {} : { grad: v, fill2: fill2 ?? s.color }) }) as Shape }) }
  const brush = BRUSHES.find(b => b.id === S.brush)!, I = ({ on, children, run, label }: { on: boolean; children: React.ReactNode; run: () => void; label?: string }) => <button type="button" className={`text ${on ? 'on' : ''}`} aria-pressed={on} title={label} onClick={run}>{children}</button>
  const shapeIcon = (k: string) => <ShapeIcon kind={k} />
  const opts = !edit ? null : <div className="wb-opts" onMouseDown={e => { if (editing && !(e.target as HTMLElement).closest('select,input')) e.preventDefault() }}>
    {tool === 'brush' && !picking && <>{colorBtn(S.color, col, 'Color')}<Pop className="wide" label="Choose a brush" button={<><Paintbrush size={17} /><span className="lbl">{brush.name}</span></>}>{close => <BrushPick dark={dark} value={S.brush} onPick={b => { save({ brush: b }); close() }} />}</Pop><Slide compact label="Size" min={1} max={200} value={bSize} onChange={v => save({ sizes: { ...S.sizes, [S.brush]: v } })} /><Slide compact label="Opacity" unit="%" min={1} value={bOp * 100} onChange={v => save({ ops: { ...S.ops, [S.brush]: v / 100 } })} />{bHard !== null && <Slide compact label="Hardness" unit="%" value={bHard * 100} onChange={v => save({ hards: { ...S.hards, [S.brush]: v / 100 } })} />}<Slide compact label="Smoothing" value={S.smooth} onChange={v => save({ smooth: v })} /></>}
    {tool === 'eraser' && <><div className="seg small"><button type="button" aria-selected={S.eMode === 'pixel'} onClick={() => save({ eMode: 'pixel' })}>Erase</button><button type="button" aria-selected={S.eMode === 'soft'} onClick={() => save({ eMode: 'soft' })}>Soft</button><button type="button" aria-selected={S.eMode === 'object'} onClick={() => save({ eMode: 'object' })}>Whole items</button></div>{S.eMode !== 'object' && <><Slide compact label="Size" min={2} max={300} value={S.eSize} onChange={v => save({ eSize: v })} /><Slide compact label="Hardness" unit="%" value={eHard * 100} onChange={v => save(S.eMode === 'soft' ? { eSoft: v / 100 } : { eHard: v / 100 })} /><Slide compact label="Strength" unit="%" min={5} value={S.eOp * 100} onChange={v => save({ eOp: v / 100 })} /></>}<I on={S.eAll} run={() => save({ eAll: !S.eAll })}>All layers</I></>}
    {tool === 'fill' && <>{colorBtn(S.color, col, 'Color')}<Slide compact label="Tolerance" value={S.tol} onChange={v => save({ tol: v })} /><Slide compact label="Opacity" unit="%" min={5} value={S.sop * 100} onChange={v => save({ sop: v / 100 })} /></>}
    {tool === 'pick' && <><span className="chip" style={chip(S.color)} /><span className="hint">Click the board to take its color</span></>}
    {tool === 'lasso' && !picking && <span className="hint">Draw around the things you want to select</span>}
    {tool === 'shape' && <Pop className="wide" label="Choose a shape" button={<>{shapeIcon(S.shape)}<span className="lbl">{SHAPES.find(s => s[0] === S.shape)![1]}</span></>}>{close => <div className="shape-pick">{SHAPES.map(([k, n]) => <button type="button" key={k} title={n} aria-label={n} aria-pressed={S.shape === k} onClick={() => { save({ shape: k }); close() }}>{shapeIcon(k)}</button>)}</div>}</Pop>}
    {tool === 'poly' && <><I on={S.curvy} run={() => { save({ curvy: !S.curvy }) }}>{S.curvy ? 'Curved' : 'Straight'}</I>{polyPts.current.length > 0 ? <><Btn look="main" onClick={() => finishPoly(true)}>Finish</Btn><Btn onClick={() => finishPoly(true, true)}>Close shape</Btn></> : <span className="hint">Click to add points</span>}</>}
    {notey ? <Swatches value={cur?.fill ?? S.note} colors={NOTE} onPick={v => { save({ note: v }); change(s => s.type === 'note' ? { ...s, fill: v } : s) }} /> : (tool === 'text' || editing || shapey || (picking && chosen.some(s => s.type !== 'image'))) && colorBtn(cur?.color ?? S.color, col, 'Color')}
    {shapey && !texty && <><Pop label="Line" button={<span className="thick"><i style={{ height: Math.min(14, cur?.size ?? S.sw) }} /></span>}>{() => <div className="pop-col"><Slide label="Thickness" min={1} max={80} value={cur?.size ?? S.sw} onChange={v => { save({ sw: v }); change(s => isSolid(s) || isLine(s) ? { ...s, size: v } : s) }} /><div className="row">{([['', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted']] as const).map(([k, n]) => <I key={k} on={(cur ? cur.style ?? '' : S.style) === k} run={() => { save({ style: k }); change(s => { const { style, ...r } = s; return (k ? { ...r, style: k } : r) as Shape }) }}>{n}</I>)}</div>{solid && <label className="check"><input type="checkbox" checked={cur ? !cur.noStroke : S.line} onChange={e => { const on = e.target.checked; save({ line: on }); change(s => isSolid(s) ? { ...s, noStroke: !on } : s) }} />Show the outline</label>}</div>}</Pop>
      {solid && <><select aria-label="Fill" value={fillKind} onChange={e => setFill(e.target.value as any)}><option value="none">No fill</option><option value="solid">Filled</option><option value="linear">Gradient</option><option value="radial">Round gradient</option></select>{fillKind !== 'none' && colorBtn(cur?.fill ?? S.color2, col2, 'Fill color', true)}{fillKind !== 'none' && fillKind !== 'solid' && picking && colorBtn(cur?.fill2 ?? S.color, v => change(s => s.grad ? { ...s, fill2: v } : s), 'Second gradient color', true)}</>}</>}
    {texty && <><select aria-label="Font" value={cur?.font ?? S.font} onChange={e => { const font = e.target.value; save({ font }); change(s => isText(s) ? { ...s, font } : s) }}>{FONTS.map(([n, f]) => <option key={f} value={f}>{n}</option>)}</select><select aria-label="Font size" value={Math.round(cur?.fs ?? S.fs)} onChange={e => { const fs = +e.target.value; save({ fs }); change(s => isText(s) ? { ...s, fs } : s) }}>{[...new Set([12, 16, 20, 24, 28, 36, 48, 64, 96, 144, 200, Math.round(cur?.fs ?? S.fs)])].sort((a, b) => a - b).map(n => <option key={n}>{n}</option>)}</select>
      {([['bold', Bold, 'Bold'], ['italic', Italic, 'Italic'], ['under', Underline, 'Underline']] as const).map(([k, Ic, n]) => <IconBtn key={k} icon={Ic} size={18} label={n} on={!!(cur?.[k] ?? S[k])} onClick={() => { const v = !(cur?.[k] ?? S[k]); save({ [k]: v }); change(s => isText(s) ? { ...s, [k]: v } : s) }} />)}<select aria-label="Text alignment" value={cur?.align ?? S.align} onChange={e => { const v = e.target.value as any; save({ align: v }); change(s => { const { align, ...r } = s; return (v && isText(s) ? { ...r, align: v } : r) as Shape }) }}><option value="">Auto</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></>}
    {picking && <><hr /><IconBtn icon={Copy} size={18} label="Duplicate (Ctrl D)" onClick={() => copies(chosen)} /><IconBtn icon={BringToFront} size={18} label="Bring to front" onClick={() => order('top')} /><IconBtn icon={SendToBack} size={18} label="Send to back" onClick={() => order('bottom')} /><IconBtn icon={SlidersHorizontal} size={18} label="Size, position and effects" onClick={() => { setPanel(true); setTab('object') }} /><IconBtn icon={Trash2} size={18} label="Delete" onClick={() => del(sel)} /></>}</div>
  const k = cam.current, showPanel = panel && !focus, setP = (v: boolean) => { setPanel(v); store.set('board-panel', v ? '1' : '0') }
  return <div className={`wb ${focus ? 'focus' : ''} ${showPanel ? 'has-panel' : ''}`} ref={wrapEl} onChange={e => { const t = e.target as any; if (t.tagName === 'SELECT') t.blur() }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (edit) addImages([...e.dataTransfer.files].filter(f => f.type.startsWith('image/'))) }}>
    {createPortal(<><IconBtn icon={Download} label="Export" onClick={exports} /><IconBtn icon={LayersIcon} label="Layers and settings" on={showPanel} onClick={() => { setFocus(false); setP(!showPanel) }} /></>, bar)}{menu}
    <div className="wb-stage"><canvas ref={cv} className={`t-${edit ? tool : 'hand'}`} aria-label="Whiteboard" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onPointerLeave={() => showRing(null)} onContextMenu={context} /><div ref={ring} className="wb-ring" aria-hidden />
      {!all.current.length && !live.current.size && !editing && !polyPts.current.length && <p className="wb-hint">{edit ? 'Pick a tool and start drawing. Everyone on the team sees it live.' : 'This board is empty.'}</p>}
      {editing && <textarea autoFocus className="wb-text" dir="auto" aria-label="Text" value={editing.text} onChange={e => changeText({ text: e.target.value })} onKeyDown={e => { if (e.key === 'Escape') { commitText(); setTool_('select') } }} style={{ left: k.x + (editing.x + editing.w / 2) * k.z, top: k.y + (editing.y + editing.h / 2) * k.z, width: (editing.w - (editing.type === 'note' ? 24 : 0)) + 2, height: editing.h - (editing.type === 'note' ? 24 : 0), transform: `translate(-50%,-50%) rotate(${editing.rot ?? 0}rad) scale(${k.z})`, font: fontOf(editing), lineHeight: 1.3, textAlign: editing.align, textDecoration: editing.under ? 'underline' : undefined, color: editing.type === 'note' ? '#12303b' : editing.color === 'auto' ? ink : editing.color }} />}
      {!focus && <>{edit && <div className="wb-tools" role="toolbar" aria-label="Drawing tools">{TOOLS.map(([t, n, Ic, key]) => <IconBtn key={t} icon={Ic} label={`${n} (${key})`} on={tool === t} onClick={() => setTool(t)} />)}<IconBtn icon={ImagePlus} label="Image" onClick={() => file.current!.click()} /></div>}{opts}</>}
      <div className="wb-view">{edit && <><IconBtn icon={Undo2} label="Undo" disabled={!undo.undoStack.length} onClick={() => undo.undo()} /><IconBtn icon={Redo2} label="Redo" disabled={!undo.redoStack.length} onClick={() => undo.redo()} /></>}<span className="wide-only row"><IconBtn icon={Minus} label="Zoom out" onClick={() => zoomAt(1 / 1.25)} /></span><button className="text" title="Back to 100%" onClick={() => zoomAt(1 / cam.current.z)}>{zoomPct}%</button><span className="wide-only row"><IconBtn icon={Plus} label="Zoom in" onClick={() => zoomAt(1.25)} /></span><IconBtn icon={Maximize} size={18} label="Fit everything" onClick={fitView} />{edit && <IconBtn icon={Fullscreen} size={18} label={focus ? 'Show the tools (Tab)' : 'Hide the tools (Tab)'} on={focus} onClick={() => setFocus(!focus)} />}</div></div>
    {showPanel && <PanelShell tab={tab} setTab={setTab} tabs={[['layers', 'Layers'], ['object', 'Item'], ['board', 'Board']]} onClose={() => setP(false)}>
      {tab === 'layers' ? <LayersPanel layers={layers.current} active={act.id} ops={lops} thumb={thumb} stamp={id => `${vers.current.get(id)} ${ink} ${R.ver}`} edit={edit} /> : tab === 'object' ? (edit ? <ObjectPanel chosen={chosen} layers={layers.current} ops={obj} /> : <p className="dim pad">You can look at this board but not change it.</p>)
        : <div className="objs"><h3>Paper</h3>{edit && <div className="row"><Pop className="color-btn" label="Background color" button={<span className="chip" style={{ background: paper }} />}>{() => <ColorPicker value={bg === 'auto' ? paper : bg} ink={paper} onPick={v => tx(() => v === 'auto' ? meta.delete('bg') : meta.set('bg', v))} />}</Pop><span className="grow">Background</span>{bg !== 'auto' && <Btn look="quiet" onClick={() => tx(() => meta.delete('bg'))}>Match the theme</Btn>}</div>}
          <label className="slide"><span>Grid</span><select value={S.grid} onChange={e => save({ grid: e.target.value as any })}><option value="dots">Dots</option><option value="lines">Squares</option><option value="iso">Isometric</option><option value="none">None</option></select></label>
          {edit && <><label className="check"><input type="checkbox" checked={S.snap} onChange={e => save({ snap: e.target.checked })} />Snap to the grid</label><label className="check"><input type="checkbox" checked={S.guides} onChange={e => save({ guides: e.target.checked })} />Line things up while moving them</label>
          <h3>Drawing</h3><label className="slide"><span>Symmetry</span><select value={sym} onChange={e => { symAt.current = centre(); setSym(e.target.value as Sym) }}><option value="off">Off</option><option value="v">Left and right</option><option value="h">Top and bottom</option><option value="quad">Four ways</option><option value="r6">Around, 6 times</option><option value="r8">Around, 8 times</option></select></label><label className="check"><input type="checkbox" checked={S.tidy} onChange={e => save({ tidy: e.target.checked })} />Hold still to clean up a shape</label>
          <h3>Pen</h3><p className="dim">{penSeen ? 'A pen was used on this device. Pressure and tilt are on.' : 'Touch the board with a stylus such as S Pen, Apple Pencil, Surface Pen or Wacom, and it sets itself up.'}</p><label className="slide"><span>Pressure</span><select value={S.pressure} onChange={e => save({ pressure: e.target.value as any })}><option value="soft">Light touch</option><option value="normal">Normal</option><option value="firm">Firm touch</option><option value="off">Off</option></select></label><label className="slide"><span>Pen button</span><select value={S.penBtn} onChange={e => save({ penBtn: e.target.value as Tool })}><option value="eraser">Eraser</option><option value="pick">Pick a color</option><option value="select">Select</option><option value="hand">Move around</option></select></label><label className="slide"><span>One finger</span><select value={S.finger} onChange={e => save({ finger: e.target.value as any })}><option value="auto">Moves if a pen is used</option><option value="draw">Always draws</option><option value="move">Always moves the board</option></select></label>
          <div className="row"><Btn icon={Keyboard} onClick={() => setHelp(true)}>Shortcuts</Btn>{all.current.some(s => s.locked) && <Btn onClick={() => put(all.current.filter(s => s.locked).map(({ locked, ...s }) => s as Shape))}>Unlock all items</Btn>}<Btn look="quiet" className="danger-text" icon={Trash2} onClick={async () => { if (all.current.length && await confirmDo('Clear the whole board?', 'Everything on it goes away for the whole team. You can undo right after.', 'Clear board')) del([...map.keys()]) }}>Clear board</Btn></div></>}</div>}</PanelShell>}
    {help && <Modal title="Shortcuts and gestures" onClose={() => setHelp(false)}><dl className="keys">{KEYS.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></Modal>}
    <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => { addImages([...e.target.files!]); e.target.value = '' }} /></div>
}
const icons = new Map<string, string>()
function ShapeIcon({ kind }: { kind: string }) {
  const { dark } = useTheme(), id = kind + dark; let u = icons.get(id)
  if (!u) { const c0 = canvas(56, 56), g = c0.getContext('2d')!; g.scale(2, 2); const line = kind === 'line' || kind.startsWith('arrow'); new Renderer(() => {}).paint(g, { id: kind, z: 0, type: kind, x: 5, y: line ? 22 : 6, w: 18, h: line ? -16 : 16, color: 'auto', size: 1.8, r: 1 }, dark ? '#e4eff1' : '#12303b'); icons.set(id, u = c0.toDataURL()) }
  return <img src={u} width={28} height={28} alt="" draggable={false} />
}
