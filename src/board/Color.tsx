import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Pipette } from 'lucide-react'
import { store } from '../lib'
import { IconBtn } from '../ui'

const PALETTE = ['auto', '#000000', '#5b6b72', '#a9b6bb', '#ffffff', '#7a2e12', '#d92d20', '#e8730c', '#ffc629', '#ffe27a', '#0b8a5f', '#7bc96f', '#0a7f96', '#8cc7d2', '#2f6fed', '#1d3b8b', '#7a5af0', '#d23a8e', '#ffb3c7', '#e0b48a']
const toHsv = (hex: string) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, m = Math.max(r, g, b), d = m - Math.min(r, g, b); const h = !d ? 0 : m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, m ? d / m : 0, m] }
const toHex = ([h, s, v]: number[]) => '#' + [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0') }).join('')
let recent: string[] = (() => { try { return JSON.parse(store.get('recent-colors') ?? '[]') } catch { return [] } })()
export const used = (c: string) => { if (c === 'auto' || recent[0] === c) return; recent = [c, ...recent.filter(x => x !== c)].slice(0, 10); store.set('recent-colors', JSON.stringify(recent)) }
export const chip = (c: string) => ({ background: c === 'auto' ? 'var(--text)' : c })

export function ColorPicker({ value, ink, onPick, onDrop, other, onSwap }: { value: string; ink: string; onPick: (c: string) => void; onDrop?: () => void; other?: string; onSwap?: () => void }) {
  const real = value === 'auto' ? ink : value, [hsv, set] = useState(() => toHsv(real)), [hex, setHex] = useState(real), sent = useRef(real)
  useEffect(() => { if (real !== sent.current) { set(toHsv(real)); sent.current = real } setHex(real) }, [real])
  const send = (n: number[]) => { set(n); const h = toHex(n); sent.current = h; onPick(h) }
  const drag = (f: (x: number, y: number) => void) => (e: React.PointerEvent<HTMLDivElement>) => { if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId); else if (!e.buttons) return; const r = e.currentTarget.getBoundingClientRect(); f(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))) }
  const sv = drag((x, y) => send([hsv[0], x, 1 - y])), hu = drag(x => send([Math.min(359.9, x * 360), hsv[1], hsv[2]]))
  const key = (e: React.KeyboardEvent) => { const d = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, .02], ArrowDown: [0, -.02] }[e.key]; if (d) { e.preventDefault(); send([hsv[0], Math.max(0, Math.min(1, hsv[1] + d[0])), Math.max(0, Math.min(1, hsv[2] + d[1]))]) } }
  return <div className="picker">
    <div className="sv" tabIndex={0} role="slider" aria-label="Shade" aria-valuetext={hex} aria-valuenow={Math.round(hsv[2] * 100)} style={{ background: `linear-gradient(transparent,#000),linear-gradient(90deg,#fff,hsl(${hsv[0]} 100% 50%))` }} onPointerDown={sv} onPointerMove={sv} onKeyDown={key}><i style={{ left: hsv[1] * 100 + '%', top: (1 - hsv[2]) * 100 + '%', background: toHex(hsv) }} /></div>
    <div className="hue" onPointerDown={hu} onPointerMove={hu}><i style={{ left: hsv[0] / 3.6 + '%', background: `hsl(${hsv[0]} 100% 50%)` }} /></div>
    <div className="row nowrap"><span className="chip" style={chip(value)} /><input aria-label="Hex color" value={hex} maxLength={7} spellCheck={false} onChange={e => { let v = e.target.value.trim(); if (v && v[0] !== '#') v = '#' + v; setHex(v); if (/^#[0-9a-f]{6}$/i.test(v)) onPick(v.toLowerCase()) }} />{onDrop && <IconBtn icon={Pipette} size={18} label="Pick a color from the board (I)" onClick={onDrop} />}{onSwap && <button type="button" className="icon-btn" title="Swap with the second color (X)" aria-label="Swap with the second color" onClick={onSwap}><ArrowLeftRight size={15} /><span className="chip small" style={chip(other!)} /></button>}</div>
    {recent.length > 0 && <div className="chips" aria-label="Recent colors">{recent.map(c => <button key={c} type="button" aria-label={c} style={chip(c)} onClick={() => onPick(c)} />)}</div>}
    <div className="chips">{PALETTE.map(c => <button key={c} type="button" aria-label={c === 'auto' ? 'Automatic: dark on light, light on dark' : c} title={c === 'auto' ? 'Automatic: dark on light, light on dark' : c} aria-pressed={c === value} style={chip(c)} onClick={() => onPick(c)} />)}</div></div>
}
