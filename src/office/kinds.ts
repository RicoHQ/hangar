/** Files you can start from nothing: what they're called and how their names end. */
export const BLANKS = { sheet: ['Spreadsheet', 'xlsx'], slides: ['Slides', 'pptx'], word: ['Word document', 'docx'], model: ['3D model', 'glb'], data: ['Database', 'accdb'], graph: ['Graph', 'graph'], text: ['Text file', 'md'] } as const
export type Blank = keyof typeof BLANKS
