import { createContext, useContext } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useParams } from 'react-router-dom'
import { ChevronLeft, FolderOpen, LayoutDashboard, ListTodo, MessageCircle, Users, type LucideIcon } from 'lucide-react'
import { all, must, sb, useLive, useLoad, type Item, type Member, type Project, type Role, type Task } from '../lib'
import { Avatar, Btn, Empty, Problem, Spinner } from '../ui'
import { useApp } from '../App'
import { Overview } from './Overview'
import { Files } from './Files'
import { Tasks } from './Tasks'
import { Talk } from './Talk'
import { Team } from './Team'
import { ItemPage } from './ItemPage'

type P = { project: Project; members: Member[]; items: Item[]; tasks: Task[]; role: Role; canEdit: boolean; canAdmin: boolean; reload: () => Promise<void>; person: (id: string | null) => Member['profile'] | undefined }
const Ctx = createContext<P>(null as any)
export const useProject = () => useContext(Ctx)
const TABS: [string, string, LucideIcon][] = [['', 'Overview', LayoutDashboard], ['files', 'Files', FolderOpen], ['tasks', 'Tasks', ListTodo], ['chat', 'Chat', MessageCircle], ['team', 'Team', Users]]

export function ProjectArea() {
  const { pid = '' } = useParams(), { me } = useApp()
  const x = useLoad(async () => {
    if (!/^[0-9a-f-]{36}$/.test(pid)) return { gone: true as const }
    const [p, m, items, tasks] = await Promise.all([
      sb.from('projects').select('*').eq('id', pid).maybeSingle(), sb.from('project_members').select('*, profile:profiles(id,name,color)').eq('project_id', pid).order('joined_at'),
      all<Item>((a, b) => sb.from('items').select('*').eq('project_id', pid).order('id').range(a, b)), all<Task>((a, b) => sb.from('tasks').select('*').eq('project_id', pid).order('position').order('id').range(a, b))])
    if (p.error) must(p)
    const members = must(m) as Member[], mine = members.find(k => k.user_id === me.id)
    return p.data && mine ? { project: p.data as Project, members, items, tasks, role: mine.role } : { gone: true as const }
  }, [pid, me.id])
  useLive(['projects', 'project_members', 'items', 'tasks'], x.reload, pid)
  if (!x.data) return x.error ? <Problem text={x.error} retry={x.reload} /> : <Spinner />
  if ('gone' in x.data) return <Empty title="You can't open this project" text="It was deleted, or you're not on its team. Ask someone on the team for an invite link."><Link className="btn main" to="/">Go to my projects</Link></Empty>
  const d = x.data, ctx: P = { ...d, canEdit: d.role !== 'viewer', canAdmin: d.role === 'owner' || d.role === 'admin', reload: x.reload, person: id => d.members.find(m => m.user_id === id)?.profile }
  const tabs = TABS.map(([to, label, I]) => <NavLink key={to} to={`/p/${pid}${to && '/' + to}`} end={!to} className="tab"><I size={20} aria-hidden /><span>{label}</span></NavLink>)
  return <Ctx value={ctx}><Routes>
    <Route path="item/:iid" element={<ItemPage />} />
    <Route path="*" element={<div className="project" style={{ '--pc': d.project.color } as any}>
      <header className="project-head"><Link to="/" className="icon-btn only-small" aria-label="All projects"><ChevronLeft size={22} /></Link><i className="dot big" style={{ background: d.project.color }} /><h1 dir="auto">{d.project.name}</h1>
        <Link to={`/p/${pid}/team`} className="stack" aria-label="Team">{d.members.slice(0, 5).map(m => <Avatar key={m.user_id} p={m.profile} size={28} />)}{d.members.length > 5 && <small>+{d.members.length - 5}</small>}</Link></header>
      <nav className="tabs" aria-label="Project">{tabs}</nav>
      <Routes><Route index element={<Overview />} /><Route path="files" element={<Files />} /><Route path="tasks" element={<Tasks />} /><Route path="chat" element={<div className="page chat-page"><Talk itemId={null} /></div>} /><Route path="team" element={<Team />} /><Route path="*" element={<Navigate to={`/p/${pid}`} replace />} /></Routes></div>} />
  </Routes></Ctx>
}
