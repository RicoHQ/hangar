import wasm from 'sql.js/dist/sql-wasm.wasm?url'
import gen from './data/codes_gen.gz?url'
import leg from './data/codes_genleg.gz?url'
import empty from './data/empty.accdb.gz?url'
const U: Record<string, string> = { wasm, gen, leg, empty }
export const asset = async (n: string): Promise<Uint8Array> => { const r = await fetch(U[n]); if (!r.ok) throw new Error('Part of Hangar could not be loaded. Check your connection and try again.'); return new Uint8Array(await r.arrayBuffer()) }
