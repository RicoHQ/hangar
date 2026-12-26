import * as Y from 'yjs'
import { useEffect, useState } from 'react'
import { must, sb, type Profile } from './lib'

const enc = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
const dec = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const MAX = 180_000 // keep broadcasts under the realtime message limit

export type SaveState = 'saved' | 'saving' | 'offline'
/** Live shared document: edits merge between people (Yjs), travel over realtime, and are saved to the database. */
export class Collab {
  doc = new Y.Doc(); ready = false; error = ''; state: SaveState = 'saved'; people: Profile[] = []
  private chan; private base = 0; private pending: Uint8Array[] = []; private dirty = false
  private sendT: any; private saveT: any; private saving?: Promise<void>; private dead = false
  constructor(private id: string, me: Profile, private canEdit: boolean, private changed: () => void) {
    this.doc.on('update', (u: Uint8Array, origin: unknown) => {
      if (origin === 'remote' || !canEdit) return
      this.pending.push(u); this.dirty = true
      this.sendT ??= setTimeout(this.send, 100)
      if (this.state === 'saved') this.set('saving')
      clearTimeout(this.saveT); this.saveT = setTimeout(this.save, 1200)
    })
    this.chan = sb.channel(`item:${id}`, { config: { private: true, broadcast: { self: false }, presence: { key: crypto.randomUUID() } } })
      .on('broadcast', { event: 'u' }, ({ payload }) => { try { Y.applyUpdate(this.doc, dec(payload.d), 'remote') } catch {} })
      .on('broadcast', { event: 'reload' }, () => { this.pull().catch(() => {}) })
      .on('presence', { event: 'sync' }, () => {
        const seen = new Map<string, Profile>()
        for (const list of Object.values(this.chan.presenceState())) for (const p of list as any[]) if (p.id !== me.id) seen.set(p.id, p)
        this.people = [...seen.values()]; this.changed()
      })
      .on('presence', { event: 'join' }, () => { if (this.dirty) this.sendAll() }) // newcomers miss what is not saved yet
      .subscribe(s => {
        if (s !== 'SUBSCRIBED') return
        this.chan.track({ id: me.id, name: me.name, color: me.color })
        this.pull().then(() => { if (this.dirty) this.sendAll() }).catch(() => {}) // catch up after a dropped connection
      })
    this.pull().catch(e => { if (!this.ready) { this.error = e.message; this.changed() } })
    addEventListener('beforeunload', this.leaving); addEventListener('online', this.save); document.addEventListener('visibilitychange', this.hidden)
  }
  private set(s: SaveState) { if (this.state !== s) { this.state = s; if (!this.dead) this.changed() } }
  private async pull() {
    const r = must(await sb.from('item_content').select('data,version').eq('item_id', this.id).single()) as any
    if (r.data) Y.applyUpdate(this.doc, dec(r.data), 'remote')
    this.base = r.version
    if (!this.ready && !this.dead) { this.ready = true; this.error = ''; this.changed() }
  }
  private send = () => {
    this.sendT = undefined
    const d = enc(Y.mergeUpdates(this.pending)); this.pending = []
    if (d.length < MAX) this.chan.send({ type: 'broadcast', event: 'u', payload: { d } })
    else this.save().then(() => this.chan.send({ type: 'broadcast', event: 'reload', payload: {} }))
  }
  private sendAll() {
    const d = enc(Y.encodeStateAsUpdate(this.doc))
    if (d.length < MAX) this.chan.send({ type: 'broadcast', event: 'u', payload: { d } })
    else this.save().then(() => this.chan.send({ type: 'broadcast', event: 'reload', payload: {} }))
  }
  save = (): Promise<void> => {
    if (this.saving) return this.saving.then(() => this.save())
    if (!this.dirty) return Promise.resolve()
    clearTimeout(this.saveT)
    return this.saving = this.write().finally(() => { this.saving = undefined })
  }
  private async write() {
    this.set('saving')
    try {
      // only write on top of the version we merged; if someone saved first, merge theirs and try again
      for (let i = 0; i < 8; i++) {
        this.dirty = false
        const r = must(await sb.from('item_content').update({ data: enc(Y.encodeStateAsUpdate(this.doc)), version: this.base + 1 })
          .eq('item_id', this.id).eq('version', this.base).select('version')) as any[]
        if (r.length) { this.base = r[0].version; if (!this.dirty) this.set('saved'); return }
        this.dirty = true; await this.pull()
      }
      throw new Error('busy')
    } catch { this.dirty = true; this.set('offline'); if (!this.dead) this.saveT = setTimeout(this.save, 5000) }
  }
  private leaving = (e: BeforeUnloadEvent) => { if (this.dirty || this.saving) { this.save(); e.preventDefault() } }
  private hidden = () => { if (document.visibilityState === 'hidden') this.save() }
  destroy() {
    if (this.pending.length) { clearTimeout(this.sendT); this.send() }
    this.dead = true
    removeEventListener('beforeunload', this.leaving); removeEventListener('online', this.save); document.removeEventListener('visibilitychange', this.hidden)
    this.save().finally(() => { clearTimeout(this.saveT); sb.removeChannel(this.chan) })
  }
}
export function useCollab(id: string, me: Profile, canEdit: boolean) {
  const [c, setC] = useState<Collab | null>(null), [, tick] = useState(0)
  useEffect(() => {
    const x = new Collab(id, me, canEdit, () => tick(n => n + 1))
    setC(x); return () => { setC(null); x.destroy() }
  }, [id, me.id, canEdit])
  return c
}
