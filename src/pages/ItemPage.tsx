import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Aperture, ChevronLeft, ChevronRight, Download, MessageSquare, Scissors, Minus, Plus, X } from 'lucide-react'
import { ago, bytes, download, kindOf, useFileUrl, type Item, type Message } from '../lib'
import { Btn, Empty, IconBtn, KIND_NAME, KindIcon, oops, Problem, Spinner } from '../ui'
import { AudioPlayer, VideoPlayer } from '../media'
import { useProject } from './Project'
import { Talk } from './Talk'

const DocEditor = lazy(() => import('../editors/Doc')), Board = lazy(() => import('../editors/Board')), CodeFile = lazy(() => import('../code/CodeFile')), Viewer = lazy(() => import('../view/Files')), Model = lazy(() => import('../view/Model')), Trim = lazy(() => import('../tools/Trim')), Photo = lazy(() => import('../photo/Photo')), SheetFile = lazy(() => import('../sheet/Sheet')), SlidesFile = lazy(() => import('../slides/Slides')), DataFile = lazy(() => import('../db/Data')), GraphFile = lazy(() => import('../graph/Graph')), WordFile = lazy(() => import('../word/Word')), PdfFile = lazy(() => import('../pdf/PdfFile'))
/** Kinds with an editor of their own, which loads the file itself. */
const PartHost = lazy(() => import('../office/parts').then(m => ({ default: m.PartHost })))
const OFFICE = new Set<string>(['sheet', 'slides', 'data', 'graph', 'word', 'pdf']), VIEW = new Set<string>(['zip', 'font', 'book', 'mail', 'other'])
export function ItemPage() {
  const { iid } = useParams(), [q, setQ] = useSearchParams(), { items, project, person, canEdit } = useProject(), i = items.find(x => x.id === iid), k = i && kindOf(i), go = useNavigate(), pic = k === 'photo' || (q.has('edit') && (k === 'image' || /\.tiff?$/i.test(i?.name ?? '')))
  const [talk, setTalk] = useState(false), [cut, setCut] = useState(false), [notes, setNotes] = useState<Message[]>([]), api = useRef<{ now: () => number; seek: (s: number) => void } | null>(null), slot = useRef<HTMLDivElement>(null), [bar, setBar] = useState<HTMLDivElement | null>(null)
  const timed = k === 'video' || k === 'audio', media = useMemo(() => timed ? { now: () => api.current?.now() ?? 0, seek: (s: number) => api.current?.seek(s) } : undefined, [timed])
  useEffect(() => { setTalk(timed && innerWidth > 1000); setNotes([]) }, [iid, timed])
  useEffect(() => { if (i) document.title = `${i.name} - Hangar`; return () => { document.title = 'Hangar' } }, [i?.name])
  const { url, error } = useFileUrl(i?.type === 'file' && !pic && !OFFICE.has(k!) && !VIEW.has(k!) && k !== 'text' && k !== 'model' ? i.storage_path : null)
  const back = `/p/${project.id}/files${i?.parent_id ? `?in=${i.parent_id}` : ''}`
  if (!i || i.type === 'folder') return <Empty title="This file is gone" text="Someone deleted it, or the link is wrong."><Link className="btn main" to={back}>Go to files</Link></Empty>
  const peers = items.filter(x => x.parent_id === i.parent_id && !x.trashed_at && kindOf(x) === k).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), at = peers.findIndex(x => x.id === i.id)
  const near = k === 'image' && peers.length > 1 ? (d: number) => go(`/p/${project.id}/item/${peers[(at + d + peers.length) % peers.length].id}`, { replace: true }) : undefined
  return <div className="item"><header className="item-head"><Link to={back} className="icon-btn" aria-label="Back to files" title="Back to files"><ChevronLeft size={22} /></Link><KindIcon kind={k!} /><div className="grow item-name"><h1 dir="auto">{i.name}</h1><small className="dim">{i.trashed_at ? 'In trash. ' : ''}{i.type === 'file' && `${bytes(i.size)}. `}Changed {ago(i.updated_at)}{person(i.updated_by) && ` by ${person(i.updated_by)!.name}`}</small></div>
    <div className="row" ref={setBar} />{!pic && (k === 'image' || /\.tiff?$/i.test(i.name)) && <Btn icon={Aperture} onClick={() => setQ({ edit: '1' })}>{canEdit ? 'Edit photo' : 'Open in editor'}</Btn>}{timed && i.type === 'file' && <IconBtn icon={Scissors} label="Cut" onClick={() => setCut(true)} />}{i.type === 'file' && <IconBtn icon={Download} label="Download" onClick={() => download(i).catch(oops)} />}<IconBtn icon={MessageSquare} label="Comments" on={talk} onClick={() => setTalk(!talk)} /></header>
    <div className="item-body"><div className="stage" ref={slot} key={i.id}><Suspense fallback={<Spinner />}>
      {pic ? bar && <Photo item={i} bar={bar} /> : VIEW.has(k!) || /\.(pages|numbers|key)$/i.test(i.name) ? bar && <Viewer key={i.id} item={i} bar={bar} kind={k!} /> : k === 'model' ? bar && <Model key={i.id} item={i} bar={bar} /> : k === 'text' ? bar && (i.size < 4e7 ? <CodeFile key={i.id} item={i} bar={bar} /> : <Viewer key={i.id} item={i} bar={bar} kind="other" />) : k === 'sheet' ? bar && <SheetFile key={i.id} item={i} bar={bar} /> : k === 'slides' ? bar && <SlidesFile key={i.id} item={i} bar={bar} /> : k === 'data' ? bar && <DataFile key={i.id} item={i} bar={bar} /> : k === 'pdf' ? bar && <PdfFile key={i.id} item={i} bar={bar} /> : k === 'word' ? bar && <WordFile key={i.id} item={i} bar={bar} /> : k === 'graph' ? bar && <GraphFile key={i.id} item={i} bar={bar} /> : error ? <Problem text={error} /> : k === 'doc' ? bar && <DocEditor item={i} bar={bar} /> : k === 'board' ? bar && <Board item={i} bar={bar} />
        : !url ? <Spinner /> : k === 'image' ? <ImageView url={url} name={i.name} near={near} /> : k === 'video' ? <VideoPlayer url={url} name={i.name} notes={notes} api={api} /> : k === 'audio' ? <AudioPlayer item={i} tracks={peers} notes={notes} api={api} />
        : <Empty title={`${KIND_NAME[k!]} can't be previewed here`} text="Download it to open it on your device."><Btn look="main" icon={Download} onClick={() => download(i).catch(oops)}>Download</Btn></Empty>}{OFFICE.has(k!) && <PartHost />}{cut && <Trim item={i} close={() => setCut(false)} />}</Suspense></div>
      {talk && <aside className="comments"><div className="row between"><h2>Comments</h2><IconBtn icon={X} label="Close comments" onClick={() => setTalk(false)} /></div><Talk itemId={i.id} media={media} onList={setNotes} /></aside>}</div></div>
}
function ImageView({ url, name, near }: { url: string; name: string; near?: (d: number) => void }) {
  const [v, set] = useState({ z: 1, x: 0, y: 0 }), box = useRef<HTMLDivElement>(null), pts = useRef(new Map<number, { x: number; y: number }>())
  const zoom = (f: number, cx = 0, cy = 0) => set(o => { const z = Math.min(12, Math.max(1, o.z * f)), r = z / o.z; return z === 1 ? { z: 1, x: 0, y: 0 } : { z, x: cx - (cx - o.x) * r, y: cy - (cy - o.y) * r } })
  useEffect(() => { const b = box.current!, f = (e: WheelEvent) => { e.preventDefault(); const r = b.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * .002), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) }; b.addEventListener('wheel', f, { passive: false }); return () => b.removeEventListener('wheel', f) }, [])
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input,textarea,.menu')) return; if (e.key === 'ArrowLeft') near?.(-1); if (e.key === 'ArrowRight') near?.(1) }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) })
  const move = (e: React.PointerEvent) => { const p = pts.current, was = p.get(e.pointerId); if (!was) return; const other = [...p].find(([k]) => k !== e.pointerId)?.[1], r = box.current!.getBoundingClientRect()
    if (other) zoom(Math.hypot(e.clientX - other.x, e.clientY - other.y) / (Math.hypot(was.x - other.x, was.y - other.y) || 1), (e.clientX + other.x) / 2 - r.left - r.width / 2, (e.clientY + other.y) / 2 - r.top - r.height / 2)
    else set(o => o.z === 1 ? o : { ...o, x: o.x + e.clientX - was.x, y: o.y + e.clientY - was.y }); p.set(e.pointerId, { x: e.clientX, y: e.clientY }) }
  const up = (e: React.PointerEvent) => { pts.current.delete(e.pointerId) }
  return <div className="image-view"><div ref={box} className="image-box" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }) }} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={() => v.z > 1 ? set({ z: 1, x: 0, y: 0 }) : zoom(2.5)}><img src={url} alt={name} draggable={false} style={{ transform: `translate(${v.x}px,${v.y}px) scale(${v.z})` }} /></div>
    {near && <><IconBtn icon={ChevronLeft} className="prev" label="Previous image" onClick={() => near(-1)} /><IconBtn icon={ChevronRight} className="next" label="Next image" onClick={() => near(1)} /></>}
    <div className="zoomer"><IconBtn icon={Minus} label="Zoom out" onClick={() => zoom(1 / 1.4)} /><button onClick={() => set({ z: 1, x: 0, y: 0 })} title="Fit to screen">{Math.round(v.z * 100)}%</button><IconBtn icon={Plus} label="Zoom in" onClick={() => zoom(1.4)} /></div></div>
}
