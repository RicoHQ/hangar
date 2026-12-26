import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Aperture, BookOpen, Box, ChartSpline, Check, Database, File, FileArchive, FileAudio, FileCode2, FileText, FileType, FileType2, Film, Folder, Image, Mail, PenTool, Presentation, Sheet, Type, X, type LucideIcon } from 'lucide-react'
import type { Kind, Profile } from './lib'
import { store } from './lib'

// ---- buttons ----
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon; look?: 'main' | 'plain' | 'quiet' | 'danger' }
export function Btn({ icon: I, look = 'plain', children, className = '', ...p }: BtnProps) {
  return <button type="button" {...p} className={`btn ${look} ${className}`}>{I && <I size={18} aria-hidden />}{children}</button>
}
export function IconBtn({ icon: I, label, on, size = 20, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; on?: boolean; size?: number }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={on} {...p} className={`icon-btn ${on ? 'on' : ''} ${className}`}><I size={size} aria-hidden /></button>
}

// ---- toasts ----
type Toast = { id: number; text: string; bad?: boolean; undo?: () => void }
let push: (t: Omit<Toast, 'id'>) => void = () => {}
export const toast = (text: string, undo?: () => void) => push({ text, undo })
export const oops = (e: any) => push({ text: e?.message || String(e), bad: true })
export function Toasts() {
  const [list, set] = useState<Toast[]>([])
  push = t => { const id = Date.now() + Math.random(); set(l => [...l.slice(-2), { ...t, id }]); setTimeout(() => set(l => l.filter(x => x.id !== id)), t.bad || t.undo ? 7000 : 3500) }
  return createPortal(<div className="toasts" role="status">{list.map(t => <div key={t.id} className={`toast ${t.bad ? 'bad' : ''}`}><span>{t.text}</span>
    {t.undo && <button onClick={() => { t.undo!(); set(l => l.filter(x => x !== t)) }}>Undo</button>}
    <button aria-label="Dismiss" onClick={() => set(l => l.filter(x => x !== t))}><X size={16} /></button></div>)}</div>, document.body)
}

// ---- dialogs ----
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); d.querySelector<HTMLElement>('[data-first]')?.focus(); return () => d.close() }, [])
  return createPortal(<dialog ref={ref} className={`modal ${wide ? 'wide' : ''}`} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onPointerDown={e => { if (e.target === ref.current) onClose() }}>
    <div className="modal-in"><header><h2>{title}</h2><IconBtn icon={X} label="Close" onClick={onClose} /></header>{children}</div></dialog>, document.body)
}
type Ask = { title: string; text?: string; value?: string; label?: string; action: string; danger?: boolean; done: (v: string | null) => void }
let openAsk: (a: Ask) => void = () => {}
/** Ask for a name. Resolves to null when cancelled. */
export const askText = (title: string, label: string, value = '', action = 'Save') => new Promise<string | null>(done => openAsk({ title, label, value, action, done }))
export const confirmDo = (title: string, text: string, action: string) => new Promise<boolean>(r => openAsk({ title, text, action, danger: true, done: v => r(v !== null) }))
export function Asker() {
  const [a, set] = useState<Ask | null>(null), input = useRef<HTMLInputElement>(null)
  openAsk = set
  useEffect(() => { const i = input.current; if (i) { i.focus(); const dot = i.value.lastIndexOf('.'); i.setSelectionRange(0, dot > 0 ? dot : i.value.length) } }, [a])
  if (!a) return null
  const end = (v: string | null) => { set(null); a.done(v) }
  return <Modal title={a.title} onClose={() => end(null)}><form onSubmit={e => { e.preventDefault(); const v = input.current ? input.current.value.trim() : ''; if (input.current && !v) return; end(v) }}>
    {a.text && <p>{a.text}</p>}
    {a.label && <label className="field"><span>{a.label}</span><input ref={input} defaultValue={a.value} maxLength={200} dir="auto" required /></label>}
    <footer><Btn onClick={() => end(null)}>Cancel</Btn><Btn type="submit" look={a.danger ? 'danger' : 'main'}>{a.action}</Btn></footer></form></Modal>
}

