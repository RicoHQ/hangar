export { a1, colName, parseRange } from './parse'
/** Search text with * and ? as wildcards. */
export const wildRe = (q: string, whole: boolean, cs: boolean) => { const p = q.replace(/~([*?~])|[.+^${}()|[\]\\]|\*|\?/g, (m, e) => e ? '\\' + e : m === '*' ? '[\\s\\S]*?' : m === '?' ? '[\\s\\S]' : '\\' + m); return new RegExp(whole ? `^${p}$` : p, cs ? 'g' : 'gi') }
