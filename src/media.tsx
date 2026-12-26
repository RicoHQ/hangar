import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Camera, FastForward, Gauge, Maximize, Pause, PictureInPicture2, Play, Repeat, Rewind, SkipBack, SkipForward, StepBack, StepForward, Volume1, Volume2, VolumeX, X } from 'lucide-react'
import { clock, fileUrl, saveBlob, type Item, type Message } from './lib'
import { IconBtn, oops, useMenu } from './ui'

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]
/** Follow a media element's state. */
function useMedia(ref: RefObject<HTMLMediaElement | null>, key?: unknown) {
  const [s, set] = useState({ t: 0, d: 0, playing: false, vol: 1, muted: false, rate: 1, loop: false, buf: 0, wait: false, err: false })
  useEffect(() => {
    const m = ref.current; if (!m) return
    const f = (e?: Event) => set(o => ({ t: m.currentTime, d: Number.isFinite(m.duration) ? m.duration : m.seekable.length ? m.seekable.end(m.seekable.length - 1) : 0, playing: !m.paused, vol: m.volume, muted: m.muted, rate: m.playbackRate, loop: m.loop, buf: m.buffered.length ? m.buffered.end(m.buffered.length - 1) : 0, wait: e?.type === 'waiting' ? true : e?.type === 'playing' || e?.type === 'canplay' || e?.type === 'seeked' ? false : o.wait, err: !!m.error }))
    const ev = ['timeupdate', 'durationchange', 'play', 'pause', 'volumechange', 'ratechange', 'progress', 'waiting', 'playing', 'canplay', 'seeked', 'seeking', 'error', 'loadstart', 'ended']
    ev.forEach(n => m.addEventListener(n, f)); f(); return () => ev.forEach(n => m.removeEventListener(n, f))
  }, [ref, key])
  return [s, (loop: boolean) => { if (ref.current) { ref.current.loop = loop; set(o => ({ ...o, loop })) } }] as const
}
/** MediaRecorder files have no length until played to the end; this makes the browser work it out. */
function fixLength(m: HTMLMediaElement) {
  if (m.duration !== Infinity) return
  const back = () => { if (Number.isFinite(m.duration)) { m.removeEventListener('durationchange', back); m.currentTime = 0 } }
  m.addEventListener('durationchange', back); m.currentTime = 1e7
}
const toggle = (m: HTMLMediaElement | null) => { if (m) m.paused ? m.play().catch(e => e.name !== 'AbortError' && oops(new Error('Your browser can\'t play this file. Download it to open it in another app.'))) : m.pause() }
function Volume({ m, s }: { m: RefObject<HTMLMediaElement | null>; s: { vol: number; muted: boolean } }) {
  const v = s.muted ? 0 : s.vol
  return <span className="volume"><IconBtn icon={v === 0 ? VolumeX : v < .5 ? Volume1 : Volume2} label={s.muted ? 'Unmute' : 'Mute'} onClick={() => { m.current!.muted = !m.current!.muted }} /><input type="range" min={0} max={1} step={.02} value={v} aria-label="Volume" onChange={e => { m.current!.volume = +e.target.value; m.current!.muted = false }} /></span>
}

