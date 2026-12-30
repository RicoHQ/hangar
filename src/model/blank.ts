import { starter } from './doc'
import { toGlb } from './io'
import { Store } from './store'
import { Texes } from './tex'
/** A new model: 0 for smooth shapes, 1 for pixel and block models. */
export async function blankModel(look = 0) { const s = new Store(); starter(s, look ? 'blocky' : 'smooth'); const t = new Texes(s), b = await toGlb(s, t); t.end(); return b }
