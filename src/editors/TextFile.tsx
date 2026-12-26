import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AArrowDown, AArrowUp, Eye, Pencil, Save, WrapText } from 'lucide-react'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { ext, fileUrl, forgetUrl, must, sb, store, useLoad, type Item } from '../lib'
import { Btn, IconBtn, oops, Problem, Spinner, toast } from '../ui'
import { useProject } from '../pages/Project'

export default function TextFile({ item, bar }: { item: Item; bar: HTMLElement }) {
  const { canEdit, reload } = useProject(), md = ext(item.name) === 'md', [read, setRead] = useState(md), [text, setText] = useState(''), [was, setWas] = useState(''), [size, setSize] = useState(+(store.get('code-size') ?? 14)), [wrap, setWrap] = useState(true), [busy, setBusy] = useState(false), ref = useRef<HTMLTextAreaElement>(null)
  const x = useLoad(async () => { forgetUrl(item.storage_path!); const r = await fetch(await fileUrl(item.storage_path!), { cache: 'no-store' }); if (!r.ok) throw new Error("This file couldn't be opened."); return { t: await r.text() } }, [item.id])
  const dirty = text !== was
  useEffect(() => { if (x.data && !dirty) { setText(x.data.t); setWas(x.data.t) } }, [x.data])
  useEffect(() => { const f = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault() }; addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f) }, [dirty])
  const save = async () => { if (!dirty || busy || !canEdit) return; setBusy(true); const t = text; try { const b = new Blob([t], { type: item.mime || 'text/plain' }); must(await sb.storage.from('files').update(item.storage_path!, b, { contentType: b.type, upsert: true })); must(await sb.from('items').update({ size: b.size }).eq('id', item.id).select('id')); setWas(t); toast('Saved'); reload() } catch (e) { oops(e) } setBusy(false) }
  const big = (d: number) => setSize(s => { const n = Math.max(10, Math.min(28, s + d)); store.set('code-size', String(n)); return n })
  if (x.error) return <Problem text={x.error} retry={x.reload} />
  if (!x.data) return <Spinner />
  return <div className="textfile" onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save() } }}>
    {createPortal(<>{md && <IconBtn icon={read ? Pencil : Eye} label={read ? 'Show the text' : 'Preview'} onClick={() => setRead(!read)} />}<span className="wide-only row"><IconBtn icon={AArrowDown} label="Smaller text" onClick={() => big(-1)} /><IconBtn icon={AArrowUp} label="Bigger text" onClick={() => big(1)} /><IconBtn icon={WrapText} label="Wrap long lines" on={wrap} onClick={() => setWrap(!wrap)} /></span>{canEdit && <Btn look="main" icon={Save} disabled={!dirty || busy} onClick={save}>Save</Btn>}</>, bar)}
    {read ? <article className="prose" dir="auto" style={{ fontSize: size + 2 }} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(marked.parse(text) as string) }} />
      : <textarea ref={ref} aria-label="File contents" readOnly={!canEdit} spellCheck={false} wrap={wrap ? 'soft' : 'off'} style={{ fontSize: size }} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Tab' && !e.shiftKey && canEdit) { e.preventDefault(); document.execCommand('insertText', false, '  ') } }} />}</div>
}
