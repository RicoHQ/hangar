import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { ago, COLORS, day, kindOf, must, sb, store, today, useLive, useLoad, type Item, type Profile, type Project, type Task } from '../lib'
import { Avatar, Btn, Empty, IconBtn, Modal, oops, Swatches, toast, useMenu } from '../ui'
import { ItemIcon } from '../look'
import { TOOLS, useApp } from '../App'
import { CoverPick, setCover, useCovers } from '../cover'

/** The project's hangar door. Lifts when you point at it. */
export function Door({ name, color, cover }: { name: string; color: string; cover?: string | null }) { const [bad, setBad] = useState(''); if (cover && bad !== cover) return <img className="door cover" src={cover} alt="" draggable={false} onError={() => setBad(cover)} />; return <span className="door" aria-hidden><span className="inside">{[...name.trim()][0]?.toUpperCase()}</span><span className="shutter" style={{ backgroundColor: color }} /></span> }
export const STATUS = { active: 'Active', paused: 'Paused', done: 'Finished' }

type Bays = { look: 'small' | 'large' | 'list'; sort: 'updated' | 'name' | 'due' | 'created'; only: '' | Project['status'] }
const BAYS: Bays = { look: 'small', sort: 'updated', only: '' }
export function Home() {
  const { me, projects, newProject, search } = useApp()
  const x = useLoad(async () => {
    const [t, r, m] = await Promise.all([
      sb.from('tasks').select('*').eq('assignee', me.id).neq('status', 'done').order('due_date', { nullsFirst: false }).limit(30),
      sb.from('items').select('*').is('trashed_at', null).neq('type', 'folder').order('updated_at', { ascending: false }).limit(8),
      sb.from('project_members').select('project_id, profile:profiles(id,name,color)').limit(1000)])
    return { tasks: must(t) as Task[], recent: must(r) as Item[], members: must(m) as unknown as { project_id: string; profile: Profile }[] }
  }, [me.id])
  useLive(['tasks', 'items', 'project_members'], x.reload)
  const cover = useCovers(projects), pname = (id: string) => projects.find(p => p.id === id)?.name ?? ''
  const { open, menu } = useMenu(), [v, setV0] = useState<Bays>(() => { try { return { ...BAYS, ...JSON.parse(store.get('bays') ?? '{}') } } catch { return BAYS } }), setV = (q: Partial<Bays>) => { const n = { ...v, ...q }; setV0(n); store.set('bays', JSON.stringify(n)) }, list = projects.filter(p => !v.only || p.status === v.only).sort((a, b) => (v.sort === 'name' ? 0 : v.sort === 'due' ? (a.due_date ?? '9').localeCompare(b.due_date ?? '9') : v.sort === 'created' ? b.created_at.localeCompare(a.created_at) : b.updated_at.localeCompare(a.updated_at)) || a.name.localeCompare(b.name, undefined, { numeric: true }))
  if (!projects.length) return <div className="page"><Empty title={`Welcome, ${me.name.split(' ')[0]}`} text="Open a project to store files, write docs, sketch on whiteboards, edit photos and plan tasks. Then share its invite link with your team."><Btn look="main" icon={Plus} onClick={newProject}>New project</Btn></Empty></div>
  return <div className="page home">
    <header className="page-head"><h1>Projects</h1><div className="row"><Btn className="only-small" icon={Search} onClick={search}>Search</Btn><IconBtn icon={SlidersHorizontal} label="Arrange projects" onClick={e => open(e, [...([['small', 'Small cards'], ['large', 'Large cards'], ['list', 'List']] as const).map(([k, n]) => ({ label: n, on: v.look === k, run: () => setV({ look: k }) })), '-', ...([['updated', 'Changed lately first'], ['name', 'By name'], ['due', 'By due date'], ['created', 'Newest first']] as const).map(([k, n]) => ({ label: n, on: v.sort === k, run: () => setV({ sort: k }) })), '-', ...([['', 'All projects'], ['active', 'Only active'], ['paused', 'Only paused'], ['done', 'Only finished']] as const).map(([k, n]) => ({ label: n, on: v.only === k, run: () => setV({ only: k }) }))])} />{menu}<Btn look="main" icon={Plus} onClick={newProject}>New project</Btn></div></header>
    <div className="tool-row only-small">{TOOLS.map(([to, n, I]) => <Link key={to} to={to}><I size={21} aria-hidden /><span>{n}</span></Link>)}</div>
    <div className={`bays b-${v.look}`}>{list.map(p => { const team = x.data?.members.filter(m => m.project_id === p.id) ?? []; return <Link key={p.id} to={`/p/${p.id}`} className="bay">
      <Door name={p.name} color={p.color} cover={cover(p.id)} /><strong dir="auto">{p.name}</strong>
      <span className="bay-foot"><span className="dim">{p.status !== 'active' ? STATUS[p.status] : p.due_date ? `Due ${day(p.due_date)}` : 'Active'}</span><span className="stack">{team.slice(0, 4).map(m => <Avatar key={m.profile.id} p={m.profile} size={24} />)}{team.length > 4 && <small>+{team.length - 4}</small>}</span></span></Link> })}{!list.length && <p className="dim">No {v.only === 'done' ? 'finished' : v.only} projects. <button className="link" onClick={() => setV({ only: '' })}>Show all</button></p>}</div>
    <div className="two">
      <section><h2>Your tasks</h2>{x.data && !x.data.tasks.length && <p className="dim">Nothing assigned to you right now.</p>}
        <ul className="list">{x.data?.tasks.map(t => <li key={t.id}><Link to={`/p/${t.project_id}/tasks?task=${t.id}`}><span className={`prio ${t.priority}`} title={`${t.priority} priority`} /><span className="grow" dir="auto">{t.title}<small dir="auto">{pname(t.project_id)}</small></span>{t.due_date && <span className={`due ${t.due_date < today() ? 'late' : ''}`}><CalendarDays size={15} aria-hidden />{day(t.due_date)}</span>}</Link></li>)}</ul></section>
      <section><h2>Recent files</h2>{x.data && !x.data.recent.length && <p className="dim">Files, docs and boards show up here once you add some.</p>}
        <ul className="list">{x.data?.recent.map(i => <li key={i.id}><Link to={`/p/${i.project_id}/item/${i.id}`}><ItemIcon it={i} size={20} /><span className="grow" dir="auto">{i.name}<small dir="auto">{pname(i.project_id)}</small></span><small className="dim">{ago(i.updated_at)}</small></Link></li>)}</ul></section>
    </div></div>
}

