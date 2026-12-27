import { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Calculator, LogOut, Monitor, Moon, Plus, ScanLine, Search, Settings, Sigma, Sun } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { COLORS, isRecovery, must, sb, store, useLive, useLoad, type Profile, type Project } from './lib'
import { Avatar, Btn, IconBtn, Mark, Modal, oops, Problem, Spinner, Swatches, toast, useMenu, useTheme } from './ui'
import { AuthPage, NewPassword } from './pages/Auth'
import { Home, ProjectForm } from './pages/Home'
import { JoinPage } from './pages/Join'
import { ProjectArea } from './pages/Project'
import { SearchBox } from './pages/Search'
import { MediaProvider } from './media'
import { InstallButton } from './install'

type AppCtx = { me: Profile; email: string; projects: Project[]; reload: () => void; newProject: () => void; search: () => void }
const Ctx = createContext<AppCtx>(null as any)
export const useApp = () => useContext(Ctx)

const Solver = lazy(() => import('./math/Solver')), Calc = lazy(() => import('./math/Calc')), Scan = lazy(() => import('./scan/Scan'))
export const TOOLS = [['/scan', 'Scan a document', ScanLine], ['/calculator', 'Calculator', Calculator], ['/solver', 'Math solver', Sigma]] as const

export default function App() {
  const [s, set] = useState<Session | null | undefined>(undefined), [recover, setRecover] = useState(isRecovery)
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => set(data.session))
    const { data } = sb.auth.onAuthStateChange((e, session) => { set(session); if (e === 'PASSWORD_RECOVERY') setRecover(true) })
    return () => data.subscription.unsubscribe()
  }, [])
  if (s === undefined) return <Spinner label="Opening Hangar" />
  if (!s) return <AuthPage expired={isRecovery} />
  if (recover) return <NewPassword done={() => { setRecover(false); history.replaceState(null, '', import.meta.env.BASE_URL) }} />
  return <SignedIn key={s.user.id} id={s.user.id} email={s.user.email ?? ''} />
}

function SignedIn({ id, email }: { id: string; email: string }) {
  const me = useLoad(async () => must(await sb.from('profiles').select('id,name,color').eq('id', id).single()) as Profile, [id])
  const pr = useLoad(async () => must(await sb.from('projects').select('*').order('updated_at', { ascending: false })) as Project[], [id])
  useLive(['projects', 'project_members'], pr.reload)
  const [making, setMaking] = useState(false), [searching, setSearching] = useState(false), [account, setAccount] = useState(false)
  const loc = useLocation(), go = useNavigate(), [q] = useSearchParams()
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { e.preventDefault(); setSearching(true) } }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [])
  if (me.error || pr.error) return <Problem text={me.error || pr.error} retry={() => { me.reload(); pr.reload() }} />
  if (!me.data || !pr.data) return <Spinner label="Opening Hangar" />
  const ctx: AppCtx = { me: me.data, email, projects: pr.data, reload: pr.reload, newProject: () => setMaking(true), search: () => setSearching(true) }
  const invite = q.get('join') || store.get('join')
  if (invite) return <Ctx value={ctx}><JoinPage token={invite} /></Ctx>
  return <Ctx value={ctx}><MediaProvider>
    <div className={`shell ${/\/item\/|^\/scan/.test(loc.pathname) ? 'focus' : ''}`}>
      <Side account={() => setAccount(true)} />
      <main><Routes>
        <Route index element={<Home />} />
        <Route path="p/:pid/*" element={<ProjectArea />} />
        {([['scan', Scan], ['calculator', Calc], ['solver', Solver]] as const).map(([p, C]) => <Route key={p} path={p} element={<Suspense fallback={<Spinner />}><C /></Suspense>} />)}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></main>
    </div>
    {making && <ProjectForm onClose={() => setMaking(false)} onDone={p => { setMaking(false); pr.reload(); go(`/p/${p.id}`) }} />}
    {searching && <SearchBox onClose={() => setSearching(false)} />}
    {account && <Account me={me.data} email={email} onClose={() => setAccount(false)} saved={me.reload} />}
  </MediaProvider></Ctx>
}

function Side({ account }: { account: () => void }) {
  const { me, projects, newProject, search } = useApp(), { theme, setTheme, dark } = useTheme(), { open, menu } = useMenu()
  const mine = (e: React.MouseEvent) => open(e, [
    { label: 'Your profile', icon: Settings, run: account }, '-',
    { label: 'Light', icon: Sun, on: theme === 'light', run: () => setTheme('light') },
    { label: 'Dark', icon: Moon, on: theme === 'dark', run: () => setTheme('dark') },
    { label: 'Match my device', icon: Monitor, on: theme === 'system', run: () => setTheme('system') }, '-',
    { label: 'Sign out', icon: LogOut, run: () => sb.auth.signOut() }])
  return <aside className="side">
    <Link to="/" className="brand"><Mark /><span>Hangar</span></Link>
    <button className="find" onClick={search}><Search size={18} aria-hidden /><span>Search</span><kbd>Ctrl K</kbd></button>
    <nav aria-label="Projects"><div className="side-head"><span>Projects</span><IconBtn icon={Plus} label="New project" onClick={newProject} /></div>
      {projects.map(p => <NavLink key={p.id} to={`/p/${p.id}`} className="side-link"><i style={{ background: p.color }} /><span dir="auto">{p.name}</span></NavLink>)}</nav>
    <nav aria-label="Tools" className="side-tools"><div className="side-head"><span>Tools</span></div>{TOOLS.map(([to, n, I]) => <NavLink key={to} to={to} className="side-link"><I size={18} aria-hidden /><span>{n}</span></NavLink>)}</nav>
    <div className="side-foot"><InstallButton look="quiet" />
      <div className="row"><button className="me" onClick={mine}><Avatar p={me} /><span>{me.name}</span></button>
        <IconBtn icon={dark ? Sun : Moon} label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setTheme(dark ? 'light' : 'dark')} /></div></div>{menu}
  </aside>
}

function Account({ me, email, onClose, saved }: { me: Profile; email: string; onClose: () => void; saved: () => void }) {
  const [name, setName] = useState(me.name), [color, setColor] = useState(me.color), [pw, setPw] = useState(''), [busy, setBusy] = useState(false)
  return <Modal title="Your profile" onClose={onClose}><form onSubmit={async e => {
    e.preventDefault(); setBusy(true)
    try {
      must(await sb.from('profiles').update({ name: name.trim(), color }).eq('id', me.id).select('id'))
      if (pw) { const r = await sb.auth.updateUser({ password: pw }); if (r.error) throw new Error(r.error.message) }
      saved(); toast('Profile saved'); onClose()
    } catch (x) { oops(x) } setBusy(false)
  }}>
    <div className="row"><Avatar p={{ ...me, name: name || '?', color }} size={52} /><div><strong>{name}</strong><div className="dim">{email}</div></div></div>
    <label className="field"><span>Name</span><input value={name} onChange={e => setName(e.target.value)} maxLength={60} required pattern=".*\S.*" dir="auto" /></label>
    <div className="field"><span>Your color</span><Swatches value={color} colors={COLORS} onPick={setColor} /></div>
    <label className="field"><span>New password</span><input type="password" autoComplete="new-password" minLength={8} value={pw} onChange={e => setPw(e.target.value)} placeholder="Leave empty to keep the current one" /></label>
    <footer><Btn onClick={onClose}>Cancel</Btn><Btn look="main" type="submit" disabled={busy}>Save</Btn></footer></form></Modal>
}
