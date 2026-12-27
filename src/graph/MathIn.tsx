import { useEffect, useRef } from 'react'
import { MathfieldElement } from 'mathlive'
import 'mathlive/fonts.css'
import { FNS } from './parse'
/** The box formulas are typed in. Fractions, roots and powers appear as you type. */
MathfieldElement.fontsDirectory = null; MathfieldElement.soundsDirectory = null; (MathfieldElement as any).keypressSound = null; (MathfieldElement as any).plonkSound = null
const OWN = Object.keys(FNS).filter(f => f.length > 2 && !/^(sin|cos|tan|csc|sec|cot|arcsin|arccos|arctan|sinh|cosh|tanh|coth|ln|log|exp|min|max|gcd|sum|prod|sqrt|int|dot|var)$/.test(f)), SHORT: Record<string, string> = { ...Object.fromEntries(OWN.map(f => [f, `\\operatorname{${f}}`])), var: '\\operatorname{var}', nthroot: '\\sqrt[#?]{#?}', cbrt: '\\sqrt[3]{#?}', theta: '\\theta', inf: '\\infty', infinity: '\\infty', '...': '...', for: '\\operatorname{for}', d_dx: '\\frac{d}{dx}#?' }
export type MathApi = { focus: () => void; insert: (s: string) => void; el: MathfieldElement }
export function MathIn({ value, set, enter, back, up, down, focus, ro, label, api, paste }: { value: string; set: (v: string) => void; enter?: () => void; back?: () => void; up?: () => void; down?: () => void; focus?: () => void; ro?: boolean; label: string; api?: (a: MathApi | null) => void; paste?: (t: string) => boolean }) {
  const box = useRef<HTMLDivElement>(null), el = useRef<MathfieldElement | null>(null), cb = useRef({ set, enter, back, up, down, focus, paste }); cb.current = { set, enter, back, up, down, focus, paste }
  useEffect(() => { const m = new MathfieldElement(); el.current = m; m.setAttribute('aria-label', label); box.current!.append(m); m.smartFence = true; m.smartMode = false; (m as any).menuItems = []; m.mathVirtualKeyboardPolicy = matchMedia('(pointer:coarse)').matches ? 'auto' : 'manual'; m.inlineShortcuts = { ...m.inlineShortcuts, ...SHORT }; m.readOnly = !!ro; m.setValue(value, { silenceNotifications: true })
    m.addEventListener('input', () => cb.current.set(m.getValue('latex'))); m.addEventListener('focusin', () => cb.current.focus?.()); m.addEventListener('move-out', e => { const d = (e as CustomEvent).detail?.direction; if (d === 'upward') cb.current.up?.(); if (d === 'downward') cb.current.down?.() })
    m.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); cb.current.enter?.() } else if (e.key === 'Backspace' && !m.getValue().trim()) { e.preventDefault(); cb.current.back?.() } else if (e.key === 'Escape') m.blur() }, { capture: true }); m.addEventListener('paste', e => { const t = e.clipboardData?.getData('text/plain') ?? ''; if (cb.current.paste?.(t)) { e.preventDefault(); e.stopImmediatePropagation() } }, { capture: true })
    api?.({ focus: () => { m.focus(); m.executeCommand('moveToMathfieldEnd') }, insert: s => { m.focus(); m.insert(s, { selectionMode: 'placeholder', format: 'latex' }); cb.current.set(m.getValue('latex')) }, el: m }); return () => { api?.(null); m.remove() } }, [])
  useEffect(() => { const m = el.current; if (m && m.getValue('latex') !== value && !(m.hasFocus() && same(m.getValue('latex'), value))) m.setValue(value, { silenceNotifications: true }) }, [value]); useEffect(() => { if (el.current) el.current.readOnly = !!ro }, [ro])
  return <div className="mi" ref={box} /> }
const same = (a: string, b: string) => a.replace(/[\s{}]/g, '') === b.replace(/[\s{}]/g, '')
