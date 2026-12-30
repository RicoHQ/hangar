import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fileUrl, forgetUrl, guessMime, must, sb, store, uploadItem, type Item, type Profile, keepLooks } from '../lib'
import { confirmDo, oops, toast } from '../ui'
import { useApp } from '../App'
import { useProject } from '../pages/Project'

/** Opens and saves a file for an editor, keeps unsaved work safe, and merges in what teammates saved meanwhile. */
export type Kit<T> = {
  read(b: Uint8Array, name: string): Promise<T>; write(t: T, name: string): Promise<Uint8Array>
  dirty(t: T): boolean; mark(t: T): void; watch(t: T, f: () => void): () => void
  /** Bring the difference between two versions into the open document. Returns how many changes came in, and where both people changed the same thing. */
  merge?(t: T, base: T, theirs: T): { n: number; clash: string[] }
  /** What to add to the address of a file that was saved under a new name. */ tail?: string
  /** The name to save under, when the opened type can only be read. */ name?(n: string, t?: T): string
}
type Stash = { t: any; base: Uint8Array; at: string; path: string }
const stash = new Map<string, Stash>()
export async function bytesOf(it: Pick<Item, 'storage_path' | 'name'>): Promise<Uint8Array> { forgetUrl(it.storage_path!); const r = await fetch(await fileUrl(it.storage_path!), { cache: 'no-store' }); if (!r.ok) throw new Error("This file couldn't be downloaded. Check your connection and try again."); return new Uint8Array(await r.arrayBuffer()) }

// unsaved work survives a crash or a closed tab, on this device only
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('hangar', 1); r.onupgradeneeded = () => r.result.createObjectStore('drafts'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
type Draft = { bytes: Uint8Array; at: string; when: number }
const idb = async <R,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<R>): Promise<R | null> => { try { const d = await db(); return await new Promise((ok, no) => { const q = f(d.transaction('drafts', mode).objectStore('drafts')); q.onsuccess = () => { ok(q.result); d.close() }; q.onerror = () => { no(q.error); d.close() } }) } catch { return null } }

