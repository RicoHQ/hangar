import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EditorContent, Extension, NodeViewWrapper, ReactNodeViewRenderer, useEditor, type Editor, type NodeViewProps } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import FontFamily from '@tiptap/extension-font-family'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import LinkX from '@tiptap/extension-link'
import ImageX from '@tiptap/extension-image'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import Placeholder from '@tiptap/extension-placeholder'
import Sub from '@tiptap/extension-subscript'
import Sup from '@tiptap/extension-superscript'
import Count from '@tiptap/extension-character-count'
import Collaboration from '@tiptap/extension-collaboration'
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, Code, Download, Highlighter, ImagePlus, Indent, Italic, Link2, List, ListChecks, ListOrdered, Minus, Outdent, Printer, Quote, Redo2, RemoveFormatting, SquareCode, Strikethrough, Subscript, Superscript, Table2, Underline as Under, Undo2 } from 'lucide-react'
import { fileUrl, putFile, saveBlob, useFileUrl, type Item } from '../lib'
import { Avatar, askText, IconBtn, oops, Pop, Problem, Spinner, Swatches, useMenu } from '../ui'
import { useApp } from '../App'
import { useProject } from '../pages/Project'
import { useCollab, type Collab } from '../collab'

export const FONTS: [string, string][] = [['Figtree', 'Figtree Variable'], ['Inter', 'Inter Variable'], ['Nunito', 'Nunito Variable'], ['Lora', 'Lora Variable'], ['Playfair', 'Playfair Display Variable'], ['Handwriting', 'Caveat Variable'], ['Monospace', 'JetBrains Mono Variable'], ['Arial', 'Arial'], ['Georgia', 'Georgia'], ['Times', 'Times New Roman'], ['Verdana', 'Verdana'], ['Courier', 'Courier New']]
const SIZES = [10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 80], INKS = ['#d92d20', '#d9480f', '#b7791f', '#0b8a5f', '#0a7f96', '#2f6fed', '#5b4bd6', '#b3267a', '#6b7f87'], MARKS = ['#ffe27a', '#ffc9a8', '#ffc2d6', '#bfe8c9', '#b9e3ee', '#c9d6ff', '#e0d0fb', '#d5dde0']

const TextLook = Extension.create({ name: 'textLook', addGlobalAttributes() { return [
  { types: ['textStyle'], attributes: { fontSize: { default: null, parseHTML: e => e.style.fontSize || null, renderHTML: a => a.fontSize ? { style: `font-size:${a.fontSize}` } : {} } } },
  { types: ['paragraph', 'heading'], attributes: { lineHeight: { default: null, parseHTML: e => e.style.lineHeight || null, renderHTML: a => a.lineHeight ? { style: `line-height:${a.lineHeight}` } : {} }, dir: { default: null, parseHTML: () => null, renderHTML: () => ({ dir: 'auto' }) } } }] } })
function Pic({ node, selected, updateAttributes, editor }: NodeViewProps) {
  const { url, error } = useFileUrl(node.attrs.path), ref = useRef<HTMLImageElement>(null), [w, setW] = useState<number | null>(null)
  const grab = (e: React.PointerEvent) => { e.preventDefault(); const x0 = e.clientX, w0 = ref.current!.offsetWidth, full = ref.current!.closest('.ProseMirror')!.clientWidth; let pct = 100
    const mv = (m: PointerEvent) => { pct = Math.round(Math.max(10, Math.min(100, (w0 + m.clientX - x0) / full * 100))); setW(pct) }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); setW(null); updateAttributes({ width: pct }) }; addEventListener('pointermove', mv); addEventListener('pointerup', up) }
  return <NodeViewWrapper className={`pic ${selected ? 'sel' : ''}`} style={{ width: `${w ?? node.attrs.width ?? 100}%` }} data-drag-handle>{error ? <p className="error">This image is missing.</p> : <img ref={ref} src={url ?? (/^https:/.test(node.attrs.src ?? '') ? node.attrs.src : undefined)} alt={node.attrs.alt ?? ''} />}{editor.isEditable && <span className="grab" onPointerDown={grab} aria-hidden />}</NodeViewWrapper>
}
const Picture = ImageX.extend({ addAttributes() { return { ...this.parent?.(), path: { default: null, parseHTML: e => e.getAttribute('data-path'), renderHTML: a => a.path ? { 'data-path': a.path } : {} }, width: { default: null, parseHTML: e => parseInt(e.style.width) || null, renderHTML: a => a.width ? { style: `width:${a.width}%` } : {} } } }, addNodeView() { return ReactNodeViewRenderer(Pic) } })

