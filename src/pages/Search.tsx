import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ListTodo } from 'lucide-react'
import { kindOf, sb, type Item, type Task } from '../lib'
import { Modal } from '../ui'
import { ItemIcon } from '../look'
import { useApp } from '../App'

export function SearchBox({ onClose }: { onClose: () => void }) {
  const { projects } = useApp(), go = useNavigate(), [q, setQ] = useState(''), [sel, setSel] = useState(0), [hit, setHit] = useState<{ q: string; items: Item[]; tasks: Task[] }>({ q: '', items: [], tasks: [] })
  const term = q.trim()
  useEffect(() => {
    if (!term) return
    let on = true
    const t = setTimeout(async () => {
      const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`
      const [i, k] = await Promise.all([sb.from('items').select('*').is('trashed_at', null).ilike('name', like).order('updated_at', { ascending: false }).limit(12), sb.from('tasks').select('*').ilike('title', like).limit(8)])
      if (on) { setHit({ q: term, items: (i.data as Item[]) ?? [], tasks: (k.data as Task[]) ?? [] }); setSel(0) }
    }, 180)
    return () => { on = false; clearTimeout(t) }
  }, [term])
  const name = (id: string) => projects.find(p => p.id === id)?.name
  const rows = [
    ...projects.filter(p => p.name.toLowerCase().includes(term.toLowerCase())).slice(0, 6).map(p => ({ key: p.id, icon: <i className="dot" style={{ background: p.color }} />, text: p.name, sub: 'Project', to: `/p/${p.id}` })),
    ...(term ? hit.items : []).map(i => ({ key: i.id, icon: <ItemIcon it={i} size={18} />, text: i.name, sub: name(i.project_id), to: i.type === 'folder' ? `/p/${i.project_id}/files?in=${i.id}` : `/p/${i.project_id}/item/${i.id}` })),
    ...(term ? hit.tasks : []).map(t => ({ key: t.id, icon: <ListTodo size={18} />, text: t.title, sub: name(t.project_id), to: `/p/${t.project_id}/tasks?task=${t.id}` }))]
  const open = (to: string) => { onClose(); go(to) }
  return <Modal title="Search" onClose={onClose}><input autoFocus type="search" placeholder="Projects, files, docs, boards, tasks" aria-label="Search everything" value={q} onChange={e => { setQ(e.target.value); setSel(0) }} dir="auto"
    onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, rows.length - 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)) } if (e.key === 'Enter' && rows[sel]) open(rows[sel].to) }} />
    <ul className="list results">{rows.map((r, i) => <li key={r.key}><button className={i === sel ? 'sel' : ''} onClick={() => open(r.to)}>{r.icon}<span className="grow" dir="auto">{r.text}<small dir="auto">{r.sub}</small></span></button></li>)}</ul>
    {term && hit.q === term && !rows.length && <p className="dim">Nothing matches "{term}".</p>}</Modal>
}
