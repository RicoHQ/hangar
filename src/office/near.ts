import { useEffect, useRef, useState } from 'react'
import { small } from './ui'
/** The box that scrolls this element. A margin measured from the window does nothing inside a scrolling box. */
const scroller = (e: HTMLElement) => { for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowX + s.overflowY)) return p } return null }
/** True while the thing is within `screens` screens of view. With `keep` it stays true once it has been. */
export function useNear<T extends HTMLElement>(screens = 2, keep = false) {
  const r = useRef<T>(null), [on, set] = useState(false)
  useEffect(() => { const e = r.current!, o = new IntersectionObserver(l => { const v = l[l.length - 1].isIntersecting; set(v); if (v && keep) o.disconnect() }, { root: scroller(e), rootMargin: `${screens * 100}%` }); o.observe(e); return () => o.disconnect() }, [])
  return [r, on] as const
}
/** Pages that were drawn stay drawn. Only when they fill the memory set aside for them are the ones left longest ago let go, and those keep a small picture. */
const held = new Map<HTMLCanvasElement, { near: boolean; drop: () => void }>()
const area = (c: HTMLCanvasElement) => c.width * c.height
export function hold(c: HTMLCanvasElement, near: boolean, drop: () => void) { held.delete(c); held.set(c, { near, drop }); trim() }
export function left(c: HTMLCanvasElement, near: boolean) { const h = held.get(c); if (h) { held.delete(c); held.set(c, { ...h, near }); trim() } }
export function release(c: HTMLCanvasElement) { held.delete(c); c.width = c.height = 0 }
function trim() {
  let sum = 0; for (const c of held.keys()) sum += area(c); const most = small() ? 36e6 : 90e6
  for (const [c, h] of [...held]) { if (sum <= most) return; if (h.near) continue; sum -= area(c); held.delete(c); shrink(c); h.drop() }
}
function shrink(c: HTMLCanvasElement) { const k = Math.min(1, 220 / c.width), t = document.createElement('canvas'); t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k)); const g = t.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, t.width, t.height); c.width = t.width; c.height = t.height; c.getContext('2d')!.drawImage(t, 0, 0) }