export default function DocEditor({ item, bar }: { item: Item; bar: HTMLElement }) {
  const { me } = useApp(), { canEdit } = useProject(), c = useCollab(item.id, me, canEdit && !item.trashed_at)
  if (c?.error) return <Problem text={c.error} />
  if (!c?.ready) return <Spinner label="Opening doc" />
  return <><Presence c={c} bar={bar} canEdit={canEdit} /><Body c={c} item={item} bar={bar} canEdit={canEdit && !item.trashed_at} /></>
}
export function Presence({ c, bar, canEdit }: { c: Collab; bar: HTMLElement; canEdit: boolean }) {
  return createPortal(<><span className="stack" aria-label="Also here">{c.people.slice(0, 4).map(p => <Avatar key={p.id} p={p} size={28} />)}</span>{canEdit ? <span className={`save ${c.state}`} role="status">{{ saved: 'Saved', saving: 'Saving', offline: 'Not saved, retrying' }[c.state]}</span> : <span className="save">View only</span>}</>, bar)
}
function Body({ c, item, bar, canEdit }: { c: Collab; item: Item; bar: HTMLElement; canEdit: boolean }) {
  const pick = useRef<HTMLInputElement>(null), edRef = useRef<Editor | null>(null), { open, menu } = useMenu()
  const addPics = async (files: File[], pos?: number) => { for (const f of files) try { const path = await putFile(item.project_id, item.id, f, f.name || 'image.png'), ed = edRef.current!; ed.chain().focus().insertContentAt(pos ?? ed.state.selection.to, { type: 'image', attrs: { path, alt: f.name } }).run() } catch (e) { oops(e) } }
  const pics = (d?: DataTransfer | null) => [...(d?.files ?? [])].filter(f => f.type.startsWith('image/'))
  const ed = useEditor({ editable: canEdit, extensions: [StarterKit.configure({ history: false }), Underline, TextStyle, Color, FontFamily, TextLook, Highlight.configure({ multicolor: true }), TextAlign.configure({ types: ['heading', 'paragraph'] }), LinkX.configure({ openOnClick: !canEdit, protocols: ['mailto'], HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }), Picture, TaskList, TaskItem.configure({ nested: true }), Table.configure({ resizable: true }), TableRow, TableHeader, TableCell, Sub, Sup, Count, Placeholder.configure({ placeholder: 'Start writing' }), Collaboration.configure({ document: c.doc, field: 'doc' })],
    editorProps: { attributes: { class: 'prose', 'aria-label': 'Document', dir: 'auto' }, handlePaste: (_v, e) => { const f = pics(e.clipboardData); if (!f.length || e.clipboardData?.getData('text/html')) return false; addPics(f); return true }, handleDrop: (v, e) => { const f = pics(e.dataTransfer); if (!f.length) return false; e.preventDefault(); addPics(f, v.posAtCoords({ left: e.clientX, top: e.clientY })?.pos); return true } } }, [c])
  edRef.current = ed
  if (!ed) return null
  const html = async () => { const d = new DOMParser().parseFromString(ed.getHTML(), 'text/html')
    for (const i of d.querySelectorAll<HTMLImageElement>('img[data-path]')) { try { const b = await (await fetch(await fileUrl(i.dataset.path!))).blob(); i.src = await new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsDataURL(b) }) } catch {} i.removeAttribute('data-path') }
    const t = d.createElement('title'); t.textContent = item.name
    return `<!doctype html><html><head><meta charset="utf-8">${t.outerHTML}<style>body{font:16px/1.6 Figtree,Calibri,Arial,sans-serif;max-width:760px;margin:40px auto;padding:0 20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:6px 9px;text-align:start}img{max-width:100%}blockquote{border-inline-start:3px solid #999;margin-inline:0;padding-inline-start:14px}pre{background:#eee;padding:12px}ul[data-type=taskList]{list-style:none;padding:0}ul[data-type=taskList] li{display:flex;gap:8px}</style></head><body>${d.body.innerHTML}</body></html>` }
  const out = async (kind: 'html' | 'txt') => saveBlob(kind === 'txt' ? new Blob([ed.getText({ blockSeparator: '\n\n' })], { type: 'text/plain' }) : new Blob(['\ufeff', await html()], { type: 'text/html' }), `${item.name}.${kind}`)
  const docx = async () => { try { const [{ blankDocx, readDocx, writeDocx }, { fromHtml }] = await Promise.all([import('../word/docx'), import('../word/conv')]), w = readDocx(blankDocx()), l = fromHtml(await html(), w); saveBlob(new Blob([writeDocx(w, { type: 'doc', content: l.length ? l : [{ type: 'paragraph' }] }) as BlobPart]), `${item.name}.docx`) } catch (e) { oops(e) } }
  return <div className="doc">{canEdit && <Tools ed={ed} pick={() => pick.current!.click()} />}
    {createPortal(<IconBtn icon={Download} label="Export or print" onClick={e => open(e, [{ label: 'Word document', icon: Download, run: docx }, { label: 'Web page (HTML)', icon: Download, run: () => out('html') }, { label: 'Plain text', icon: Download, run: () => out('txt') }, '-', { label: 'Print or save as PDF', icon: Printer, run: () => setTimeout(print, 100) }])} />, bar)}{menu}
    <input ref={pick} type="file" accept="image/*" multiple hidden onChange={e => { addPics([...e.target.files!]); e.target.value = '' }} />
    <div className="doc-scroll" onClick={e => { if (e.target === e.currentTarget && canEdit) ed.commands.focus('end') }}><EditorContent editor={ed} className="paper" /><p className="count dim">{ed.storage.characterCount.words()} words, {ed.storage.characterCount.characters()} characters</p></div></div>
}
function Tools({ ed, pick }: { ed: Editor; pick: () => void }) {
  const [, tick] = useState(0); useEffect(() => { const f = () => tick(n => n + 1); ed.on('transaction', f); return () => { ed.off('transaction', f) } }, [ed])
  const { open, menu } = useMenu(), ts = ed.getAttributes('textStyle'), run = () => ed.chain().focus(), size = parseInt(ts.fontSize) || 0, level = [1, 2, 3].find(l => ed.isActive('heading', { level: l }))
  const B = ({ icon, label, on, act, off }: { icon: any; label: string; on?: boolean; act: () => void; off?: boolean }) => <IconBtn icon={icon} size={18} label={label} on={on} disabled={off} onMouseDown={e => e.preventDefault()} onClick={act} />
  const link = async () => { const cur = ed.getAttributes('link').href ?? '', u = await askText('Link', 'Web address', cur || 'https://', 'Save'); if (u === null) return; const v = u.trim(); if (!v || v === 'https://') run().extendMarkRange('link').unsetLink().run(); else { const href = /^(https?:|mailto:)/i.test(v) ? v : 'https://' + v; if (ed.state.selection.empty && !cur) run().insertContent({ type: 'text', text: v, marks: [{ type: 'link', attrs: { href } }] }).run(); else run().extendMarkRange('link').setLink({ href }).run() } }
  const inList = ed.isActive('taskList') ? 'taskItem' : 'listItem', canIn = ed.can().sinkListItem(inList), canOut = ed.can().liftListItem(inList)
  return <div className="tools" role="toolbar" aria-label="Formatting">
    <B icon={Undo2} label="Undo" act={() => run().undo().run()} /><B icon={Redo2} label="Redo" act={() => run().redo().run()} /><hr />
    <select aria-label="Text style" value={level ?? 0} onChange={e => { const l = +e.target.value as any; l ? run().setHeading({ level: l }).run() : run().setParagraph().run() }}><option value={0}>Body</option><option value={1}>Title</option><option value={2}>Heading</option><option value={3}>Subheading</option></select>
    <select aria-label="Font" className="font" value={(ts.fontFamily ?? '').replace(/["']/g, '')} onChange={e => e.target.value ? run().setFontFamily(e.target.value).run() : run().unsetFontFamily().run()}><option value="">Default font</option>{FONTS.map(([n, f]) => <option key={f} value={f} style={{ fontFamily: f }}>{n}</option>)}</select>
    <select aria-label="Font size" value={size} onChange={e => +e.target.value ? run().setMark('textStyle', { fontSize: e.target.value + 'px' }).run() : run().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run()}><option value={0}>Size</option>{[...new Set([...SIZES, size])].filter(Boolean).sort((a, b) => a - b).map(s => <option key={s}>{s}</option>)}</select><hr />
    <B icon={Bold} label="Bold" on={ed.isActive('bold')} act={() => run().toggleBold().run()} /><B icon={Italic} label="Italic" on={ed.isActive('italic')} act={() => run().toggleItalic().run()} /><B icon={Under} label="Underline" on={ed.isActive('underline')} act={() => run().toggleUnderline().run()} /><B icon={Strikethrough} label="Strikethrough" on={ed.isActive('strike')} act={() => run().toggleStrike().run()} />
    <Pop label="Text color" button={<span className="ink" style={{ '--ink': ts.color ?? 'currentColor' } as any}><Baseline size={18} /></span>}>{close => <Swatches value={ts.color ?? ''} colors={INKS} onPick={v => run().setColor(v).run()} extra={<button className="text" onClick={() => { run().unsetColor().run(); close() }}>Default color</button>} />}</Pop>
    <Pop label="Highlight" button={<span className="ink" style={{ '--ink': ed.getAttributes('highlight').color ?? 'transparent' } as any}><Highlighter size={18} /></span>}>{close => <Swatches value={ed.getAttributes('highlight').color ?? ''} colors={MARKS} onPick={v => run().setHighlight({ color: v }).run()} extra={<button className="text" onClick={() => { run().unsetHighlight().run(); close() }}>No highlight</button>} />}</Pop><hr />
    <B icon={AlignLeft} label="Align left" on={ed.isActive({ textAlign: 'left' })} act={() => run().setTextAlign('left').run()} /><B icon={AlignCenter} label="Center" on={ed.isActive({ textAlign: 'center' })} act={() => run().setTextAlign('center').run()} /><B icon={AlignRight} label="Align right" on={ed.isActive({ textAlign: 'right' })} act={() => run().setTextAlign('right').run()} /><B icon={AlignJustify} label="Justify" on={ed.isActive({ textAlign: 'justify' })} act={() => run().setTextAlign('justify').run()} />
    <select aria-label="Line spacing" value={ed.getAttributes(level ? 'heading' : 'paragraph').lineHeight ?? ''} onChange={e => run().updateAttributes(level ? 'heading' : 'paragraph', { lineHeight: e.target.value || null }).run()}><option value="">Spacing</option>{['1', '1.25', '1.5', '2', '2.5'].map(n => <option key={n}>{n}</option>)}</select><hr />
    <B icon={List} label="Bullet list" on={ed.isActive('bulletList')} act={() => run().toggleBulletList().run()} /><B icon={ListOrdered} label="Numbered list" on={ed.isActive('orderedList')} act={() => run().toggleOrderedList().run()} /><B icon={ListChecks} label="Checklist" on={ed.isActive('taskList')} act={() => run().toggleTaskList().run()} /><B icon={Outdent} label="Outdent" off={!canOut} act={() => run().liftListItem(inList).run()} /><B icon={Indent} label="Indent" off={!canIn} act={() => run().sinkListItem(inList).run()} /><hr />
    <B icon={Link2} label="Link" on={ed.isActive('link')} act={link} /><B icon={ImagePlus} label="Image" act={pick} />
    <IconBtn icon={Table2} size={18} label="Table" on={ed.isActive('table')} onMouseDown={e => e.preventDefault()} onClick={e => ed.isActive('table') ? open(e, [{ label: 'Add row below', run: () => run().addRowAfter().run() }, { label: 'Add column after', run: () => run().addColumnAfter().run() }, { label: 'Merge or split cells', run: () => run().mergeOrSplit().run() }, '-', { label: 'Delete row', run: () => run().deleteRow().run() }, { label: 'Delete column', run: () => run().deleteColumn().run() }, { label: 'Delete table', danger: true, run: () => run().deleteTable().run() }]) : run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
    <B icon={Quote} label="Quote" on={ed.isActive('blockquote')} act={() => run().toggleBlockquote().run()} /><B icon={Code} label="Inline code" on={ed.isActive('code')} act={() => run().toggleCode().run()} /><B icon={SquareCode} label="Code block" on={ed.isActive('codeBlock')} act={() => run().toggleCodeBlock().run()} /><B icon={Minus} label="Divider" act={() => run().setHorizontalRule().run()} />
    <B icon={Subscript} label="Subscript" on={ed.isActive('subscript')} act={() => run().unsetSuperscript().toggleSubscript().run()} /><B icon={Superscript} label="Superscript" on={ed.isActive('superscript')} act={() => run().unsetSubscript().toggleSuperscript().run()} /><B icon={RemoveFormatting} label="Clear formatting" act={() => run().unsetAllMarks().clearNodes().run()} />{menu}</div>
}
