import type { Kit } from '../office/file'
import { eq, mapDiff, pick } from '../office/merge3'
import { open, saveName, write } from './other'
import { boxName, RC, type Book, type Cell, type Sheet } from './book'
import { a1 } from './parse'

const same = (a: Cell | undefined, b: Cell | undefined) => a === b || eq(a?.f !== undefined ? { f: a.f, s: a.s } : a ?? {}, b?.f !== undefined ? { f: b.f, s: b.s } : b ?? {})
/** Two people changed the same workbook: bring their cells in, keep yours where both touched the same one. */
export function mergeBooks(t: Book, base: Book, theirs: Book): { n: number; clash: string[] } {
  const clash: string[] = []; let n = 0; t.do('Teammate’s changes', () => {
    const list = [...t.list]; for (const o of theirs.list) { const b = base.list.find(s => s.id === o.id), m = t.list.find(s => s.id === o.id); if (!b && !m) { list.push(o); n++; continue } if (!b && m) { const id = Math.max(...t.list.map(s => s.id), ...theirs.list.map(s => s.id)) + 1; list.push({ ...o, id, name: free(list, o.name) }); n++; continue } if (b && !m) continue
      const d = mapDiff(b!.cells, m!.cells, o.cells, same); for (const [k, v] of d.put) { t.put(m!, ...RC(k), v); n++ } for (const k of d.clash) clash.push(`${m!.name} ${a1(...RC(k))}`)
      for (const p of ['name', 'cols', 'rows', 'merges', 'fr', 'fc', 'grid', 'tab', 'hide', 'filter', 'cf', 'dv', 'notes', 'links', 'tables', 'sparks', 'pivots', 'protect', 'print'] as (keyof Sheet)[]) { const v = pick(strip(b![p]), strip(m![p]), strip(o[p])); if (v !== undefined && !eq(v, strip(m![p])) || v === undefined && m![p] !== undefined && !eq(strip(b![p]), strip(o[p])) && eq(strip(b![p]), strip(m![p]))) { t.set(m!, p, o[p] as never); n++ } }
      const ko = (l: Sheet['objs']) => JSON.stringify(l.map(x => ({ ...x, id: 0, raw: 0, src: 0, data: x.data?.length }))); if (ko(b!.objs) !== ko(o.objs)) { if (ko(b!.objs) === ko(m!.objs)) { t.set(m!, 'objs', o.objs.map(x => ({ ...x, raw: undefined, alt: x.kind === 'chart' ? undefined : x.alt }))); n++ } else clash.push(`${m!.name}, charts`) } }
    for (const b of base.list) if (!theirs.list.some(s => s.id === b.id)) { const i = list.findIndex(s => s.id === b.id); if (i >= 0 && list.length > 1 && !mapDiff(b.cells, b.cells, list[i].cells, same).put.length) { list.splice(i, 1); n++ } }
    const ord = (l: Sheet[]) => l.map(s => s.id).join(); if (ord(list) !== ord(t.list)) t.setB('list', list); const nm = pick(base.names, t.names, theirs.names); if (!eq(nm, t.names)) { t.setB('names', nm); n++ } })
  return { n, clash } }
const strip = (v: any): any => Array.isArray(v) ? v.map(q => q && typeof q === 'object' && 'id' in q && typeof q.id === 'number' ? { ...q, id: 0 } : q) : v
const free = (l: Sheet[], n: string) => { let q = n; for (let i = 2; l.some(s => s.name.toLowerCase() === q.toLowerCase()); i++) q = `${n.slice(0, 27)} ${i}`; return q }
export const sheetKit: Kit<Book> = { read: open, write: async (t, n) => write(t, n), dirty: t => t.dirty, mark: t => { t.saved = t.at }, watch: (t, f) => { t.subs.add(f); return () => { t.subs.delete(f) } }, merge: mergeBooks, name: saveName }
export { boxName }
