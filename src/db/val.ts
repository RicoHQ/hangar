import type { Field } from './accdb'
import type { V } from './engine'
import { dateOf, isoOf } from './dialect'
/** How values look in a table, and how typed text turns into values. */
const NUM = new Set(['byte', 'int', 'long', 'big', 'money', 'float', 'double', 'decimal']), WHOLE: Record<string, [number, number]> = { byte: [0, 255], int: [-32768, 32767], long: [-2147483648, 2147483647] }
export const isNum = (f?: Pick<Field, 'type'>) => !!f && NUM.has(f.type)
export const linkOf = (v: V): { text: string; url: string } => { const [a, b] = String(v ?? '').split('#'), u = (b || a).trim(), url = /^[a-z][a-z\d+.-]*:/i.test(u) ? u : /@/.test(u) ? 'mailto:' + u : 'https://' + u; return { text: (a || b || '').replace(/^mailto:/i, ''), url: /^(https?|mailto|tel|ftp):/i.test(url) ? url : '' } }
export function showVal(v: V, f?: Pick<Field, 'type' | 'scale'>): string {
  if (v === null || v === undefined) return ''; if (v instanceof Uint8Array) return blobName(v); switch (f?.type) {
    case 'bool': return v && v !== '0' ? 'Yes' : 'No'
    case 'date': { if (typeof v === 'number') return String(v); const m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d)(?::(\d\d))?)?/.exec(v); if (!m) return v; const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)); if (m[1] === '1899') return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + (m[4] && m[4] + m[5] + (m[6] ?? '00') !== '000000' ? ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', ...(m[6] && m[6] !== '00' ? { second: '2-digit' } : {}) }) : '') }
    case 'money': return typeof v === 'number' || !Number.isNaN(+v) ? (+v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : v
    case 'float': return typeof v === 'number' ? String(+v.toPrecision(7)) : v
    case 'link': return linkOf(v).text
    case 'attach': return ''
  } return typeof v === 'number' && !Number.isInteger(v) ? String(+v.toPrecision(15)) : String(v) }
/** Text to put in the box when a value is edited. */
export const editVal = (v: V, f?: Pick<Field, 'type'>): string => v === null || v === undefined || v instanceof Uint8Array ? '' : f?.type === 'link' ? linkOf(v).url ? String(v).replace(/^#(.*)#$/, '$1') : String(v) : f?.type === 'bool' ? v && v !== '0' ? 'Yes' : 'No' : String(v)
export function readVal(t: string, f: Pick<Field, 'type' | 'size' | 'name' | 'scale'>): V {
  const s = t.trim(); if (f.type === 'text' || f.type === 'memo') { if (t === '') return null; if (f.type === 'text' && f.size && t.length > f.size) throw new Error(`“${f.name}” holds up to ${f.size} characters. This has ${t.length}.`); return t } if (!s) return null
  if (f.type === 'bool') { if (/^(yes|y|true|on|1|-1|x|✓)$/i.test(s)) return 1; if (/^(no|n|false|off|0)$/i.test(s)) return 0; throw new Error(`“${f.name}” is yes or no.`) }
  if (NUM.has(f.type)) { const c = s.replace(/[\s$€£¥]/g, ''), n = +(/,\d{1,2}$/.test(c) && !c.includes('.') && !/,\d{3}/.test(c) ? c.replace(',', '.') : c.replace(/,/g, '')) / (/%$/.test(c) ? 1 : 1), q = /%$/.test(c) ? +c.slice(0, -1) / 100 : n; if (!Number.isFinite(q)) throw new Error(`“${f.name}” is a number. “${s}” isn't one.`); const w = WHOLE[f.type]; if (w) { const r = Math.round(q); if (r < w[0] || r > w[1]) throw new Error(`“${f.name}” holds whole numbers from ${w[0].toLocaleString()} to ${w[1].toLocaleString()}.`); return r } if (f.type === 'big') return Math.round(q); if (f.type === 'money') return Math.round(q * 1e4) / 1e4; if (f.type === 'decimal' && f.scale !== undefined) return +q.toFixed(Math.min(20, f.scale)); return q }
  if (f.type === 'date') { const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d\d)(?::(\d\d))?)?$/.exec(s), p2 = (x: any) => String(x).padStart(2, '0'); if (m) { const d = `${m[1]}-${p2(m[2])}-${p2(m[3])}`; if (Number.isNaN(+new Date(d))) throw new Error(`“${s}” isn't a date.`); return m[4] && +m[4] + +m[5] + +(m[6] ?? 0) ? `${d} ${p2(m[4])}:${m[5]}:${m[6] ?? '00'}` : d } if (/^(today|now)$/i.test(s)) { const n = new Date(); return isoOf(/now/i.test(s) ? n : new Date(n.getFullYear(), n.getMonth(), n.getDate())) } const o = local(s) ?? dateOf(s); if (!o || Number.isNaN(+o)) throw new Error(`“${s}” isn't a date Hangar can read. Try 2026-01-31.`); return isoOf(o) }
  if (f.type === 'link') return s.includes('#') ? s : `#${s}#`
  if (f.type === 'guid') { const g = s.replace(/[{}]/g, '').toUpperCase(); if (!/^[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}$/.test(g)) throw new Error('A unique ID looks like 3F2504E0-4F89-11D3-9A0C-0305E82C3301.'); return `{${g}}` }
  return t }
