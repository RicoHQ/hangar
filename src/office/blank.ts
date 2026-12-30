import type { Blank } from './kinds'
export async function blankFile(k: Blank, name: string, look = 0): Promise<Uint8Array> {
  if (k === 'sheet') { const [{ Book }, { writeXlsx }] = await Promise.all([import('../sheet/book'), import('../sheet/xlsx')]); return writeXlsx(new Book()) }
  if (k === 'slides') { const [{ newDeck }, { LOOKS }] = await Promise.all([import('../slides/deck'), import('../slides/themes')]); return newDeck(LOOKS[look] ?? LOOKS[0]) }
  if (k === 'graph') return new TextEncoder().encode(JSON.stringify((await import('../graph/doc')).blankGraph()))
  if (k === 'model') return (await import('../model/blank')).blankModel(look)
  if (k === 'data') return (await import('../db/engine')).emptyAccess()
  if (k === 'word') return (await import('../word/docx')).blankDocx()
  return new TextEncoder().encode(`# ${name.replace(/\.\w+$/, '')}\n`)
}
