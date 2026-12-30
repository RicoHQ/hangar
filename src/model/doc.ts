import * as T from 'three'
import { EM, rev, type Face, type Mesh, type V3 } from './geo'
import { evaluate, type Ctx, type Mod } from './mods'
import { hard, shapeMesh } from './shapes'
import { uid, type Store } from './store'
import { generate, newTex } from './tex'
/** What a model is made of. */
export type Side = 'n' | 'e' | 's' | 'w' | 'u' | 'd'
export type CubeFace = { uv: [number, number, number, number]; r?: number; m: number }
/** A box that stays a box: its size, where it sits from its pivot, and a piece of texture for each side. */
export type Cube = { s: V3; f: V3; i?: number; fc: Record<Side, CubeFace>; /** all sides from one unfolded box, in pixels */ bx?: [number, number]; mir?: boolean }
export type Light = { k: 'point' | 'sun' | 'spot' | 'area'; c: string; p: number; a?: number; soft?: number; cast?: boolean; w?: number; h?: number }
export type ObjKind = 'mesh' | 'cube' | 'bone' | 'light' | 'cam' | 'pic' | 'mark'
export type Obj = { n: string; k: ObjKind; up: string | null; o: number; pos: V3; rot: V3; scl: V3; hide?: boolean; lock?: boolean; col?: string; m?: string; mats?: string[]; mods?: Mod[]; auto?: number; box?: Cube; /** bones: 0 for a plain group */ len?: number; light?: Light; cam?: { fov: number; flat?: boolean; size?: number }; pic?: { t: string; op: number; front?: boolean; w: number; h: number }; noShadow?: boolean }
export type Mat = { n: string; k: 'pbr' | 'plain' | 'toon' | 'glass'; c: string; me: number; ro: number; em: string; ek: number; op: number; al: 'solid' | 'cut' | 'blend'; two: boolean; t?: string; nt?: string; nk?: number; rt?: string; mt?: string; et?: string; ot?: string; coat?: number; sheen?: number; ior?: number; vc?: boolean; rep?: [number, number] }
export type Ease = 'line' | 'soft' | 'step' | 'in' | 'out' | 'both' | 'bounce' | 'spring' | 'back'
export type Key = { t: number; v: V3; e?: Ease }
export type Chan = 'pos' | 'rot' | 'scl' | 'vis'
export type Anim = { n: string; len: number; loop: 'loop' | 'once' | 'hold'; fps: number; tr: Record<string, Partial<Record<Chan, Key[]>>> }
export type Set3 = { /** meters in one unit, for files that go elsewhere */ unit: number; step: number; big: number; turn: number; env: 'studio' | 'day' | 'sunset' | 'night' | 'plain' | 'pic'; envT?: string; ei: number; er: number; bg: string; sky: boolean; floor: boolean; expo: number; tone: 'film' | 'none' | 'soft'; /** texture size for new boxes */ px: number; kind: 'blocky' | 'smooth' }
export const SET0: Set3 = { unit: 1, step: .1, big: 1, turn: 15, env: 'studio', ei: 1, er: 0, bg: '#dfe6e8', sky: false, floor: true, expo: 1, tone: 'film', px: 64, kind: 'smooth' }
export const setsOf = (s: Store): Set3 => ({ ...SET0, ...(s.get('s') ?? {}) })
export const mat0 = (n = 'Material', c = '#c8ccd0', o: Partial<Mat> = {}): Mat => ({ n, k: 'pbr', c, me: 0, ro: .55, em: '#000000', ek: 1, op: 1, al: 'solid', two: true, ...o })
export const obj0 = (n: string, k: ObjKind, o: Partial<Obj> = {}): Obj => ({ n, k, up: null, o: 0, pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1], ...o })
export const SIDES: Side[] = ['n', 'e', 's', 'w', 'u', 'd'], SIDE_N: Record<Side, string> = { n: 'North', e: 'East', s: 'South', w: 'West', u: 'Up', d: 'Down' }
const box0 = (m = 0): Record<Side, CubeFace> => Object.fromEntries(SIDES.map(s => [s, { uv: [0, 0, 1, 1], m }])) as any
export const cube0 = (s: V3, f: V3 = [-s[0] / 2, 0, -s[2] / 2], m = 0): Cube => ({ s, f, fc: box0(m) })
/** The six places on an unfolded box, in pixels, the way Minecraft lays them out. */
export function boxUv(c: Cube, w: number, h: number, k = 1): Record<Side, CubeFace> { const [u, v] = c.bx ?? [0, 0], [X, Y, Z] = c.s.map(q => Math.floor(q * k + 1e-6)), r = (x: number, y: number, a: number, b: number): [number, number, number, number] => c.mir ? [(u + x + a) / w, (v + y) / h, (u + x) / w, (v + y + b) / h] : [(u + x) / w, (v + y) / h, (u + x + a) / w, (v + y + b) / h], m = (s: Side) => c.fc[s].m, o = { e: { uv: r(0, Z, Z, Y), m: m('e') }, n: { uv: r(Z, Z, X, Y), m: m('n') }, w: { uv: r(Z + X, Z, Z, Y), m: m('w') }, s: { uv: r(Z * 2 + X, Z, X, Y), m: m('s') }, u: { uv: r(Z, 0, X, Z), m: m('u') }, d: { uv: r(Z + X, 0, X, Z), m: m('d') } } as Record<Side, CubeFace>; { const q = o.u.uv; o.u.uv = [q[2], q[3], q[0], q[1]]; const d = o.d.uv; o.d.uv = [d[2], d[1], d[0], d[3]] } if (c.mir) [o.e.uv, o.w.uv] = [o.w.uv, o.e.uv]; return o }
/** Corners of each side: top left, top right, bottom right, bottom left, as seen from outside. */
const FC: Record<Side, [number, number, number][]> = { n: [[1, 1, 0], [0, 1, 0], [0, 0, 0], [1, 0, 0]], s: [[0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1]], e: [[1, 1, 1], [1, 1, 0], [1, 0, 0], [1, 0, 1]], w: [[0, 1, 0], [0, 1, 1], [0, 0, 1], [0, 0, 0]], u: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], d: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]] }
const cubes = new WeakMap<Cube, Mesh>()
export function cubeMesh(c: Cube): Mesh { let m = cubes.get(c); if (m) return m; const e = new EM(), i = c.i ?? 0, at = (q: number[]): V3 => [0, 1, 2].map(k => q[k] ? c.f[k] + c.s[k] + i : c.f[k] - i) as V3, id = (q: number[]) => q[0] + q[1] * 2 + q[2] * 4; for (let k = 0; k < 8; k++) e.addV(at([k & 1, k >> 1 & 1, k >> 2])); for (const s of SIDES) { const f = c.fc[s]; if (f.m < 0) continue; const [a, b, x, y] = f.uv, q = [[a, b], [x, b], [x, y], [a, y]], r = f.r ?? 0, L = FC[s], g: Face = { v: [3, 2, 1, 0].map(j => id(L[j])), t: [3, 2, 1, 0].flatMap(j => q[(j + 4 - r) % 4]), m: f.m, s: false }; e.F.push(g) } m = e.done().m; cubes.set(c, m); return m }
/** Which side of a box each of its faces is, skipping sides that are switched off. */
export const cubeSides = (c: Cube) => SIDES.filter(s => c.fc[s].m >= 0)

