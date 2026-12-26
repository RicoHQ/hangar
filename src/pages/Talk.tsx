import { useEffect, useRef, useState } from 'react'
import { SendHorizontal, Timer, Trash2 } from 'lucide-react'
import { clock, must, sb, useLive, useLoad, type Message } from '../lib'
import { Avatar, Btn, IconBtn, oops, Problem } from '../ui'
import { useApp } from '../App'
import { useProject } from './Project'

const link = (s: string) => s.split(/(https?:\/\/[^\s<>"']+)/g).map((p, i) => i % 2 ? <a key={i} href={p} target="_blank" rel="noopener noreferrer">{p}</a> : p)
/** Project chat (itemId null) or the comments on one file. With `media`, comments can be pinned to a moment. */
export function Talk({ itemId, media, onList }: { itemId: string | null; media?: { now: () => number; seek: (s: number) => void }; onList?: (m: Message[]) => void }) {
  const { project, person, canAdmin } = useProject(), { me } = useApp(), [text, setText] = useState(''), [pin, setPin] = useState(!!media), [now, setNow] = useState(0), [more, setMore] = useState(100), end = useRef<HTMLDivElement>(null), stick = useRef(true)
  const x = useLoad(async () => { let q = sb.from('messages').select('*').eq('project_id', project.id); q = itemId ? q.eq('item_id', itemId) : q.is('item_id', null); return (must(await q.order('created_at', { ascending: false }).limit(more)) as Message[]).reverse() }, [project.id, itemId, more])
  useLive(['messages'], x.reload, project.id)
  useEffect(() => { onList?.(x.data ?? []); if (stick.current) end.current?.scrollIntoView({ block: 'nearest' }) }, [x.data])
  useEffect(() => { if (!media) return; const t = setInterval(() => setNow(media.now()), 300); return () => clearInterval(t) }, [media])
  const send = async () => { const body = text.trim(); if (!body) return; setText(''); stick.current = true; try { must(await sb.from('messages').insert({ project_id: project.id, item_id: itemId, body, at_seconds: media && pin ? Math.round(media.now() * 10) / 10 : null }).select('id')); await x.reload() } catch (e) { oops(e); setText(body) } }
  const list = media ? [...(x.data ?? [])].sort((a, b) => (a.at_seconds ?? 1e9) - (b.at_seconds ?? 1e9)) : x.data ?? []
  let last = ''
  return <div className="talk"><div className="talk-list" onScroll={e => { const d = e.currentTarget; stick.current = d.scrollHeight - d.scrollTop - d.clientHeight < 60 }}>
    {x.error && <Problem text={x.error} retry={x.reload} />}{x.data && x.data.length >= more && <Btn look="quiet" onClick={() => { stick.current = false; setMore(more + 200) }}>Show older messages</Btn>}
    {x.data && !list.length && <p className="dim talk-empty">{itemId ? (media ? 'No comments yet. Pause where you want to say something and write it here.' : 'No comments yet.') : 'No messages yet. Say hello to the team.'}</p>}
    {list.map((m, i) => { const p = person(m.user_id), d = new Date(m.created_at), dl = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), newDay = !media && dl !== last; last = dl
      const prev = list[i - 1], joined = !newDay && !media && prev?.user_id === m.user_id && +d - +new Date(prev.created_at) < 300e3
      return <div key={m.id}>{newDay && <div className="day-line">{dl}</div>}<div className={`msg ${joined ? 'joined' : ''}`}>{joined ? <span className="gap" /> : <Avatar p={p} size={34} />}<div className="grow">{!joined && <div className="who"><strong>{p?.name ?? 'Former member'}</strong><time>{d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</time></div>}
        <p dir="auto">{m.at_seconds != null && media && <button className="stamp" onClick={() => media.seek(m.at_seconds!)}>{clock(m.at_seconds)}</button>}{link(m.body)}</p></div>{(m.user_id === me.id || canAdmin) && <IconBtn icon={Trash2} size={15} label="Delete message" onClick={async () => { try { must(await sb.from('messages').delete().eq('id', m.id).select('id')) } catch (e) { oops(e) } x.reload() }} />}</div></div> })}<div ref={end} /></div>
    <form className="talk-form" onSubmit={e => { e.preventDefault(); send() }}>{media && <button type="button" className={`stamp ${pin ? 'on' : ''}`} aria-pressed={pin} onClick={() => setPin(!pin)} title="Pin the comment to this moment"><Timer size={14} />{clock(now)}</button>}
      <textarea rows={1} value={text} maxLength={4000} onChange={e => setText(e.target.value)} placeholder={itemId ? 'Add a comment' : 'Message the team'} aria-label={itemId ? 'Comment' : 'Message'} dir="auto" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send() } }} /><IconBtn icon={SendHorizontal} label="Send" type="submit" className="send" disabled={!text.trim()} /></form></div>
}