/** 3/4/2026 the way this person's own region writes it. */
const dayFirst = (() => { const p = new Intl.DateTimeFormat().formatToParts(new Date(2026, 11, 25)).filter(x => x.type === 'day' || x.type === 'month'); return p[0]?.type === 'day' })()
const local = (s: string): Date | null => { const m = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{2,4})(?:,?\s+(\d{1,2}):(\d\d)(?::(\d\d))?\s*(am|pm)?)?$/i.exec(s); if (!m) return null; let [d, mo] = dayFirst ? [+m[1], +m[2]] : [+m[2], +m[1]]; if (mo > 12) [d, mo] = [mo, d]; const y = +m[3] < 30 ? 2000 + +m[3] : +m[3] < 100 ? 1900 + +m[3] : +m[3], h = m[4] ? +m[4] % (m[7] ? 12 : 24) + (/pm/i.test(m[7] ?? '') ? 12 : 0) : 0, o = new Date(y, mo - 1, d, h, +(m[5] ?? 0), +(m[6] ?? 0)); return o.getMonth() === mo - 1 ? o : null }

// ---- pictures and files inside a record ----
const SIG: [string, string, number[]][] = [['image/png', 'png', [0x89, 0x50, 0x4e, 0x47]], ['image/jpeg', 'jpg', [0xff, 0xd8, 0xff]], ['image/gif', 'gif', [0x47, 0x49, 0x46, 0x38]], ['application/pdf', 'pdf', [0x25, 0x50, 0x44, 0x46]], ['application/zip', 'zip', [0x50, 0x4b, 3, 4]], ['image/webp', 'webp', [0x52, 0x49, 0x46, 0x46]]]
/** The file inside, also when Access wrapped it in an object of its own. */
export function blobKind(b: Uint8Array): { mime: string; ext: string; data: Uint8Array } | null { const n = Math.min(b.length - 4, 4096); for (let i = 0; i <= n; i++) for (const [mime, e, s] of SIG) if (b[i] === s[0] && s.every((x, j) => b[i + j] === x) && (e !== 'webp' || b[i + 8] === 0x57)) return { mime, ext: e, data: b.subarray(i) }; for (let i = 0; i <= n; i++) if (b[i] === 0x42 && b[i + 1] === 0x4d && b.length > i + 54) { const v = new DataView(b.buffer, b.byteOffset + i), size = v.getUint32(2, true); if (size > 54 && size <= b.length - i && v.getUint32(14, true) === 40) return { mime: 'image/bmp', ext: 'bmp', data: b.subarray(i, i + size) } } return null }
export const blobName = (b: Uint8Array) => { const k = blobKind(b), z = b.length < 1000 ? `${b.length} B` : b.length < 1e6 ? `${Math.round(b.length / 1e3)} KB` : `${(b.length / 1e6).toFixed(1)} MB`; return `${k ? k.mime.startsWith('image') ? 'Picture' : k.ext.toUpperCase() : 'File'}, ${z}` }