export function ProjectForm({ project, onClose, onDone }: { project?: Project; onClose: () => void; onDone: (p: Project) => void }) {
  const [v, set] = useState({ name: project?.name ?? '', description: project?.description ?? '', color: project?.color ?? COLORS[Math.floor(Math.random() * 7)], status: project?.status ?? 'active', due_date: project?.due_date ?? '' }), [busy, setBusy] = useState(false), pic = useRef<(() => Promise<Blob>) | null | undefined>(undefined), made = useRef<Project | null>(null), cover = useCovers(project ? [project] : [])
  return <Modal title={project ? 'Project settings' : 'New project'} onClose={onClose}><form onSubmit={async e => {
    e.preventDefault(); setBusy(true)
    const row = { ...v, name: v.name.trim(), due_date: v.due_date || null }
    try { const old = project ?? made.current; let p = must(old ? await sb.from('projects').update(row).eq('id', old.id).select().single() : await sb.from('projects').insert(row).select().single()) as Project; if (!project) made.current = p; if (pic.current !== undefined) p = await setCover(p, pic.current && await pic.current()); toast(project ? 'Project saved' : 'Project created'); onDone(p as Project) } catch (x) { oops(x); setBusy(false) }
  }}>
    <label className="field"><span>Name</span><input autoFocus value={v.name} onChange={e => set({ ...v, name: e.target.value })} maxLength={80} required pattern=".*\S.*" dir="auto" /></label>
    <label className="field"><span>What is it about?</span><textarea rows={3} maxLength={2000} value={v.description} onChange={e => set({ ...v, description: e.target.value })} dir="auto" /></label>
    <div className="field"><span>Cover</span><CoverPick url={project ? cover(project.id) : null} door={<Door name={v.name || '?'} color={v.color} />} onChange={m => { pic.current = m }} /></div>
    <div className="field"><span>Door color</span><Swatches value={v.color} colors={COLORS} onPick={color => set({ ...v, color })} /></div>
    <div className="row fields"><label className="field"><span>Due date</span><input type="date" value={v.due_date} onChange={e => set({ ...v, due_date: e.target.value })} /></label>
      {project && <label className="field"><span>Status</span><select value={v.status} onChange={e => set({ ...v, status: e.target.value as any })}>{Object.entries(STATUS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}</div>
    <footer><Btn onClick={onClose}>Cancel</Btn><Btn look="main" type="submit" disabled={busy}>{project ? 'Save' : 'Create project'}</Btn></footer></form></Modal>
}
