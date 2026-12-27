import { getSchema, type Editor } from '@tiptap/core'
import { Node as PN } from '@tiptap/pm/model'
import type { Kit } from '../office/file'
import { eq, pick, textMerge } from '../office/merge3'
import { toast } from '../ui'
import { sigOf, stamp, writeDocx, type J, type Word } from './docx'
import { anyToWord } from './conv'
import { deco, Pic, wordKit } from './schema'
export class WordDoc { ed: Editor | null = null; n = 0; saved = 0; subs = new Set<() => void>(); json: J; constructor(public w: Word) { w.doc = norm(w, w.doc); stamp(w, w.doc); this.json = w.doc } get doc(): J { return this.ed && !this.ed.isDestroyed ? this.ed.getJSON() as J : this.json } touch() { this.n++; for (const f of this.subs) f() }
  /** Put a whole new version in, changing only the part that differs. */
  put(j: J, undo = false) { this.json = j; const ed = this.ed; if (!ed || ed.isDestroyed) return this.touch(); const a = ed.state.doc, b = PN.fromJSON(ed.schema, j), s = a.content.findDiffStart(b.content); if (s === null) return; let { a: x, b: y } = a.content.findDiffEnd(b.content as any)!; const o = s - Math.min(x, y); if (o > 0) { x += o; y += o } const tr = ed.state.tr.replace(s, x, b.slice(s, y)); tr.setMeta('plain', true).setMeta('addToHistory', undo); ed.view.dispatch(tr) } }
let S: ReturnType<typeof getSchema> | null = null
export const norm = (w: Word, j: J): J => { S ??= getSchema([...wordKit(w, () => {}), Pic]); return PN.fromJSON(S, j).toJSON() as J }
const line = (j: J) => { const s = (v: any): any => Array.isArray(v) ? v.map(s) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => k !== 'o' && v[k] !== null && v[k] !== undefined).map(k => [k, s(v[k])])) : v; return JSON.stringify(s(j)) }
export const wordKit2: Kit<WordDoc> = {
  read: async (b, n) => new WordDoc(await anyToWord(b, n)), write: async t => { const d = t.doc; const b = writeDocx(t.w, d); return b }, dirty: t => t.n !== t.saved, mark: t => { t.saved = t.n; for (const f of t.subs) f() }, watch: (t, f) => { t.subs.add(f); return () => t.subs.delete(f) },
  name: n => /\.(docx|docm|dotx|dotm)$/i.test(n) ? n : n.replace(/\.\w+$/, '') + '.docx',
  merge(t, B, T) { const w = t.w, tw = T.w, mine = (t.doc.content ?? []), was = new Map(mine.map(j => [line(j), j])), ren = new Map<string, string>(); let n = 0
    // pictures that both added under the same name
    for (const [k, v] of tw.pics) { const m = w.pics.get(k); if (!m) w.pics.set(k, v); else if (m.bytes.length !== v.bytes.length || m.bytes.some((x, i) => x !== v.bytes[i])) { const [, a, e] = /^(.*)\.(\w+)$/.exec(k)!; let i = 1; while (w.pics.has(`${a}t${i}.${e}`) || tw.pics.has(`${a}t${i}.${e}`)) i++; ren.set(k, `${a}t${i}.${e}`) } }
    // my new pictures move out of the way of theirs, because their file becomes the base
    const mineRen = new Map<string, string>(); for (const [k, nk] of ren) { mineRen.set(k, nk); w.pics.set(nk, w.pics.get(k)!); w.pics.set(k, tw.pics.get(k)!) }
    // lists: mine that are new get numbers that theirs doesn't use
    const nr = new Map<string, string>(), add: string[] = []; for (const id of w.newNums) { let k = id; if (tw.nums.has(k)) { let i = 1; while (tw.nums.has(String(i)) || w.nums.has(String(i)) || add.includes(String(i))) i++; k = String(i) } nr.set(id, k); add.push(k) } const lv = new Map(w.newNums.map(id => [nr.get(id)!, w.nums.get(id)!])); w.nums = new Map(tw.nums); w.numAbs = new Map(tw.numAbs); for (const [k, v] of lv) { w.nums.set(k, v); w.numAbs.set(k, 'new' + k) } w.newNums = add
    const fix = (j: J): J => { let a = j.attrs; if (j.type === 'pic' && mineRen.has(a!.src) && !B.w.pics.has(a!.src)) a = { ...a, src: mineRen.get(a!.src)! }; if (a?.num && nr.has(a.num) && nr.get(a.num) !== a.num) a = { ...a, num: nr.get(a.num) }; return a === j.attrs && !j.content ? j : { ...j, ...(a ? { attrs: a } : {}), ...(j.content ? { content: j.content.map(fix) } : {}) } }
    const ml = mine.map(j => { const f = fix(j), k = line(f); was.set(k, f); return k }), bl = (B.json.content ?? []).map(line), tl = (T.json.content ?? []).map(line), r = textMerge(bl.join('\n'), ml.join('\n'), tl.join('\n')), off = w.raws.length; const tj = new Map((T.json.content ?? []).map(j => [line(j), j]))
    w.raws.push(...tw.raws); w.sigs.push(...tw.sigs); const sh = (j: J): J => ({ ...j, ...(j.attrs && typeof j.attrs.o === 'number' ? { attrs: { ...j.attrs, o: j.attrs.o + off } } : {}), ...(j.content ? { content: j.content.map(sh) } : {}) }), out = r.text.split('\n').filter(Boolean).map(l => was.get(l) ?? (n++, sh(tj.get(l)!))); n = Math.max(n, ml.length !== out.length || out.some((j, i) => line(j) !== ml[i]) ? 1 : 0)
    w.p = { ...tw.p }; for (const [k, v] of w.pics) if (!/^https:/.test(k)) w.p[k] = v.bytes; w.root = tw.root; w.head = tw.head; w.styles = tw.styles; const cl: string[] = []; for (const k of ['head', 'foot'] as const) { const v = pick(B.w.hf[k], w.hf[k], tw.hf[k], () => cl.push(k === 'head' ? 'the header' : 'the footer')); if (!eq(v, w.hf[k])) { w.hf[k] = v; w.ch.delete(k); n++ } } w.hfAt = tw.hfAt; const pg = pick(B.w.page, w.page, tw.page, () => cl.push('the page size')); if (!eq(pg, w.page)) { w.page = pg; w.ch.delete('page'); n++ } if (!w.ch.has('page')) w.sect = tw.sect; const nk = new Set(w.notes.map(x => x.id)); for (const q of tw.notes) if (!nk.has(q.id)) { w.notes.push(q); n++ }
    if (n) { const was0 = t.n === t.saved; t.put({ type: 'doc', content: out.length ? out : [{ type: 'paragraph' }] }); if (was0) t.saved = t.n; t.ed?.view.dispatch(t.ed.state.tr.setMeta(deco, 1)); if (r.clash) setTimeout(() => toast('You both changed the same paragraph. Both versions are in the document.'), 50) } return { n, clash: cl } } }
export const same = sigOf