// ---- places ----
const D = Math.PI / 180, _e = new T.Euler(), _q = new T.Quaternion()
export const quat = (r: V3, q = new T.Quaternion()) => q.setFromEuler(_e.set(r[0] * D, r[1] * D, r[2] * D, 'ZYX')), deg = (q: T.Quaternion): V3 => { _e.setFromQuaternion(q, 'ZYX'); return [_e.x / D, _e.y / D, _e.z / D].map(v => { const r = Math.round(v * 1e4) / 1e4; return r === 0 ? 0 : r }) as V3 }
export const localM = (o: Obj, m = new T.Matrix4()) => m.compose(new T.Vector3(...o.pos), quat(o.rot, _q), new T.Vector3(...o.scl))
export function worldM(s: Store, id: string | null, m = new T.Matrix4()): T.Matrix4 { m.identity(); let n = 0; while (id && n++ < 200) { const o = s.get<Obj>('o/' + id); if (!o) break; m.premultiply(localM(o)); id = o.up } return m }
export const round = (v: number, k = 1e5) => { const r = Math.round(v * k) / k; return r === 0 ? 0 : r }
export function place(m: T.Matrix4): Pick<Obj, 'pos' | 'rot' | 'scl'> { const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); m.decompose(p, q, s); return { pos: [round(p.x), round(p.y), round(p.z)], rot: deg(q), scl: [round(s.x), round(s.y), round(s.z)] } }
export const allObjs = (s: Store) => [...s.all<Obj>('o/')]
export function kidsOf(s: Store): Map<string | null, string[]> { const m = new Map<string | null, string[]>(), all = new Map(allObjs(s)); for (const [id, o] of all) { let up = o.up && all.has(o.up) ? o.up : null; for (let q = up, n = 0; q; q = all.get(q)?.up ?? null) if (q === id || n++ > 200) { up = null; break } m.set(up, [...m.get(up) ?? [], id]) } for (const l of m.values()) l.sort((a, b) => all.get(a)!.o - all.get(b)!.o || (a < b ? -1 : 1)); return m }
export const lastO = (s: Store, up: string | null) => { let m = 0; for (const [, o] of s.all<Obj>('o/')) if (o.up === up && o.o >= m) m = o.o + 1; return m }
export const freeName = (s: Store, n: string, p = 'o/') => { const have = new Set([...s.all<{ n: string }>(p)].map(q => q[1].n)), b = n.replace(/ \d+$/, ''); if (!have.has(n)) return n; for (let i = 2; ; i++) if (!have.has(`${b} ${i}`)) return `${b} ${i}` }

