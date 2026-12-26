import type { Chart } from '../office/chart'
import type { Link } from '../sheet/book'
/** A deck as plain data. Sizes are in pixels at 96 per inch, text in points. Everything is replaced, never changed in place, so undo is just an older deck. */
export type Run = { t: string; b?: boolean; i?: boolean; u?: boolean; strike?: boolean; size?: number; color?: string; font?: string; link?: string; hl?: string; base?: number; fld?: string; caps?: boolean; sp?: number; /** the theme color this follows */ cs?: string }
export type Para = { runs: Run[]; al?: 'l' | 'ctr' | 'r' | 'just'; lvl?: number; bu?: string | null; num?: string; start?: number; buC?: string; buF?: string; ls?: number; lsPt?: number; sb?: number; sa?: number; mar?: number; ind?: number; rtl?: boolean; end?: Partial<Run> }
export type Body = { paras: Para[]; anchor?: 't' | 'ctr' | 'b'; ins?: [number, number, number, number]; nowrap?: boolean; fit?: 'none' | 'shrink' | 'grow'; scale?: number; lsRed?: number; cols?: number; vert?: string }
export type Fill = { t: 'solid'; c: string; a?: number; s?: string } | { t: 'grad'; stops: { p: number; c: string; a?: number }[]; ang?: number; rad?: boolean } | { t: 'img'; m: string; tile?: boolean; a?: number } | { t: 'none' }
export type Stroke = { w: number; c: string; a?: number; dash?: string; head?: string; tail?: string; s?: string } | { w: 0 }
export type Shadow = { c: string; a: number; blur: number; dist: number; dir: number }
export type TCell = { body: Body; fill?: Fill; b?: { l?: Stroke; r?: Stroke; t?: Stroke; b?: Stroke }; rs?: number; cs?: number; skip?: boolean }
export type Table = { cols: number[]; rows: { h: number; cells: TCell[] }[]; style?: string; head?: boolean; band?: boolean; first?: boolean; last?: boolean; total?: boolean }
export type Kind = 'shape' | 'line' | 'pic' | 'table' | 'chart' | 'group' | 'video' | 'audio' | 'graph' | 'other'
export type El = { id: string; kind: Kind; name?: string; x: number; y: number; w: number; h: number; rot?: number; fh?: boolean; fv?: boolean; prst?: string; av?: Record<string, number>; path?: { d: string; w: number; h: number }; fill?: Fill; line?: Stroke; shadow?: Shadow; glow?: { c: string; r: number }; soft?: number; reflect?: boolean; body?: Body; ph?: { type: string; idx?: string; sz?: string }; m?: string; media?: string; crop?: [number, number, number, number]; op?: number; table?: Table; chart?: Chart; kids?: El[]; link?: string; alt?: string; box?: boolean; own?: boolean; svg?: string; data?: string; src?: Link; /** what a connector's ends are tied to */ ca?: [string, number]; cb?: [string, number] }
export type Anim = { el: string; cls: 'entr' | 'exit' | 'emph'; fx: string; dir?: string; on: 'click' | 'with' | 'after'; dur: number; delay?: number; by?: 'para' }
export type Trans = { fx: string; dir?: string; dur?: number; after?: number; noClick?: boolean }
export type Slide = { id: string; layout: string; bg?: Fill; els: El[]; notes?: string; trans?: Trans; anims?: Anim[]; hidden?: boolean; name?: string; noMaster?: boolean }
/** What a layout and its master draw behind a slide, and what its placeholders look like. */
export type Lvl = Omit<Para, 'runs'> & Partial<Run>
export type Layout = { id: string; name: string; bg?: Fill; back: El[]; phs: (El & { def: Lvl[]; prompt?: string })[]; type?: string; master: string; other: Lvl[] }
export type Media = { bytes: Uint8Array; mime: string; url: string }
export type Theme = { colors: Record<string, string>; major: string; minor: string; name?: string }
export type Deck = { w: number; h: number; slides: Slide[]; layouts: Layout[]; theme: Theme; media: Record<string, Media>; title?: string; loop?: boolean }
/** Ids that are also valid in the file, and random so that two people adding slides at once don't clash. */
export const slideId = () => 's' + (1000 + Math.floor(Math.random() * 2e9)), elId = (s: string) => `${s}.${1000 + Math.floor(Math.random() * 9e8)}`
export const reId = (e: El, s: string): El => ({ ...e, id: elId(s), ...(e.kids ? { kids: e.kids.map(k => reId(k, s)) } : {}) })
export const plain = (b?: Body) => b?.paras.map(p => p.runs.map(r => r.t).join('')).join('\n') ?? ''
export const para = (t: string, o: Partial<Para> = {}, r: Partial<Run> = {}): Para => ({ ...o, runs: t ? [{ t, ...r }] : [] })
export const body = (t: string, o: Partial<Body> = {}, p: Partial<Para> = {}, r: Partial<Run> = {}): Body => ({ paras: t.split('\n').map(l => para(l, p, r)), ...o })
export const PH_NAME: Record<string, string> = { title: 'Title', ctrTitle: 'Title', subTitle: 'Subtitle', body: 'Text', obj: 'Text', pic: 'Picture', chart: 'Chart', tbl: 'Table', dt: 'Date', ftr: 'Footer', sldNum: 'Slide number', media: 'Media' }
export const isTitle = (e: El) => e.ph?.type === 'title' || e.ph?.type === 'ctrTitle'
export const slideTitle = (s: Slide, i: number) => plain(s.els.find(isTitle)?.body).trim() || plain(s.els.find(e => plain(e.body).trim())?.body).trim().split('\n')[0] || `Slide ${i + 1}`
export const walk = (l: El[], f: (e: El) => void) => { for (const e of l) { f(e); if (e.kids) walk(e.kids, f) } }
/** The look a placeholder or text box starts from, level by level. */
export function defsOf(d: Deck, s: Pick<Slide, 'layout'>, e: El): Lvl[] { const l = d.layouts.find(x => x.id === s.layout); if (!l) return []; if (e.ph) { const p = phOf(l, e.ph); if (p) return p.def } return l.other }
export const phOf = (l: Layout, ph: NonNullable<El['ph']>) => { const T = (t: string) => t === 'ctrTitle' ? 'title' : t === 'obj' || t === 'subTitle' || !t ? 'body' : t; return l.phs.find(p => p.ph!.idx !== undefined && p.ph!.idx === ph.idx && ph.idx !== undefined) ?? l.phs.find(p => p.ph!.type === ph.type && ['title', 'ctrTitle', 'dt', 'ftr', 'sldNum'].includes(ph.type)) ?? l.phs.find(p => T(p.ph!.type) === T(ph.type)) }
/** Follow the theme: colors that belong to it carry its name in `s`. */
export const recolor = (f: Fill | undefined, th: Record<string, string>): Fill | undefined => f?.t === 'solid' && f.s && th[f.s] ? { ...f, c: th[f.s] } : f