export function VideoPlayer({ url, name, notes, api }: { url: string; name: string; notes: Message[]; api: RefObject<{ now: () => number; seek: (s: number) => void } | null> }) {
  const v = useRef<HTMLVideoElement>(null), box = useRef<HTMLDivElement>(null), [s, setLoop] = useMedia(v, url), { open, menu } = useMenu(), [quiet, setQuiet] = useState(false), idle = useRef<any>(0), [full, setFull] = useState(false)
  useEffect(() => { api.current = { now: () => v.current?.currentTime ?? 0, seek: t => { if (v.current) v.current.currentTime = t } }; return () => { api.current = null } }, [url])
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => { document.removeEventListener('fullscreenchange', f); clearTimeout(idle.current) } }, [])
  const wake = () => { setQuiet(false); clearTimeout(idle.current); idle.current = setTimeout(() => setQuiet(true), 2500) }
  const seek = (d: number) => { const m = v.current!; m.currentTime = Math.max(0, Math.min(s.d || 1e9, m.currentTime + d)); wake() }
  const fs = () => { if (document.fullscreenElement) return document.exitFullscreen(); if (typeof box.current!.requestFullscreen === "function") box.current!.requestFullscreen(); else (v.current as any).webkitEnterFullscreen?.() }
  const frame = () => { const m = v.current!, c = document.createElement('canvas'); c.width = m.videoWidth; c.height = m.videoHeight; try { c.getContext('2d')!.drawImage(m, 0, 0); c.toBlob(b => b && saveBlob(b, `${name.replace(/\.\w+$/, '')} at ${clock(m.currentTime).replaceAll(':', '.')}.png`)) } catch { oops(new Error("This video doesn't allow saving frames.")) } }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input:not([type=range]),textarea,select,dialog,.menu') || e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase(), go: Record<string, () => void> = { ' ': () => toggle(v.current), k: () => toggle(v.current), arrowleft: () => seek(-5), arrowright: () => seek(5), j: () => seek(-10), l: () => seek(10), f: fs, m: () => { v.current!.muted = !v.current!.muted }, ',': () => { v.current!.pause(); seek(-1 / 30) }, '.': () => { v.current!.pause(); seek(1 / 30) } }
      if (go[k] && !(k === ' ' && (e.target as HTMLElement).closest('button'))) { e.preventDefault(); go[k](); wake() }
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  })
  return <div ref={box} className={`video ${quiet && s.playing ? 'quiet' : ''} ${full ? 'full' : ''}`} onPointerMove={wake} onPointerDown={wake}>
    <video ref={v} src={url} crossOrigin="anonymous" playsInline preload="metadata" onClick={() => toggle(v.current)} onDoubleClick={fs} onLoadedMetadata={e => fixLength(e.currentTarget)} />
    {s.wait && s.playing && <span className="spin big" />}{s.err && <p className="media-err">This browser can't play this video format. Download it to watch it in another app.</p>}
    {!s.playing && !s.err && <button className="big-play" aria-label="Play" onClick={() => toggle(v.current)}><Play size={34} fill="currentColor" /></button>}
    <div className="vbar"><div className="track"><input type="range" min={0} max={s.d || 1} step={.01} value={Math.min(s.t, s.d || 1)} aria-label="Position" aria-valuetext={clock(s.t)} style={{ '--p': `${s.d ? s.t / s.d * 100 : 0}%`, '--b': `${s.d ? s.buf / s.d * 100 : 0}%` } as any} onChange={e => { v.current!.currentTime = +e.target.value }} />
      {s.d > 0 && notes.filter(n => n.at_seconds != null && n.at_seconds <= s.d).map(n => <button key={n.id} className="pin" style={{ left: `${n.at_seconds! / s.d * 100}%` }} title={n.body.slice(0, 120)} aria-label={`Comment at ${clock(n.at_seconds!)}`} onClick={() => { v.current!.currentTime = n.at_seconds! }} />)}</div>
      <div className="vrow"><IconBtn icon={s.playing ? Pause : Play} label={s.playing ? 'Pause' : 'Play'} onClick={() => toggle(v.current)} /><IconBtn icon={Rewind} label="Back 10 seconds" onClick={() => seek(-10)} /><IconBtn icon={FastForward} label="Forward 10 seconds" onClick={() => seek(10)} /><Volume m={v} s={s} /><span className="time">{clock(s.t)} / {clock(s.d)}</span>
        <span className="push row"><span className="wide-only row"><IconBtn icon={StepBack} label="Previous frame" onClick={() => { v.current!.pause(); seek(-1 / 30) }} /><IconBtn icon={StepForward} label="Next frame" onClick={() => { v.current!.pause(); seek(1 / 30) }} /><IconBtn icon={Camera} label="Save this frame as an image" onClick={frame} /><IconBtn icon={Repeat} label="Loop" on={s.loop} onClick={() => setLoop(!s.loop)} />{document.pictureInPictureEnabled && <IconBtn icon={PictureInPicture2} label="Picture in picture" onClick={() => document.pictureInPictureElement ? document.exitPictureInPicture() : v.current!.requestPictureInPicture().catch(oops)} />}</span>
          <button className="rate" aria-label="Playback speed" onClick={e => open(e, RATES.map(r => ({ label: `${r}x`, on: r === s.rate, run: () => { v.current!.playbackRate = r } })))}>{s.rate}x</button><IconBtn icon={Maximize} label="Full screen" onClick={fs} /></span></div></div>{!full && menu}</div>
}