/** What an object looks like before anything is stacked on it. */
export const baseOf = (s: Store, o: Obj): Mesh | null => o.k === 'cube' && o.box ? cubeMesh(o.box) : o.m ? s.get<Mesh>('m/' + o.m) ?? null : null
/** How one object finds the shape of another, moved into its own space. */
export function ctxOf(s: Store, id: string, csg: Ctx['csg'], meshOf: (id: string) => Mesh | null): Ctx { return { csg, other: q => { const o = s.get<Obj>('o/' + q); if (!o || q === id || (o.k !== 'mesh' && o.k !== 'cube') || o.mods?.some(m => m.on && m.p.with === id)) return null; const m = meshOf(q); if (!m) return null; return moved(EM.from(m), new T.Matrix4().copy(worldM(s, id)).invert().multiply(worldM(s, q))) } } }
const _v = new T.Vector3()
/** Move every corner of a mesh, turning it right side out again if that mirrored it. */
export function moved(e: EM, M: T.Matrix4): EM { e.V = e.V.map(p => _v.set(...p).applyMatrix4(M).toArray() as V3); if (M.determinant() < 0) { for (const f of e.F) rev(f); e.dirty() } return e }
/** The finished shape, worked out from scratch. */
export function finished(s: Store, id: string, csg?: Ctx['csg'], memo = new Map<string, Mesh | null>()): Mesh | null { if (memo.has(id)) return memo.get(id)!; const o = s.get<Obj>('o/' + id), b = o && baseOf(s, o); memo.set(id, null); const m = !b ? null : o!.mods?.some(q => q.on) ? evaluate(b, o!.mods, ctxOf(s, id, csg, q => finished(s, q, csg, memo))) : b; memo.set(id, m); return m }

/** The same turn, written with the angles closest to another one. */
export const near = (e: V3, r: V3): V3 => { const w = (x: V3) => x.map((v, i) => v - Math.round((v - r[i]) / 360) * 360) as V3, d = (x: V3) => x.reduce((s, v, i) => s + Math.abs(v - r[i]), 0), a = w(e), b = w([e[0] + 180, 180 - e[1], e[2] + 180]); return d(b) < d(a) - 1e-3 ? b : a }

