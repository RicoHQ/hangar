import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarDays, Plus, StickyNote } from 'lucide-react'
import { day, must, sb, today, type Task, type TaskStatus } from '../lib'
import { Avatar, Btn, confirmDo, Modal, oops, toast } from '../ui'
import { useApp } from '../App'
import { useProject } from './Project'

const COLS: [TaskStatus, string][] = [['todo', 'To do'], ['doing', 'In progress'], ['review', 'Review'], ['done', 'Done']]
export function Tasks() {
  const { project, tasks, members, canEdit, reload, person } = useProject(), { me } = useApp(), [q, setQ] = useSearchParams(), [who, setWho] = useState(''), [over, setOver] = useState<TaskStatus | null>(null), [adding, setAdding] = useState<TaskStatus | null>(null), [ghost, setGhost] = useState<Record<string, Partial<Task>>>({}), [col, setCol] = useState<TaskStatus>('todo')
  const list = tasks.map(t => ({ ...t, ...ghost[t.id] })).filter(t => !who || (who === 'none' ? !t.assignee : t.assignee === who)).sort((a, b) => a.position - b.position), open = tasks.find(t => t.id === q.get('task'))
  const save = async (id: string, v: Partial<Task>) => { setGhost(g => ({ ...g, [id]: v })); try { if (!(must(await sb.from('tasks').update(v).eq('id', id).select('id')) as any[]).length) throw new Error('That task was deleted.') } catch (e) { oops(e) } await reload(); setGhost(g => { const n = { ...g }; delete n[id]; return n }) }
  const drop = (id: string, status: TaskStatus, before?: Task) => {
    const c = list.filter(t => t.status === status && t.id !== id), i = before ? c.findIndex(t => t.id === before.id) : c.length; if (i < 0) return
    const a = c[i - 1]?.position, b = c[i]?.position; save(id, { status, position: a != null && b != null ? (a + b) / 2 : a != null ? a + 1 : b != null ? b - 1 : Date.now() / 1000 })
  }
  const add = async (status: TaskStatus, title: string) => { try { must(await sb.from('tasks').insert({ project_id: project.id, title, status, assignee: who && who !== 'none' ? who : null, position: Math.max(Date.now() / 1000, ...tasks.map(t => t.position + 1)) }).select()); await reload() } catch (e) { oops(e) } }
  return <div className="page tasks"><div className="bar"><label className="inline">Show <select value={who} onChange={e => setWho(e.target.value)}><option value="">everyone's tasks</option><option value={me.id}>my tasks</option><option value="none">unassigned</option>{members.filter(m => m.user_id !== me.id).map(m => <option key={m.user_id} value={m.user_id}>{m.profile.name}</option>)}</select></label>
    <div className="seg only-small" role="tablist">{COLS.map(([k, n]) => <button key={k} role="tab" aria-selected={k === col} onClick={() => setCol(k)}>{n}</button>)}</div></div>
    <div className="board-cols">{COLS.map(([k, n]) => { const c = list.filter(t => t.status === k); return <section key={k} className={`col ${over === k ? 'over' : ''} ${col === k ? 'cur' : ''}`}
      onDragOver={e => { if (canEdit && e.dataTransfer.types.includes('text/task')) { e.preventDefault(); setOver(k) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null) }} onDrop={e => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/task'); if (id) drop(id, k) }}>
      <h2>{n}<span>{c.length}</span></h2>
      {c.map(t => <button key={t.id} className={`task ${k === 'done' ? 'done' : ''}`} draggable={canEdit} onDragStart={e => { e.dataTransfer.setData('text/task', t.id); e.dataTransfer.effectAllowed = 'move' }} onDrop={e => { e.preventDefault(); e.stopPropagation(); setOver(null); const id = e.dataTransfer.getData('text/task'); if (id && id !== t.id) drop(id, k, t) }} onClick={() => setQ({ task: t.id })}>
        <span dir="auto">{t.title}</span><span className="task-foot">{t.priority !== 'normal' && <span className={`tag ${t.priority}`}>{t.priority === 'high' ? 'High priority' : 'Low priority'}</span>}{t.due_date && <span className={`due ${t.due_date < today() && k !== 'done' ? 'late' : ''}`}><CalendarDays size={14} aria-hidden />{day(t.due_date)}</span>}{t.notes && <StickyNote size={14} aria-label="Has notes" />}{t.assignee && <span className="push"><Avatar p={person(t.assignee)} size={24} /></span>}</span></button>)}
      {canEdit && (adding === k ? <form className="add-task" onSubmit={e => { e.preventDefault(); const f = e.currentTarget, v = String(new FormData(f).get('t')).trim(); if (v) { add(k, v); f.reset() } }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setAdding(null) }}><input name="t" autoFocus maxLength={200} placeholder="What needs doing?" aria-label="Task title" dir="auto" onKeyDown={e => e.key === 'Escape' && setAdding(null)} /><Btn look="main" type="submit">Add</Btn></form>
        : <Btn look="quiet" icon={Plus} onClick={() => setAdding(k)}>Add task</Btn>)}</section> })}</div>
    {open && <TaskForm key={open.id} t={open} onClose={() => setQ({})} save={v => save(open.id, v)} />}</div>
}
function TaskForm({ t, onClose, save }: { t: Task; onClose: () => void; save: (v: Partial<Task>) => Promise<void> }) {
  const { members, canEdit, reload } = useProject(), [v, set] = useState({ title: t.title, notes: t.notes, status: t.status, priority: t.priority, assignee: t.assignee ?? '', due_date: t.due_date ?? '' })
  return <Modal title={canEdit ? 'Edit task' : 'Task'} onClose={onClose}><form onSubmit={e => { e.preventDefault(); save({ ...v, title: v.title.trim(), assignee: v.assignee || null, due_date: v.due_date || null }); onClose() }}><fieldset disabled={!canEdit}>
    <label className="field"><span>Task</span><input value={v.title} onChange={e => set({ ...v, title: e.target.value })} maxLength={200} required pattern=".*\S.*" dir="auto" /></label>
    <label className="field"><span>Notes</span><textarea rows={5} maxLength={5000} value={v.notes} onChange={e => set({ ...v, notes: e.target.value })} dir="auto" /></label>
    <div className="row fields"><label className="field"><span>Status</span><select value={v.status} onChange={e => set({ ...v, status: e.target.value as any })}>{COLS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><label className="field"><span>Priority</span><select value={v.priority} onChange={e => set({ ...v, priority: e.target.value as any })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label></div>
    <div className="row fields"><label className="field"><span>Who</span><select value={v.assignee} onChange={e => set({ ...v, assignee: e.target.value })}><option value="">Nobody yet</option>{members.map(m => <option key={m.user_id} value={m.user_id}>{m.profile.name}</option>)}</select></label><label className="field"><span>Due date</span><input type="date" value={v.due_date} onChange={e => set({ ...v, due_date: e.target.value })} /></label></div></fieldset>
    <footer>{canEdit && <Btn look="quiet" className="start danger-text" onClick={async () => { if (await confirmDo('Delete this task?', `"${t.title}" will be gone for the whole team.`, 'Delete task')) { try { must(await sb.from('tasks').delete().eq('id', t.id).select('id')); toast('Task deleted') } catch (e) { oops(e) } onClose(); reload() } }}>Delete</Btn>}<Btn onClick={onClose}>{canEdit ? 'Cancel' : 'Close'}</Btn>{canEdit && <Btn look="main" type="submit">Save</Btn>}</footer></form></Modal>
}