export function useFile<T>(item: Item, kit: Kit<T>) {
  const { project, canEdit, reload, person } = useProject(), nav = useNavigate(), [t, setT] = useState<T | null>(null), [err, setErr] = useState(''), [, bump] = useState(0), [busy, setBusy] = useState(false), ref = useRef<{ t: T; base: Uint8Array; at: string; path: string } | null>(null), K = useRef(kit); K.current = kit; const busyR = useRef(false)
  useEffect(() => {
    let off = false, un = () => {}; setT(null); setErr(''); ref.current = null
    ;(async () => { try {
      const s = stash.get(item.id); if (s) { stash.delete(item.id); ref.current = s } else { const b = await bytesOf(item); let use = b; const d = await idb<Draft>('readonly', q => q.get(item.id)); if (off) return; let draft = false; if (d && canEdit) { if (d.at === item.updated_at && await confirmDo('Bring back unsaved work?', `Hangar closed before your changes to “${item.name}” were saved (${new Date(d.when).toLocaleString()}).`, 'Bring it back')) { use = d.bytes; draft = true } else idb('readwrite', q => q.delete(item.id)) } const doc = await K.current.read(use, draft ? K.current.name?.(item.name) ?? item.name : item.name); if (off) return; ref.current = { t: doc, base: b, at: item.updated_at, path: item.storage_path! }; if (draft) (ref.current as any).draft = true }
      un = K.current.watch(ref.current!.t, () => bump(n => n + 1)); setT(ref.current!.t)
    } catch (e: any) { console.error(e); if (!off) setErr(e.message || 'This file couldn\'t be opened.') } })()
    return () => { off = true; un(); const r = ref.current; if (r && K.current.dirty(r.t) && canEdit) { if (stash.size > 2) stash.delete(stash.keys().next().value!); stash.set(item.id, r); toast(`“${item.name}” has unsaved changes. Open it again to save them.`) } }
  }, [item.id])
  const dirty = !!t && (K.current.dirty(t) || !!(ref.current as any)?.draft)
  useEffect(() => { const f = (e: BeforeUnloadEvent) => { if (dirty && canEdit) e.preventDefault() }; addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f) }, [dirty])
  // every 12 seconds while there is something to lose
  useEffect(() => { if (!dirty || !canEdit) return; let slow = false; const f = async () => { const r = ref.current; if (!r || slow || busyR.current || !K.current.dirty(r.t)) return; const a = performance.now(); try { const b = await K.current.write(r.t, item.name); slow = performance.now() - a > 900; if (K.current.dirty(r.t)) await idb('readwrite', q => q.put({ bytes: b, at: r.at, when: Date.now() } as Draft, item.id)) } catch { /* the next save will say what's wrong */ } }, i = setInterval(f, 12000); return () => clearInterval(i) }, [dirty])
  const pull = useCallback(async (row: { updated_at: string; storage_path: string; updated_by?: string | null }): Promise<boolean> => {
    const r = ref.current; if (!r || row.updated_at === r.at) return true; const theirs = await bytesOf({ storage_path: row.storage_path, name: item.name }), same = theirs.length === r.base.length && theirs.every((v, i) => v === r.base[i]); if (same) { r.at = row.updated_at; r.path = row.storage_path; return true }
    const who = person(row.updated_by ?? null)?.name ?? 'Someone', k = K.current; if (!k.merge) return false
    const m = k.merge(r.t, await k.read(r.base, item.name), await k.read(theirs, item.name)); r.base = theirs; r.at = row.updated_at; r.path = row.storage_path; if (m.n) toast(m.clash.length ? `Added ${who}'s changes. You both changed ${m.clash.slice(0, 3).join(', ')}${m.clash.length > 3 ? ` and ${m.clash.length - 3} more` : ''}: yours was kept.` : `Added ${who}'s changes.`); bump(n => n + 1); return true }, [item.id])
  // someone else saved while this is open
  useEffect(() => { const r = ref.current; if (!t || !r || item.updated_at === r.at || busyR.current) return; const id = setTimeout(async () => { if (busyR.current || ref.current !== r || item.updated_at === r.at) return; try { const was = K.current.dirty(r.t); if (await pull(item as any) && !was && !(r as any).draft) K.current.mark(r.t) } catch { /* tried again when saving */ } }, 600); return () => clearTimeout(id) }, [item.updated_at, t])
  const save = useCallback(async (): Promise<boolean> => {
    const r = ref.current, k = K.current; if (!r || busyR.current) return false; if (!canEdit) { toast('You can look at this project but not change it.'); return false }
    busyR.current = true; setBusy(true); try {
      const row = must(await sb.from('items').select('updated_at,storage_path,updated_by,mime').eq('id', item.id).single()) as any
      if (row.updated_at !== r.at && !await pull(row)) { if (!await confirmDo('Someone else saved this file', 'It changed after you opened it. Saving now replaces their version with yours.', 'Save mine')) return false; r.path = row.storage_path }
      const name = k.name?.(item.name, r.t) ?? item.name, b = await k.write(r.t, name), mime = guessMime(name)
      if (name !== item.name) { const n = await uploadItem(project.id, item.parent_id, new Blob([b as BlobPart], { type: mime }), name); k.mark(r.t); stash.set(n.id, { t: r.t, base: b, at: n.updated_at, path: n.storage_path! }); ref.current = null; idb('readwrite', q => q.delete(item.id)); toast(`Saved as ${name}. The original file is unchanged.`); await reload(); nav(`/p/${project.id}/item/${n.id}${k.tail ?? ''}`, { replace: true }); return true }
      must(await sb.storage.from('files').update(row.storage_path, new Blob([b as BlobPart], { type: mime }), { contentType: mime, upsert: true })); const u = must(await sb.from('items').update({ size: b.length, mime: keepLooks(mime, row.mime) }).eq('id', item.id).select('updated_at').single()) as any
      r.at = u.updated_at; r.base = b; r.path = row.storage_path; delete (r as any).draft; forgetUrl(row.storage_path); k.mark(r.t); idb('readwrite', q => q.delete(item.id)); toast('Saved'); reload(); return true
    } catch (e) { oops(e); return false } finally { busyR.current = false; setBusy(false) } }, [item.id, item.name, canEdit])
  return { t, err, dirty, busy, save, canEdit, base: ref.current?.base }
}

/** Who else has this file open, and where they are in it. */
export type Peer = Profile & { key: string; at?: string }
export function usePeople(id: string, at?: string): Peer[] {
  const { me } = useApp(), [ps, set] = useState<Peer[]>([]), ch = useRef<any>(null), last = useRef(at), on = useRef(false); last.current = at
  useEffect(() => { const key = crypto.randomUUID(), c = sb.channel(`item:${id}`, { config: { private: true, presence: { key } } }); ch.current = c; on.current = false; c.on('presence', { event: 'sync' }, () => { const o: Peer[] = []; for (const [k, l] of Object.entries(c.presenceState())) if (k !== key) { const p = (l as any[]).at(-1); if (p) o.push({ id: p.id, name: p.name, color: p.color, at: p.at, key: k }) } set(o) }).subscribe(s => { if (s === 'SUBSCRIBED') { on.current = true; c.track({ id: me.id, name: me.name, color: me.color, at: last.current }) } }); return () => { sb.removeChannel(c) } }, [id])
  useEffect(() => { if (!on.current) return; const t = setTimeout(() => ch.current?.track({ id: me.id, name: me.name, color: me.color, at }), 250); return () => clearTimeout(t) }, [at])
  return ps
}
export const pref = <T,>(k: string, d: T): T => { try { const v = store.get(k); return v === null ? d : JSON.parse(v) } catch { return d } }