// ---- audio: one player for the whole app, so sound keeps going while you work ----
type AudioCtx_ = { item: Item | null; s: ReturnType<typeof useMedia>[0]; setLoop: (b: boolean) => void; el: RefObject<HTMLAudioElement | null>; load: (i: Item, list: Item[], play: boolean) => void; step: (d: 1 | -1) => void; stop: () => void; list: Item[] }
const Ctx = createContext<AudioCtx_>(null as any)
export const useAudio = () => useContext(Ctx)
export function MediaProvider({ children }: { children: ReactNode }) {
  const el = useRef<HTMLAudioElement>(null), [item, setItem] = useState<Item | null>(null), [list, setList] = useState<Item[]>([]), [s, setLoop] = useMedia(el), cur = useRef('')
  const load = (i: Item, l: Item[], play: boolean) => {
    setList(l); if (cur.current === i.id) { if (play) el.current!.play().catch(() => {}); return }
    cur.current = i.id; setItem(i); const a = el.current!, rate = a.playbackRate; a.pause()
    fileUrl(i.storage_path!).then(u => { if (cur.current !== i.id) return; a.src = u; a.defaultPlaybackRate = a.playbackRate = rate; if (play) a.play().catch(() => {}) }).catch(oops)
  }
  const at = list.findIndex(i => i.id === item?.id), step = (d: 1 | -1) => { if (d < 0 && el.current!.currentTime > 3) { el.current!.currentTime = 0; return } const n = list[at + d]; if (n) load(n, list, true) }
  const stop = () => { const a = el.current!; a.pause(); a.removeAttribute('src'); a.load(); cur.current = ''; setItem(null) }
  const stepRef = useRef(step); stepRef.current = step
  useEffect(() => { const a = el.current!, f = () => stepRef.current(1); a.addEventListener('ended', f); return () => a.removeEventListener('ended', f) }, [])
  useEffect(() => { const ms = navigator.mediaSession; if (!ms) return
    ms.metadata = item ? new MediaMetadata({ title: item.name, artist: 'Hangar' }) : null
    const h: [MediaSessionAction, () => void][] = [['play', () => el.current!.play()], ['pause', () => el.current!.pause()], ['previoustrack', () => stepRef.current(-1)], ['nexttrack', () => stepRef.current(1)]]; for (const [k, f] of h) try { ms.setActionHandler(k, item ? f : null) } catch {} }, [item])
  const loc = useLocation(), onPage = item && loc.pathname.endsWith(`/item/${item.id}`)
  return <Ctx value={{ item, s, setLoop, el, load, step, stop, list }}><audio ref={el} crossOrigin="anonymous" preload="metadata" onLoadedMetadata={e => fixLength(e.currentTarget)} />{children}
    {item && !onPage && <div className="mini" role="region" aria-label="Now playing"><progress max={s.d || 1} value={s.t} aria-hidden /><IconBtn icon={s.playing ? Pause : Play} label={s.playing ? 'Pause' : 'Play'} onClick={() => toggle(el.current)} /><Link to={`/p/${item.project_id}/item/${item.id}`} dir="auto">{item.name}</Link><span className="time">{clock(s.t)}</span>{list[at + 1] && <IconBtn icon={SkipForward} label="Next track" onClick={() => step(1)} />}<IconBtn icon={X} label="Close player" onClick={stop} /></div>}</Ctx>
}