// ---- menus ----
export type MenuItem = { label: string; icon?: LucideIcon; run: () => void; danger?: boolean; on?: boolean; hint?: string } | '-' | false | null | undefined
export function useMenu() {
  const [at, set] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const open = (e: { clientX: number; clientY: number; currentTarget?: any; type?: string; preventDefault?: () => void }, items: MenuItem[]) => {
    e.preventDefault?.()
    if (e.type === 'contextmenu') return set({ x: e.clientX, y: e.clientY, items })
    const r = e.currentTarget.getBoundingClientRect(); set({ x: r.left, y: r.bottom + 6, items })
  }
  return { open, menu: at && <MenuBox {...at} close={() => set(null)} /> }
}
function MenuBox({ x, y, items, close }: { x: number; y: number; items: MenuItem[]; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const b = ref.current!, r = b.getBoundingClientRect(), back = document.activeElement as HTMLElement
    b.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px'; b.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px'
    ;(b.querySelector('button') as HTMLElement)?.focus({ preventScroll: true })
    return () => { if (!document.activeElement || document.activeElement === document.body) back?.focus?.() }
  }, [])
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); return close() }
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return
    e.preventDefault(); const l = [...ref.current!.querySelectorAll('button')]; l[(l.indexOf(document.activeElement as any) + d + l.length) % l.length].focus()
  }
  return createPortal(<div className="menu-back" onPointerDown={e => { if (e.target === e.currentTarget) close() }} onContextMenu={e => { e.preventDefault(); close() }}>
    <div ref={ref} className="menu" role="menu" onKeyDown={key}>{items.map((m, i) => !m ? null : m === '-' ? <hr key={i} /> :
      <button key={i} role="menuitem" className={m.danger ? 'danger' : ''} onClick={() => { close(); m.run() }}>{m.icon && <m.icon size={18} aria-hidden />}<span>{m.label}</span>{m.hint && <kbd>{m.hint}</kbd>}{m.on && <Check size={16} />}</button>)}</div></div>, document.body)
}
/** A small panel under a button, for swatches and settings. */
export function Pop({ button, children, label, className = '' }: { button: ReactNode; children: (close: () => void) => ReactNode; label: string; className?: string }) {
  const [at, set] = useState<DOMRect | null>(null), box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!at || !box.current) return
    const b = box.current, r = b.getBoundingClientRect()
    b.style.left = Math.max(8, Math.min(at.left, innerWidth - r.width - 8)) + 'px'
    b.style.top = (at.bottom + 6 + r.height > innerHeight ? Math.max(8, at.top - r.height - 6) : at.bottom + 6) + 'px'
  }, [at])
  const close = () => set(null)
  useEffect(() => { if (!at) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); set(null) } }; addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true) }, [at])
  return <><button type="button" className={`icon-btn ${className}`} title={label} aria-label={label} aria-expanded={!!at} onMouseDown={e => e.preventDefault()} onClick={e => set(e.currentTarget.getBoundingClientRect())}>{button}</button>
    {at && createPortal(<div className="menu-back" onPointerDown={e => { if (e.target === e.currentTarget) close() }}><div className="menu pop" ref={box}>{children(close)}</div></div>, document.body)}</>
}

// ---- people, files ----
export function Avatar({ p, size = 32 }: { p?: Profile | null; size?: number }) {
  const n = p?.name ?? '?', parts = n.trim().split(/\s+/)
  return <span className="avatar" title={p?.name ?? 'Former member'} style={{ background: p?.color ?? '#51626b', width: size, height: size, fontSize: size * .4 }}>{(parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase()}</span>
}
export const ICONS: Record<Kind, LucideIcon> = { folder: Folder, doc: FileText, board: PenTool, photo: Aperture, image: Image, video: Film, audio: FileAudio, pdf: FileType2, text: FileCode2, sheet: Sheet, slides: Presentation, word: FileType, data: Database, graph: ChartSpline, zip: FileArchive, model: Box, font: Type, book: BookOpen, mail: Mail, other: File }
export const KIND_NAME: Record<Kind, string> = { folder: 'Folder', doc: 'Doc', board: 'Whiteboard', photo: 'Photo project', image: 'Image', video: 'Video', audio: 'Audio', pdf: 'PDF', text: 'Text', sheet: 'Spreadsheet', slides: 'Slides', word: 'Word document', data: 'Database', graph: 'Graph', zip: 'Archive', model: '3D model', font: 'Font', book: 'Ebook', mail: 'Email', other: 'File' }
export function KindIcon({ kind, size = 22 }: { kind: Kind; size?: number }) { const I = ICONS[kind]; return <span className={`kind k-${kind}`}><I size={size} aria-hidden /></span> }

export function Spinner({ label = 'Loading' }: { label?: string }) { return <div className="loading" role="status"><span className="spin" />{label}</div> }
export function Problem({ text, retry }: { text: string; retry?: () => void }) { return <div className="empty"><h2>This didn't load</h2><p>{text}</p>{retry && <Btn look="main" onClick={retry}>Try again</Btn>}</div> }
export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) { return <div className="empty"><h2>{title}</h2><p>{text}</p>{children && <div className="row center">{children}</div>}</div> }
export function Swatches({ value, colors, onPick, extra }: { value: string; colors: string[]; onPick: (c: string) => void; extra?: ReactNode }) {
  return <div className="swatches">{colors.map(c => <button type="button" key={c} aria-label={`Color ${c}`} aria-pressed={c === value} className={c === 'auto' ? 'auto' : ''} style={{ background: c === 'auto' ? undefined : c }} onMouseDown={e => e.preventDefault()} onClick={() => onPick(c)} />)}
    <label className="custom" title="Pick any color"><input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#2f6fed'} onChange={e => onPick(e.target.value)} aria-label="Pick any color" /></label>{extra}</div>
}
export function Mark({ size = 30 }: { size?: number }) {
  return <svg className="mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden><path d="M8 54V32a24 24 0 0 1 48 0v22z" fill="var(--mark)" /><path d="M18 54V35a14 14 0 0 1 28 0v19z" fill="var(--mark-in)" /><path d="M25 54V41h14v13z" fill="var(--mark)" /></svg>
}

// ---- theme ----
export type Theme = 'light' | 'dark' | 'system'
const mq = matchMedia('(prefers-color-scheme: dark)')
const Ctx = createContext<{ theme: Theme; dark: boolean; setTheme: (t: Theme) => void }>(null as any)
export const useTheme = () => useContext(Ctx)
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, set] = useState<Theme>((store.get('theme') as Theme) || 'system'), [sys, setSys] = useState(mq.matches)
  useEffect(() => { const f = () => setSys(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [])
  const dark = theme === 'dark' || (theme === 'system' && sys)
  useLayoutEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = dark ? '#0f2229' : '#e6eef0' }, [dark])
  return <Ctx value={{ theme, dark, setTheme: t => { store.set('theme', t); set(t) } }}>{children}</Ctx>
}
