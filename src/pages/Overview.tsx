import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Settings, Upload, UserPlus } from 'lucide-react'
import { ago, bytes, day, kindOf, must, sb, today, useLive, useLoad, type Activity } from '../lib'
import { Avatar, Btn } from '../ui'
import { ItemIcon } from '../look'
import { useApp } from '../App'
import { useProject } from './Project'
import { useCovers } from '../cover'
import { Door, ProjectForm, STATUS } from './Home'
import { NewButton } from './Files'

export function Overview() {
  const { project: p, items, tasks, canAdmin, canEdit, reload, person } = useProject(), app = useApp(), [edit, setEdit] = useState(false), cover = useCovers([p])
  const log = useLoad(async () => must(await sb.from('activity').select('*').eq('project_id', p.id).order('id', { ascending: false }).limit(25)) as Activity[], [p.id])
  useLive(['activity'], log.reload, p.id)
  const live = items.filter(i => !i.trashed_at), files = live.filter(i => i.type !== 'folder'), done = tasks.filter(t => t.status === 'done').length
  const recent = [...files].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 6), next = tasks.filter(t => t.status !== 'done' && t.due_date).sort((a, b) => a.due_date!.localeCompare(b.due_date!)).slice(0, 5)
  return <div className="page overview">
    <section className="about"><Door name={p.name} color={p.color} cover={cover(p.id)} /><div className="grow"><p dir="auto" className="desc">{p.description || <span className="dim">{canAdmin ? 'Add a short description so the team knows what this is about.' : 'No description yet.'}</span>}</p>
      <p className="dim">{STATUS[p.status]}{p.due_date && `, due ${day(p.due_date)}`}. {files.length} {files.length === 1 ? 'file' : 'files'} using {bytes(items.reduce((n, i) => n + i.size, 0))}.</p>
      {tasks.length > 0 && <div className="progress"><progress max={tasks.length} value={done} aria-label="Tasks finished" /><span>{done} of {tasks.length} tasks finished</span></div>}
      <div className="row">{canEdit && <NewButton parent={null} />}{canAdmin && <Link className="btn plain" to={`/p/${p.id}/team`}><UserPlus size={18} aria-hidden />Invite people</Link>}{canAdmin && <Btn icon={Settings} onClick={() => setEdit(true)}>Settings</Btn>}</div></div></section>
    <div className="two"><div>
      <section><h2>Recent files</h2>{!recent.length && <p className="dim"><Upload size={16} /> Nothing here yet.</p>}<ul className="list">{recent.map(i => <li key={i.id}><Link to={`/p/${p.id}/item/${i.id}`}><ItemIcon it={i} size={20} /><span className="grow" dir="auto">{i.name}</span><small className="dim">{ago(i.updated_at)}</small></Link></li>)}</ul></section>
      {next.length > 0 && <section><h2>Due next</h2><ul className="list">{next.map(t => <li key={t.id}><Link to={`/p/${p.id}/tasks?task=${t.id}`}><span className={`prio ${t.priority}`} /><span className="grow" dir="auto">{t.title}</span><span className={`due ${t.due_date! < today() ? 'late' : ''}`}>{day(t.due_date!)}</span>{t.assignee && <Avatar p={person(t.assignee)} size={24} />}</Link></li>)}</ul></section>}</div>
      <section><h2>What's been happening</h2><ul className="feed">{log.data?.map(a => <li key={a.id}><Avatar p={person(a.user_id)} size={28} /><span><strong>{person(a.user_id)?.name ?? 'Former member'}</strong> {a.verb} {a.item_id && live.some(i => i.id === a.item_id && i.type !== 'folder') ? <Link to={`/p/${p.id}/item/${a.item_id}`} dir="auto">{a.subject}</Link> : <bdi>{a.subject}</bdi>}<small>{ago(a.created_at)}</small></span></li>)}</ul></section></div>
    {edit && <ProjectForm project={p} onClose={() => setEdit(false)} onDone={() => { setEdit(false); reload(); app.reload() }} />}</div>
}