// ---- movement ----
const ease: Record<Ease, (t: number) => number> = { line: t => t, step: () => 0, soft: t => t, in: t => t * t * t, out: t => 1 - (1 - t) ** 3, both: t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375 }, spring: t => t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - .75) * 2.0944) + 1, back: t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2 }
export const EASES: [Ease, string][] = [['line', 'Even'], ['soft', 'Flowing'], ['step', 'Jump'], ['in', 'Slow start'], ['out', 'Slow end'], ['both', 'Slow start and end'], ['bounce', 'Bounce'], ['spring', 'Spring'], ['back', 'Overshoot']]
/** The value of a track at a moment. How a key leaves is set on that key. */
export function sample(k: Key[] | undefined, t: number): V3 | null { if (!k?.length) return null; if (t <= k[0].t) return k[0].v; const n = k.length; if (t >= k[n - 1].t) return k[n - 1].v; let i = 0; while (i < n - 2 && k[i + 1].t <= t) i++; const a = k[i], b = k[i + 1], u = (t - a.t) / (b.t - a.t || 1), e = a.e ?? 'line'; if (e === 'soft') { const p = k[i - 1] ?? a, q = k[i + 2] ?? b; return [0, 1, 2].map(c => { const m0 = i > 0 ? (b.v[c] - p.v[c]) / 2 : b.v[c] - a.v[c], m1 = i + 2 < n ? (q.v[c] - a.v[c]) / 2 : b.v[c] - a.v[c], u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a.v[c] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b.v[c] + (u3 - u2) * m1 }) as V3 } const w = ease[e](u); return [0, 1, 2].map(c => a.v[c] + (b.v[c] - a.v[c]) * w) as V3 }
export function posed(o: Obj, tr: Partial<Record<Chan, Key[]>> | undefined, t: number): Obj { if (!tr) return o; const p = sample(tr.pos, t), r = sample(tr.rot, t), s = sample(tr.scl, t), v = sample(tr.vis, t); return { ...o, pos: p ? [o.pos[0] + p[0], o.pos[1] + p[1], o.pos[2] + p[2]] : o.pos, rot: r ? [o.rot[0] + r[0], o.rot[1] + r[1], o.rot[2] + r[2]] : o.rot, scl: s ? [o.scl[0] * s[0], o.scl[1] * s[1], o.scl[2] * s[2]] : o.scl, hide: v ? v[0] < .5 : o.hide } }

// ---- starting points ----
export function starter(s: Store, k: 'smooth' | 'blocky' | 'empty') {
  s.begin('New model'); const c = uid(); if (k === 'blocky') { s.set('s', { ...SET0, kind: 'blocky', unit: 1 / 16, step: 1, big: 16, turn: 22.5, env: 'plain', px: 64 }); const t = newTex(s, 'Texture', 64, 64, generate('check', { c: '#dfe6e8', d: '#c9d3d7', n: 32 }, 64, 64), true); s.set('c/' + c, mat0('Texture', '#ffffff', { ro: 1, t, al: 'cut' })); s.set('o/' + uid(), obj0('Box', 'cube', { box: { ...cube0([8, 8, 8]), fc: Object.fromEntries(SIDES.map((q, i) => [q, { uv: [(i % 3) / 8 + 0, Math.floor(i / 3) / 8, (i % 3) / 8 + 1 / 8, Math.floor(i / 3) / 8 + 1 / 8], m: 0 }])) as any }, mats: [c] })) }
  else { s.set('s', { ...SET0 }); s.set('c/' + c, mat0('Material', '#c8ccd0')); if (k === 'smooth') { const m = uid(); s.set('m/' + m, shapeMesh('cube')); s.set('o/' + uid(), obj0('Box', 'mesh', { m, mats: [c], pos: [0, .5, 0], auto: 40 })); s.set('o/' + uid(), obj0('Sun', 'light', { o: 1, pos: [3, 5, 2.5], rot: [-50, 38, 0], light: { k: 'sun', c: '#fff4e2', p: 2.4, cast: true, soft: 1 } })); s.set('o/' + uid(), obj0('Camera', 'cam', { o: 2, pos: [3.2, 2.4, 4.2], rot: [-21.5, 37.3, 0], cam: { fov: 35 } })) } } s.commit(); s.load(s.m)
}
export const sharpMesh = (m: Mesh, d = 40) => { const e = EM.from(m); hard(e, d); return e.done().m }
