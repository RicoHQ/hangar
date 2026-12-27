import { ask, type Opt } from './ask'
import { calc, type Look, type Unit } from './calc'
import { grid } from './grid'
import { MathError } from '../graph/parse'
export type Job = { do: 'ask'; q: string; o: Opt } | { do: 'calc'; q: string; u: Unit; env: Record<string, string>; L: Look } | { do: 'grid'; q: string; mats: Record<string, string[][]>; vec: boolean }
/** Math runs off to the side, so a hard question never freezes the page. */
self.onmessage = (e: MessageEvent<{ id: number; j: Job }>) => { const { id, j } = e.data; try { self.postMessage({ id, a: j.do === 'ask' ? ask(j.q, j.o) : j.do === 'grid' ? grid(j.q, j.mats, j.vec) : calc(j.q, j.u, j.env, j.L) }) } catch (x) { self.postMessage({ id, err: x instanceof MathError ? x.message : 'This one is too tangled to work out here. Try a simpler form of it.', why: x instanceof MathError ? '' : String((x as Error)?.stack ?? x) }) } }
