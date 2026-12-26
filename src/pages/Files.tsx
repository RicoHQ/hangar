import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Aperture, ArrowUpDown, Check, Copy, Download, EllipsisVertical, FilePlus2, FolderInput, FolderPlus, Image, LayoutGrid, List, Mic, MonitorUp, PenTool, Pencil, Play, Plus, RotateCcw, Search, Star, Trash2, Upload, X } from 'lucide-react'
import { ago, bytes, deleteForever, download, duplicate, ext, fileUrl, guessMime, kindOf, must, sb, store, uploadItem, useFileUrl, useLoad, type Item } from '../lib'
import { askText, Btn, confirmDo, Empty, ICONS, IconBtn, KIND_NAME, KindIcon, Modal, oops, toast, useMenu, type MenuItem } from '../ui'
import { useApp } from '../App'
import { useProject } from './Project'
import { Mk } from '../photo/New'
import { Recorder } from '../recorder'
import { BLANKS, type Blank } from '../office/kinds'

// ---- upload queue, shared so uploads keep going while you move around ----
type Up = { id: number; name: string; p: number; err?: string; stop: AbortController }
let ups: Up[] = []; const subs = new Set<() => void>(), tell = () => subs.forEach(f => f())
export async function uploadAll(projectId: string, parent: string | null, files: File[]) {
  const jobs = files.map((f, i) => ({ f, u: { id: Date.now() + i + Math.random(), name: f.name, p: 0, stop: new AbortController() } as Up }))
  ups = [...ups, ...jobs.map(j => j.u)]; tell()
  let ok = 0
  const work = async () => { for (let j; (j = jobs.shift());) { const { f, u } = j; if (u.stop.signal.aborted) continue
    try { await uploadItem(projectId, parent, f, f.name, p => { u.p = p; tell() }, u.stop.signal); ok++; ups = ups.filter(x => x !== u) } catch (e: any) { u.err = e.message } tell() } }
  await Promise.all([work(), work(), work()])
  if (ok) toast(ok === 1 ? `Uploaded ${files.length === 1 ? files[0].name : '1 file'}` : `Uploaded ${ok} files`)
}
addEventListener('beforeunload', e => { if (ups.some(u => !u.err)) e.preventDefault() })
function Uploads() {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick(n => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  if (!ups.length) return null
  return <div className="uploads" role="status">{ups.map(u => <div key={u.id}><span className="grow" dir="auto">{u.name}{u.err ? <small className="error">{u.err}</small> : <progress max={1} value={u.p} />}</span><IconBtn icon={X} size={16} label={u.err ? 'Dismiss' : 'Cancel upload'} onClick={() => { u.stop.abort(); ups = ups.filter(x => x !== u); tell() }} /></div>)}</div>
}

export function NewButton({ parent }: { parent: string | null }) {
  const { project, reload } = useProject(), { open, menu } = useMenu(), go = useNavigate(), pick = useRef<HTMLInputElement>(null), [rec, setRec] = useState<'voice' | 'screen' | null>(null), [photo, setPhoto] = useState(false)
  const make = async (type: 'doc' | 'board' | 'folder') => {
    const label = { doc: 'New doc', board: 'New whiteboard', folder: 'New folder' }[type], name = await askText(label, 'Name', { doc: 'Untitled doc', board: 'Untitled board', folder: '' }[type], 'Create'); if (!name) return
    try { const i = must(await sb.from('items').insert({ project_id: project.id, parent_id: parent, type, name }).select().single()); await reload(); if (type !== 'folder') go(`/p/${project.id}/item/${i.id}`) } catch (e) { oops(e) }
  }
  const blank = async (k: Blank) => { const name = await askText(`New ${BLANKS[k][0].toLowerCase()}`, 'Name', `Untitled ${BLANKS[k][0].toLowerCase()}`, 'Create'); if (!name) return; try { const { blankFile } = await import('../office/blank'), e = BLANKS[k][1], n = name.toLowerCase().endsWith('.' + e) || k === 'text' && /\.\w+$/.test(name) ? name : `${name}.${e}`, i = await uploadItem(project.id, parent, new Blob([await blankFile(k, n) as BlobPart], { type: guessMime(n) }), n); await reload(); go(`/p/${project.id}/item/${i.id}`) } catch (e) { oops(e) } }
  return <><Btn look="main" icon={Plus} onClick={e => open(e, [
    { label: 'Upload files', icon: Upload, run: () => pick.current!.click() }, { label: 'Folder', icon: FolderPlus, run: () => make('folder') }, '-',
    { label: 'Doc', icon: FilePlus2, run: () => make('doc') }, { label: 'Spreadsheet', icon: ICONS.sheet, run: () => blank('sheet') }, { label: 'Slides', icon: ICONS.slides, run: () => blank('slides') }, { label: 'Whiteboard', icon: PenTool, run: () => make('board') }, { label: 'Photo project', icon: Aperture, run: () => setPhoto(true) }, '-',
    { label: 'Record voice', icon: Mic, run: () => setRec('voice') }, 'getDisplayMedia' in (navigator.mediaDevices ?? {}) && { label: 'Record screen', icon: MonitorUp, run: () => setRec('screen') }])}>New</Btn>{menu}
    <input ref={pick} type="file" multiple hidden onChange={e => { const f = [...e.target.files!]; e.target.value = ''; if (f.length) uploadAll(project.id, parent, f).then(reload) }} />
    {photo && <Modal title="New photo project" onClose={() => setPhoto(false)}><Mk parent={parent} done={() => setPhoto(false)} /></Modal>}
    {rec && <Recorder mode={rec} projectId={project.id} parent={parent} onClose={() => setRec(null)} onSaved={reload} />}</>
}

function Thumb({ it }: { it: Item }) {
  const k = kindOf(it), { url } = useFileUrl(k === 'image' && it.size < 8e6 ? it.storage_path : null), I = ICONS[k]
  if (url) return <span className="thumb"><img src={url} alt="" loading="lazy" draggable={false} /></span>
  return <span className={`thumb kind k-${k}`}><I size={38} strokeWidth={1.5} aria-hidden />{it.type === 'file' && ext(it.name) && <b>{ext(it.name).slice(0, 5)}</b>}{k === 'video' && <Play className="play" size={18} aria-hidden />}</span>
}
type Sort = 'name' | 'updated' | 'size' | 'kind'
const SORTS: Record<Sort, string> = { name: 'Name', updated: 'Last changed', size: 'Size', kind: 'Type' }

export function Files() {
  const { canAdmin, project, items, canEdit, reload, person } = useProject(), app = useApp(), [q, setQ] = useSearchParams(), go = useNavigate(), { open, menu } = useMenu()
  const view = q.get('view') ?? '', [grid, setGrid] = useState(store.get('grid') !== '0'), [sort, setSort] = useState<Sort>((store.get('sort') as Sort) || 'name'), [find, setFind] = useState(''), [sel, setSel] = useState<Set<string>>(new Set()), [over, setOver] = useState<string | null>(null), [moving, setMoving] = useState<Item[] | null>(null)
  const stars = useLoad(async () => new Set((must(await sb.from('stars').select('item_id')) as any[]).map(s => s.item_id as string)), [project.id])
  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items])
  const inTrash = (i: Item) => { for (let x: Item | undefined = i, n = 0; x && n < 100; x = x.parent_id ? byId.get(x.parent_id) : undefined, n++) if (x.trashed_at) return true; return false }
  const wanted = q.get('in'), here = wanted && byId.get(wanted)?.type === 'folder' && !inTrash(byId.get(wanted)!) ? wanted : null
  const path: Item[] = []; for (let x = here ? byId.get(here) : undefined; x && path.length < 100; x = x.parent_id ? byId.get(x.parent_id) : undefined) path.unshift(x)
  useEffect(() => { setSel(new Set()); setFind('') }, [here, view])
  const ord = (a: Item, b: Item) => Number(b.type === 'folder') - Number(a.type === 'folder') || (sort === 'updated' ? b.updated_at.localeCompare(a.updated_at) : sort === 'size' ? b.size - a.size : sort === 'kind' ? kindOf(a).localeCompare(kindOf(b)) : 0) || a.name.localeCompare(b.name, undefined, { numeric: true })
  const shown = items.filter(i => view === 'trash' ? !!i.trashed_at : !inTrash(i) && (view === 'starred' ? stars.data?.has(i.id) : find ? true : i.parent_id === here)).filter(i => i.name.toLowerCase().includes(find.toLowerCase())).sort(ord)
  const picked = shown.filter(i => sel.has(i.id))
  const act = async (f: () => Promise<any>, msg?: string, undo?: () => void) => { try { await f(); if (msg) toast(msg, undo) } catch (e) { oops(e) } await reload() }
  const patch = async (ids: string[], v: object) => { const r = must(await sb.from('items').update(v).in('id', ids).select('id')) as any[]; if (!r.length) throw new Error("You don't have permission to do that in this project.") }
  const move = (its: Item[], to: string | null) => { const l = its.filter(i => i.parent_id !== to && i.id !== to); if (l.length) act(() => patch(l.map(i => i.id), { parent_id: to }), `Moved to ${to ? byId.get(to)?.name : 'Files'}`); setSel(new Set()) }
  const trash = (its: Item[]) => { const ids = its.map(i => i.id); act(() => patch(ids, { trashed_at: new Date().toISOString() }), its.length === 1 ? `Moved ${its[0].name} to trash` : `Moved ${its.length} items to trash`, () => act(() => patch(ids, { trashed_at: null }), 'Restored')); setSel(new Set()) }
  const erase = async (its: Item[]) => { if (await confirmDo('Delete forever?', `${its.length === 1 ? `"${its[0].name}"` : `${its.length} items`} and everything inside will be gone for the whole team. This can't be undone.`, 'Delete forever')) act(() => deleteForever(its, items), 'Deleted'); setSel(new Set()) }
  const star = async (i: Item) => { const on = stars.data?.has(i.id); try { must(on ? await sb.from('stars').delete().eq('item_id', i.id).select() : await sb.from('stars').insert({ item_id: i.id }).select()) } catch (e) { oops(e) } stars.reload() }
  const rename = async (i: Item) => { const n = await askText('Rename', 'Name', i.name); if (n && n !== i.name) act(() => patch([i.id], { name: n })) }
  const restore = (its: Item[]) => act(async () => { for (const i of its) await patch([i.id], { trashed_at: null, ...(i.parent_id && inTrash(byId.get(i.parent_id)!) ? { parent_id: null } : {}) }) }, 'Restored')
  const openItem = (i: Item) => view === 'trash' ? undefined : i.type === 'folder' ? setQ({ in: i.id }) : go(`/p/${project.id}/item/${i.id}`)
  const toggle = (id: string) => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const menuFor = (i: Item): MenuItem[] => view === 'trash' ? (canEdit ? [{ label: 'Restore', icon: RotateCcw, run: () => restore([i]) }, { label: 'Delete forever', icon: Trash2, danger: true, run: () => erase([i]) }] : [])
    : [{ label: 'Open', icon: KIND_ICON(i), run: () => openItem(i) }, i.type === 'file' && { label: 'Download', icon: Download, run: () => download(i).catch(oops) }, { label: stars.data?.has(i.id) ? 'Remove star' : 'Star', icon: Star, run: () => star(i) },
      ...(canEdit ? ['-', { label: 'Rename', icon: Pencil, run: () => rename(i) }, { label: 'Move', icon: FolderInput, run: () => setMoving([i]) }, i.type !== 'folder' && { label: 'Duplicate', icon: Copy, run: () => act(() => duplicate(i, items), 'Duplicated') }, canAdmin && kindOf(i) === 'image' && { label: 'Use as project cover', icon: Image, run: () => act(async () => { const { coverFrom, setCover } = await import('../cover'), r = await fetch(await fileUrl(i.storage_path!)); await setCover(project, await coverFrom(await r.blob())); app.reload() }, 'The project has a new cover') }, '-', { label: 'Move to trash', icon: Trash2, danger: true, run: () => trash([i]) }] as MenuItem[] : [])]
  // drag: files from the computer upload, items from the page move
  const drop = (to: string | null) => canEdit && view !== 'trash' ? {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(to ?? 'root') }, onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null) },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(null)
      const ids = e.dataTransfer.getData('text/hangar'); if (ids) return move(ids.split(',').map(i => byId.get(i)!).filter(Boolean), to)
      const f = [...e.dataTransfer.items].filter(x => x.kind === 'file' && !x.webkitGetAsEntry?.()?.isDirectory).map(x => x.getAsFile()!).filter(Boolean)
      if (f.length) uploadAll(project.id, to, f).then(reload); else if (e.dataTransfer.items.length) toast('Folders can\'t be dropped in. Open the folder and drop its files instead.') } } : {}
  const tabs = [['', 'All files'], ['starred', 'Starred'], ['trash', 'Trash']]
  return <div className={`page files ${over === 'root' ? 'dropping' : ''}`} {...drop(here)}>
    <div className="bar"><div className="seg" role="tablist">{tabs.map(([k, n]) => <button key={k} role="tab" aria-selected={view === k} onClick={() => setQ(k ? { view: k } : {})}>{n}</button>)}</div>
      <label className="search"><Search size={17} aria-hidden /><input type="search" placeholder="Find in files" aria-label="Find in files" value={find} onChange={e => setFind(e.target.value)} dir="auto" /></label>
      <span className="push row"><IconBtn icon={ArrowUpDown} label={`Sort by ${SORTS[sort].toLowerCase()}`} onClick={e => open(e, (Object.keys(SORTS) as Sort[]).map(k => ({ label: SORTS[k], on: k === sort, run: () => { setSort(k); store.set('sort', k) } })))} />
        <IconBtn icon={grid ? List : LayoutGrid} label={grid ? 'Show as list' : 'Show as grid'} onClick={() => { setGrid(!grid); store.set('grid', grid ? '0' : '1') }} />{canEdit && view !== 'trash' && <NewButton parent={here} />}</span></div>
    {here && !view && <nav className="crumbs" aria-label="Folder path"><Link to="?" {...drop(null)} className={over === 'root' ? 'over' : ''}>Files</Link>{path.map(f => <Link key={f.id} to={`?in=${f.id}`} dir="auto" {...drop(f.id)}>{f.name}</Link>)}</nav>}
    {picked.length > 0 && <div className="selbar"><IconBtn icon={X} label="Clear selection" onClick={() => setSel(new Set())} /><strong>{picked.length} selected</strong><span className="push row">
      {view === 'trash' ? canEdit && <><IconBtn icon={RotateCcw} label="Restore" onClick={() => { restore(picked); setSel(new Set()) }} /><IconBtn icon={Trash2} label="Delete forever" onClick={() => erase(picked)} /></>
        : <><IconBtn icon={Download} label="Download" disabled={!picked.some(i => i.type === 'file')} onClick={async () => { for (const i of picked.filter(i => i.type === 'file')) { await download(i).catch(oops); await new Promise(r => setTimeout(r, 400)) } }} />{canEdit && <><IconBtn icon={FolderInput} label="Move" onClick={() => setMoving(picked)} /><IconBtn icon={Trash2} label="Move to trash" onClick={() => trash(picked)} /></>}</>}</span></div>}
    {!shown.length ? (find ? <Empty title="No matches" text={`No file name contains "${find}".`} /> : view === 'trash' ? <Empty title="Trash is empty" text="Things you delete wait here until someone deletes them forever." /> : view === 'starred' ? <Empty title="No stars yet" text="Star the files you open most and they'll be listed here. Only you see your stars." /> : <Empty title={here ? 'This folder is empty' : 'No files yet'} text={canEdit ? 'Drop files anywhere on this page, or use the New button to upload, write or draw.' : 'When a teammate adds something, it shows up here.'} />)
      : <ul className={grid ? 'grid' : 'rows'}>{shown.map(i => { const on = sel.has(i.id); return <li key={i.id} className={`${on ? 'sel' : ''} ${over === i.id ? 'over' : ''}`} draggable={canEdit && !view}
          onDragStart={e => { e.dataTransfer.setData('text/hangar', (on ? [...sel] : [i.id]).join()); e.dataTransfer.effectAllowed = 'move' }} {...(i.type === 'folder' ? drop(i.id) : {})}
          onContextMenu={e => open(e, menuFor(i))}>
          <button className="tick" role="checkbox" aria-checked={on} aria-label={`Select ${i.name}`} onClick={() => toggle(i.id)}>{on && <Check size={14} strokeWidth={3} />}</button>
          <button className="open" onClick={e => (e.ctrlKey || e.metaKey || e.shiftKey) ? toggle(i.id) : openItem(i)}>{grid ? <Thumb it={i} /> : <KindIcon kind={kindOf(i)} />}
            <span className="fname" dir="auto">{i.name}</span>{stars.data?.has(i.id) && <Star className="starred" size={15} aria-label="Starred" />}
            {!grid && <><small className="c-who">{person(i.updated_by)?.name}</small><small className="c-size">{i.type === 'file' ? bytes(i.size) : KIND_NAME[kindOf(i)]}</small></>}<small className="c-when">{ago(i.updated_at)}</small></button>
          {menuFor(i).length > 0 && <IconBtn icon={EllipsisVertical} size={18} className="more" label={`Options for ${i.name}`} onClick={e => open(e, menuFor(i))} />}</li> })}</ul>}
    {menu}<Uploads />{moving && <MoveTo its={moving} items={items.filter(i => !inTrash(i))} onClose={() => setMoving(null)} onMove={to => { move(moving, to); setMoving(null) }} />}</div>
}
const KIND_ICON = (i: Item) => ICONS[kindOf(i)]

