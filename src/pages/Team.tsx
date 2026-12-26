import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Copy, Link2, LogOut, Share2, Trash2 } from 'lucide-react'
import { appUrl, day, must, removeStored, sb, useLoad, type Role } from '../lib'
import { Avatar, Btn, confirmDo, IconBtn, oops, toast } from '../ui'
import { useApp } from '../App'
import { useProject } from './Project'

const ROLE: Record<Role, string> = { owner: 'Owner', admin: 'Admin', editor: 'Can edit', viewer: 'Can view' }
type Invite = { token: string; role: Role; expires_at: string }
export function Team() {
  const { project, members, items, role, canAdmin, reload } = useProject(), app = useApp(), go = useNavigate(), [as, setAs] = useState<Role>('editor')
  const inv = useLoad(async () => canAdmin ? must(await sb.from('invites').select('token,role,expires_at').eq('project_id', project.id).gt('expires_at', new Date().toISOString()).order('created_at')) as Invite[] : [], [project.id, canAdmin])
  const run = async (f: () => PromiseLike<any>, msg?: string) => { try { const r = must(await f()) as any; if (Array.isArray(r) && !r.length) throw new Error("That didn't go through. Reload and try again."); if (msg) toast(msg); return true } catch (e) { oops(e); return false } finally { reload(); inv.reload() } }
  const url = (t: string) => `${appUrl}?join=${t}`
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(url(t)); toast('Invite link copied') } catch { prompt('Copy this invite link:', url(t)) } }
  const make = async () => { try { const i = must(await sb.from('invites').insert({ project_id: project.id, role: as }).select('token').single()) as any; await inv.reload(); copy(i.token) } catch (e) { oops(e) } }
  return <div className="page team">
    {canAdmin && <section className="invite"><h2>Invite people</h2><p className="dim">Anyone with an invite link can join until it expires after 7 days, so only send it to people you trust.</p>
      <div className="row"><label className="inline">People who join <select value={as} onChange={e => setAs(e.target.value as Role)}><option value="editor">can edit</option><option value="viewer">can view</option><option value="admin">are admins</option></select></label><Btn look="main" icon={Link2} onClick={make}>Create invite link</Btn></div>
      <ul className="list">{inv.data?.map(i => <li key={i.token}><div><Link2 size={18} aria-hidden /><span className="grow url">{url(i.token)}<small>{ROLE[i.role]}, works until {day(i.expires_at.slice(0, 10))}</small></span><IconBtn icon={Copy} label="Copy link" onClick={() => copy(i.token)} />{'share' in navigator && <IconBtn icon={Share2} label="Share link" onClick={() => navigator.share({ title: `Join ${project.name} on Hangar`, url: url(i.token) }).catch(() => {})} />}<IconBtn icon={Trash2} label="Turn off link" onClick={() => run(() => sb.from('invites').delete().eq('token', i.token).select('token'), 'Invite link turned off')} /></div></li>)}</ul></section>}
    <section><h2>{members.length} {members.length === 1 ? 'person' : 'people'}</h2><ul className="list">{members.map(m => <li key={m.user_id}><div><Avatar p={m.profile} size={38} /><span className="grow" dir="auto">{m.profile.name}{m.user_id === app.me.id && ' (you)'}<small>Joined {day(m.joined_at.slice(0, 10))}</small></span>
      {canAdmin && m.role !== 'owner' && m.user_id !== app.me.id ? <><select aria-label={`Role for ${m.profile.name}`} value={m.role} onChange={e => run(() => sb.from('project_members').update({ role: e.target.value }).eq('project_id', project.id).eq('user_id', m.user_id).select('role'), 'Role changed')}>{(['admin', 'editor', 'viewer'] as Role[]).map(r => <option key={r} value={r}>{ROLE[r]}</option>)}</select>
        <IconBtn icon={Trash2} label={`Remove ${m.profile.name}`} onClick={async () => { if (await confirmDo(`Remove ${m.profile.name}?`, 'They lose access to this project right away. Their files and messages stay.', 'Remove')) run(() => sb.from('project_members').delete().eq('project_id', project.id).eq('user_id', m.user_id).select('user_id'), 'Removed') }} /></> : <span className="dim">{ROLE[m.role]}</span>}</div></li>)}</ul></section>
    <section className="leave">{role === 'owner' ? <Btn look="quiet" className="danger-text" icon={Trash2} onClick={async () => { if (!await confirmDo(`Delete ${project.name}?`, 'Every file, doc, board, task and message in it will be deleted for the whole team. This can\'t be undone.', 'Delete project')) return
      try { for (const i of items) if (i.type !== 'folder') await removeStored(project.id, i.id); await removeStored(project.id, 'cover'); must(await sb.from('projects').delete().eq('id', project.id).select('id')); toast('Project deleted'); app.reload(); go('/') } catch (e) { oops(e); reload() } }}>Delete project</Btn>
      : <Btn look="quiet" className="danger-text" icon={LogOut} onClick={async () => { if (await confirmDo(`Leave ${project.name}?`, "You'll need a new invite link to come back.", 'Leave project') && await run(() => sb.from('project_members').delete().eq('project_id', project.id).eq('user_id', app.me.id).select('user_id'))) { app.reload(); go('/') } }}>Leave project</Btn>}</section></div>
}
