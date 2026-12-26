import { useEffect, useRef, useState } from 'react'
import { Circle, Square } from 'lucide-react'
import { clock, uploadItem } from './lib'
import { Btn, Modal, oops, toast } from './ui'

export function Recorder({ mode, projectId, parent, onClose, onSaved }: { mode: 'voice' | 'screen'; projectId: string; parent: string | null; onClose: () => void; onSaved: () => void }) {
  const [state, set] = useState<'idle' | 'rec' | 'done' | 'saving'>('idle'), [secs, setSecs] = useState(0), [blob, setBlob] = useState<Blob | null>(null), [url, setUrl] = useState(''), [mic, setMic] = useState(true), [p, setP] = useState(0)
  const d = new Date(), [name, setName] = useState(`${mode === 'voice' ? 'Voice note' : 'Screen recording'} ${d.toLocaleDateString('en-CA')} ${d.toTimeString().slice(0, 5).replace(':', '.')}`)
  const r = useRef<MediaRecorder | null>(null), streams = useRef<MediaStream[]>([])
  const stopAll = () => { streams.current.forEach(s => s.getTracks().forEach(t => t.stop())); streams.current = [] }
  useEffect(() => () => { r.current && (r.current.onstop = null); stopAll() }, [])
  useEffect(() => { if (state !== 'rec') return; const t0 = Date.now(), t = setInterval(() => setSecs((Date.now() - t0) / 1000), 250); return () => clearInterval(t) }, [state])
  useEffect(() => { if (!blob) return; const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u) }, [blob])
  const start = async () => {
    try {
      let s: MediaStream
      if (mode === 'voice') { s = await navigator.mediaDevices.getUserMedia({ audio: true }); streams.current = [s] }
      else {
        const scr = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); streams.current = [scr]
        const voice = mic ? await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null) : null; if (voice) streams.current.push(voice)
        const ac = new AudioContext(), out = ac.createMediaStreamDestination(); let any = false
        for (const x of [scr, voice]) if (x?.getAudioTracks().length) { ac.createMediaStreamSource(new MediaStream(x.getAudioTracks())).connect(out); any = true }
        s = new MediaStream([...scr.getVideoTracks(), ...(any ? out.stream.getAudioTracks() : [])]); scr.getVideoTracks()[0].onended = () => r.current?.state === 'recording' && r.current.stop()
      }
      const type = (mode === 'voice' ? ['audio/webm;codecs=opus', 'audio/mp4'] : ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4']).find(t => MediaRecorder.isTypeSupported(t))
      const parts: Blob[] = [], m = r.current = new MediaRecorder(s, type ? { mimeType: type } : {})
      m.ondataavailable = e => parts.push(e.data); m.onstop = () => { stopAll(); setBlob(new Blob(parts, { type: m.mimeType.split(';')[0] })); set('done') }
      m.start(1000); setSecs(0); set('rec')
    } catch (e: any) { stopAll(); oops(e.name === 'NotAllowedError' ? new Error(`Allow ${mode === 'voice' ? 'the microphone' : 'screen sharing'} in your browser to record.`) : e.name === 'NotFoundError' ? new Error('No microphone was found.') : e) }
  }
  const save = async () => { set('saving'); try { const n = name.trim() || 'Recording'; await uploadItem(projectId, parent, blob!, n + (blob!.type.includes('mp4') ? (mode === 'voice' ? '.m4a' : '.mp4') : '.webm'), setP); toast('Recording saved to Files'); onSaved(); onClose() } catch (e) { oops(e); set('done') } }
  return <Modal title={mode === 'voice' ? 'Record voice' : 'Record screen'} onClose={() => { if (state === 'idle' || state === 'done') onClose() }}><div className="recorder">
    {state === 'idle' && <>{mode === 'screen' && <label className="check"><input type="checkbox" checked={mic} onChange={e => setMic(e.target.checked)} />Record my microphone too</label>}<Btn look="main" icon={Circle} onClick={start}>Start recording</Btn></>}
    {state === 'rec' && <><div className="rec-time" role="timer">{clock(secs)}</div><Btn look="danger" icon={Square} onClick={() => r.current!.stop()}>Stop</Btn></>}
    {(state === 'done' || state === 'saving') && <>{url && (mode === 'voice' ? <audio src={url} controls /> : <video src={url} controls playsInline />)}<label className="field"><span>Name</span><input value={name} onChange={e => setName(e.target.value)} maxLength={150} /></label>{state === 'saving' && <progress max={1} value={p} />}
      <footer><Btn onClick={() => { setBlob(null); set('idle') }} disabled={state === 'saving'}>Record again</Btn><Btn look="main" onClick={save} disabled={state === 'saving'}>Save to files</Btn></footer></>}</div></Modal>
}