function MoveTo({ its, items, onClose, onMove }: { its: Item[]; items: Item[]; onClose: () => void; onMove: (to: string | null) => void }) {
  const [to, setTo] = useState<string | null>(its[0].parent_id), bad = new Set(its.map(i => i.id))
  const tree = (p: string | null, d: number): React.ReactNode => items.filter(i => i.type === 'folder' && i.parent_id === p && !bad.has(i.id)).sort((a, b) => a.name.localeCompare(b.name)).map(f => <li key={f.id}><button className={to === f.id ? 'sel' : ''} style={{ paddingInlineStart: 12 + d * 20 }} onClick={() => setTo(f.id)}><KindIcon kind="folder" size={18} /><span dir="auto">{f.name}</span></button><ul>{tree(f.id, d + 1)}</ul></li>)
  return <Modal title={its.length === 1 ? `Move ${its[0].name}` : `Move ${its.length} items`} onClose={onClose}><ul className="list tree"><li><button className={to === null ? 'sel' : ''} onClick={() => setTo(null)}><KindIcon kind="folder" size={18} />Files</button><ul>{tree(null, 1)}</ul></li></ul>
    <footer><Btn onClick={onClose}>Cancel</Btn><Btn look="main" onClick={() => onMove(to)}>Move here</Btn></footer></Modal>
}
