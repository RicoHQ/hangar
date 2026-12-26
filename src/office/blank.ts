import type { Blank } from './kinds'
export async function blankFile(k: Blank, name: string, look = 0): Promise<Uint8Array> {
  if (k === 'sheet') { const [{ Book }, { writeXlsx }] = await Promise.all([import('../sheet/book'), import('../sheet/xlsx')]); return writeXlsx(new Book()) }
  if (k === 'slides') { const [{ newDeck }, { LOOKS }] = await Promise.all([import('../slides/deck'), import('../slides/themes')]); return newDeck(LOOKS[look] ?? LOOKS[0]) }
  return new TextEncoder().encode(`# ${name.replace(/\.\w+$/, '')}\n`)
}