const peaks = new Map<string, number[]>()
function usePeaks(i: Item) {
  const [p, set] = useState<number[] | null>(peaks.get(i.id) ?? null)
  useEffect(() => { set(peaks.get(i.id) ?? null); if (peaks.has(i.id) || i.size > 40e6) return; let on = true
    ;(async () => { const b = await (await fetch(await fileUrl(i.storage_path!))).arrayBuffer(), a = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(b), d = a.getChannelData(0), n = 160, w = Math.floor(d.length / n), out: number[] = []
      for (let k = 0; k < n; k++) { let m = 0; for (let j = k * w; j < (k + 1) * w; j += 8) { const x = Math.abs(d[j]); if (x > m) m = x } out.push(m) }
      const top = Math.max(...out, .01); const r = out.map(x => x / top); peaks.set(i.id, r); if (on) set(r) })().catch(() => {}); return () => { on = false } }, [i.id])
  return p
}
export function AudioPlayer({ item, tracks, notes, api }: { item: Item; tracks: Item[]; notes: Message[]; api: RefObject<{ now: () => number; seek: (s: number) => void } | null> }) {
  const a = useAudio(), { s, el } = a, { open, menu } = useMenu(), p = usePeaks(item), mine = a.item?.id === item.id, flat = useMemo(() => Array(160).fill(.12), [])
  useEffect(() => { if (!a.item || a.el.current!.paused) a.load(item, tracks, false) }, [item.id])
  useEffect(() => { api.current = { now: () => mine ? el.current!.currentTime : 0, seek: t => { if (!mine) a.load(item, tracks, true); else el.current!.currentTime = t } }; return () => { api.current = null } })
  const t = mine ? s.t : 0, d = mine ? s.d : 0, f = d ? t / d : 0, playing = mine && s.playing
  const jump = (n: number) => { if (mine) el.current!.currentTime = Math.max(0, Math.min(d, t + n)) }
  return <div className="audio"><h2 dir="auto">{item.name}</h2>
    <div className="wave"><svg viewBox="0 0 640 100" preserveAspectRatio="none" aria-hidden>{(p ?? flat).map((v, i) => <rect key={i} x={i * 4} width={2.6} y={50 - Math.max(v * 48, 1.5)} height={Math.max(v * 96, 3)} rx={1.2} className={i / 160 < f ? 'past' : ''} />)}</svg>
      <input type="range" min={0} max={d || 1} step={.01} value={t} disabled={!mine} aria-label="Position" aria-valuetext={clock(t)} onChange={e => { el.current!.currentTime = +e.target.value }} />
      {d > 0 && notes.filter(n => n.at_seconds != null && n.at_seconds <= d).map(n => <button key={n.id} className="pin" style={{ left: `${n.at_seconds! / d * 100}%` }} title={n.body.slice(0, 120)} aria-label={`Comment at ${clock(n.at_seconds!)}`} onClick={() => { el.current!.currentTime = n.at_seconds! }} />)}</div>
    <div className="row between time"><span>{clock(t)}</span><span>{clock(d)}</span></div>
    {mine && s.err && el.current?.src && <p className="error">This browser can't play this audio format. Download it to listen in another app.</p>}
    <div className="audio-keys"><IconBtn icon={SkipBack} label="Previous track" disabled={!mine} onClick={() => a.step(-1)} /><IconBtn icon={Rewind} label="Back 10 seconds" onClick={() => jump(-10)} /><button className="play-main" aria-label={playing ? 'Pause' : 'Play'} onClick={() => mine ? toggle(el.current) : a.load(item, tracks, true)}>{playing ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" />}</button><IconBtn icon={FastForward} label="Forward 10 seconds" onClick={() => jump(10)} /><IconBtn icon={SkipForward} label="Next track" disabled={!mine || tracks.findIndex(x => x.id === item.id) >= tracks.length - 1} onClick={() => a.step(1)} /></div>
    <div className="audio-more"><IconBtn icon={Repeat} label="Loop" on={s.loop} onClick={() => a.setLoop(!s.loop)} /><Volume m={el} s={s} /><button className="rate" aria-label="Playback speed" onClick={e => open(e, RATES.map(r => ({ label: `${r}x`, on: r === s.rate, run: () => { el.current!.playbackRate = r; el.current!.defaultPlaybackRate = r } })))}><Gauge size={16} />{s.rate}x</button></div>{menu}
    {tracks.length > 1 && <div className="tracks"><h3>In this folder</h3><ul className="list">{tracks.map(x => <li key={x.id}><Link className={x.id === item.id ? 'sel' : ''} to={`/p/${x.project_id}/item/${x.id}`}><Play size={15} aria-hidden /><span className="grow" dir="auto">{x.name}</span></Link></li>)}</ul></div>}</div>
}
