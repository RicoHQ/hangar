import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { Btn, Modal } from './ui'

let prompt: any = null
const subs = new Set<() => void>(), tell = () => subs.forEach(f => f())
export function listenForInstall() {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; tell() })
  addEventListener('appinstalled', () => { prompt = null; tell() })
}
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
export function InstallButton({ look = 'plain' }: { look?: 'plain' | 'quiet' }) {
  const [, tick] = useState(0), [help, setHelp] = useState(false)
  useEffect(() => { const f = () => tick(n => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  if (installed()) return null
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua)
  return <><Btn look={look} icon={Download} onClick={async () => { if (!prompt) return setHelp(true); const p = prompt; prompt = null; await p.prompt(); tick(n => n + 1) }}>Install app</Btn>
    {help && <Modal title="Install Hangar" onClose={() => setHelp(false)}>
      {ios ? <ol className="steps"><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose "Add to Home Screen", then tap Add.</li></ol>
        : android ? <ol className="steps"><li>Open this page in Chrome.</li><li>Tap the three-dot menu.</li><li>Choose "Install app" or "Add to Home screen".</li></ol>
        : <ol className="steps"><li>Open this page in Chrome or Edge.</li><li>Click the install icon at the right end of the address bar.</li><li>On a Mac with Safari, use File, then "Add to Dock".</li></ol>}
    </Modal>}</>
}
