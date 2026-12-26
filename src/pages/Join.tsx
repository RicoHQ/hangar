import { useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import { must, sb, store, useLoad } from '../lib'
import { Btn, Empty, oops, Problem, Spinner, toast } from '../ui'
import { useApp } from '../App'
import { Door } from './Home'

export function JoinPage({ token }: { token: string }) {
  const go = useNavigate(), { reload } = useApp()
  const { data, error, reload: again } = useLoad(async () => (must(await sb.rpc('invite_preview', { t: token })) as any[])[0] ?? { gone: true }, [token])
  useEffect(() => () => store.set('join', ''), [])
  if (error) return <Problem text={error} retry={again} />
  if (!data) return <Spinner />
  if (data.gone) return <Empty title="This invite no longer works" text="It expired or was turned off. Ask your teammate for a new link."><Btn look="main" onClick={() => { store.set('join', ''); go('/', { replace: true }); reload() }}>Go to my projects</Btn></Empty>
  return <div className="join"><Door name={data.project_name} color={data.color} /><h1 dir="auto">{data.project_name}</h1>
    <p className="dim">{data.already_member ? "You're already on this team." : data.role === 'viewer' ? 'You can look at everything and chat.' : data.role === 'admin' ? 'You can edit everything and manage the team.' : 'You can add and edit files, docs and tasks.'}</p>
    <Btn look="main" onClick={async () => { try { const id = must(await sb.rpc('join_project', { t: token })); store.set('join', ''); reload(); if (!data.already_member) toast(`Joined ${data.project_name}`); go(`/p/${id}`, { replace: true }) } catch (e) { oops(e) } }}>{data.already_member ? 'Open project' : 'Join project'}</Btn></div>
}
