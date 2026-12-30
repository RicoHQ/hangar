import { createClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'

// Public values, safe to publish: access is controlled by the row level security rules in supabase/schema.sql
const URL_: string = import.meta.env.VITE_SUPABASE_URL || 'https://c--82e6e678-9135-4904-b895-07304502ae17-prod.lovable.cloud'
const KEY: string = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_jPbPebJx4SwyoMQfDl2APg_p-yj-_bd'
export const isRecovery = /type=recovery/.test(location.hash)
// implicit flow so a password reset link works on any device, not only the one that asked for it
export const sb = createClient(URL_, KEY, { auth: { flowType: 'implicit' } })
export const BASE = import.meta.env.BASE_URL
export const appUrl = location.origin + BASE

export type Role = 'owner' | 'admin' | 'editor' | 'viewer'
export type Profile = { id: string; name: string; color: string }
export type Project = { id: string; name: string; description: string; color: string; status: 'active' | 'paused' | 'done'; due_date: string | null; owner_id: string; created_at: string; updated_at: string }
export type Member = { project_id: string; user_id: string; role: Role; joined_at: string; profile: Profile }
export type ItemType = 'folder' | 'file' | 'doc' | 'board'
export type Item = { id: string; project_id: string; parent_id: string | null; type: ItemType; name: string; mime: string | null; size: number; storage_path: string | null; created_by: string | null; updated_by: string | null; created_at: string; updated_at: string; trashed_at: string | null }
export type TaskStatus = 'todo' | 'doing' | 'review' | 'done'
export type Task = { id: string; project_id: string; title: string; notes: string; status: TaskStatus; priority: 'low' | 'normal' | 'high'; assignee: string | null; due_date: string | null; position: number; created_at: string }
export type Message = { id: string; project_id: string; item_id: string | null; user_id: string; body: string; at_seconds: number | null; created_at: string }
export type Activity = { id: number; project_id: string; user_id: string | null; verb: string; subject: string; item_id: string | null; created_at: string }

/** Unwrap a Supabase reply, turning its error into a readable exception. */
export function must<T>(r: { data: T; error: any }): NonNullable<T> {
  if (r.error) throw new Error(friendly(r.error.message))
  return r.data as NonNullable<T>
}
export function friendly(m = ''): string {
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'No connection. Check your internet and try again.'
  if (/row-level security|permission denied/i.test(m)) return "You don't have permission to do that in this project."
  if (/Invalid login/i.test(m)) return "That email and password don't match."
  if (/not confirmed/i.test(m)) return 'Confirm your email first: open the link we sent you.'
  if (/rate limit|only request this after/i.test(m)) return 'Too many emails were sent just now. Wait a little and try again.'
  if (/exceeded the maximum allowed size|Payload too large/i.test(m)) return 'This file is larger than the storage limit.'
  return m || 'Something went wrong.'
}
/** PostgREST caps each reply at 1000 rows, so page through. */
export async function all<T>(q: (from: number, to: number) => PromiseLike<{ data: any; error: any }>): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; ; i += 1000) { const d = must(await q(i, i + 999)) as T[]; out.push(...d); if (d.length < 1000) return out }
}

/** Loads data, and reloads when you come back to the tab. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState('')
  const seq = useRef(0)
  const load = useCallback(async () => {
    const n = ++seq.current
    try { const d = await fn(); if (n === seq.current) { setData(d); setError('') } }
    catch (e: any) { if (n === seq.current) setError(friendly(e.message)) }
  }, deps) // eslint-disable-line
  useEffect(() => {
    setData(null); setError(''); load()
    const f = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', f); addEventListener('online', f)
    return () => { seq.current++; document.removeEventListener('visibilitychange', f); removeEventListener('online', f) }
  }, [load])
  return { data, error, reload: load, setData }
}
let chan = 0
/** Calls back shortly after any of these tables change. */
export function useLive(tables: string[], cb: () => void, projectId?: string) {
  const ref = useRef(cb); ref.current = cb
  useEffect(() => {
    let t: any
    const c = sb.channel(`live-${++chan}`)
    for (const table of tables) c.on('postgres_changes' as any, { event: '*', schema: 'public', table }, (p: any) => {
      const pid = p.new?.project_id ?? (table === 'projects' ? p.new?.id : undefined)
      if (projectId && pid && pid !== projectId) return
      clearTimeout(t); t = setTimeout(() => ref.current(), 150)
    })
    c.subscribe()
    return () => { clearTimeout(t); sb.removeChannel(c) }
  }, [tables.join(), projectId])
}

// ---- files ----
const urls = new Map<string, { url: string; until: number }>()
export async function fileUrl(path: string): Promise<string> {
  const hit = urls.get(path)
  if (hit && hit.until > Date.now()) return hit.url
  const d = must(await sb.storage.from('files').createSignedUrl(path, 6 * 3600))
  urls.set(path, { url: d.signedUrl, until: Date.now() + 5 * 3600e3 })
  return d.signedUrl
}
export const forgetUrl = (path: string) => urls.delete(path)
export function useFileUrl(path: string | null | undefined) {
  const [s, set] = useState<{ path?: string; url?: string; error?: string }>({})
  useEffect(() => {
    if (!path) return
    let on = true
    fileUrl(path).then(url => on && set({ path, url }), e => on && set({ path, error: e.message }))
    return () => { on = false }
  }, [path])
  return s.path === path ? s : {}
}
export async function download(it: Item) {
  const d = must(await sb.storage.from('files').createSignedUrl(it.storage_path!, 300, { download: it.name }))
  const a = document.createElement('a'); a.href = d.signedUrl; a.download = it.name; document.body.append(a); a.click(); a.remove()
}
export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3)
}
const safe = (n: string) => n.normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(-80) || 'file'

/** Upload bytes with progress. Returns the storage path. */
export async function putFile(projectId: string, itemId: string, file: Blob, name: string, onProgress?: (p: number) => void, signal?: AbortSignal) {
  const { data } = await sb.auth.getSession()
  const path = `${projectId}/${itemId}/${crypto.randomUUID().slice(0, 8)}-${safe(name)}`
  await new Promise<void>((ok, no) => {
    const x = new XMLHttpRequest()
    x.open('POST', `${URL_}/storage/v1/object/files/${path}`)
    x.setRequestHeader('authorization', `Bearer ${data.session?.access_token}`); x.setRequestHeader('apikey', KEY)
    x.setRequestHeader('content-type', file.type || guessMime(name)); x.setRequestHeader('cache-control', 'max-age=3600')
    x.upload.onprogress = e => e.lengthComputable && onProgress?.(e.loaded / e.total)
    x.onload = () => { if (x.status < 300) return ok(); let m = ''; try { m = JSON.parse(x.responseText).message } catch {} no(new Error(friendly(m || (x.status === 413 ? 'Payload too large' : 'Upload failed.')))) }
    x.onerror = () => no(new Error(friendly('Failed to fetch'))); x.onabort = () => no(new Error('Upload cancelled'))
    signal?.addEventListener('abort', () => x.abort())
    x.send(file)
  })
  return path
}
export async function uploadItem(projectId: string, parentId: string | null, file: Blob, name: string, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<Item> {
  const id = crypto.randomUUID(), path = await putFile(projectId, id, file, name, onProgress, signal)
  const r = await sb.from('items').insert({ id, project_id: projectId, parent_id: parentId, type: 'file', name: name.slice(0, 200), mime: file.type || guessMime(name), size: file.size, storage_path: path }).select().single()
  if (r.error) { await sb.storage.from('files').remove([path]); must(r) }
  return r.data
}
export async function duplicate(it: Item, siblings: Item[]) {
  const dot = it.type === 'file' ? it.name.lastIndexOf('.') : -1, stem = dot > 0 ? it.name.slice(0, dot) : it.name, ext = dot > 0 ? it.name.slice(dot) : ''
  let name = `${stem} copy${ext}`; for (let i = 2; siblings.some(s => s.name === name); i++) name = `${stem} copy ${i}${ext}`
  const id = crypto.randomUUID(), base = { id, project_id: it.project_id, parent_id: it.parent_id, type: it.type, name: name.slice(0, 200), mime: it.mime }
  if (it.type === 'file') {
    const path = `${it.project_id}/${id}/${it.storage_path!.split('/').pop()}`
    must(await sb.storage.from('files').copy(it.storage_path!, path))
    must(await sb.from('items').insert({ ...base, mime: it.mime, size: it.size, storage_path: path }).select())
  } else {
    const c = must(await sb.from('item_content').select('data').eq('item_id', it.id).single()) as any
    must(await sb.from('items').insert(base).select())
    must(await sb.from('item_content').update({ data: c.data, version: 1 }).eq('item_id', id).select())
  }
}
/** Remove items for good, including everything stored for them and anything inside folders. */
export async function deleteForever(its: Item[], everything: Item[]) {
  const ids = new Set(its.map(i => i.id))
  for (let grew = true; grew;) { grew = false; for (const i of everything) if (i.parent_id && ids.has(i.parent_id) && !ids.has(i.id)) { ids.add(i.id); grew = true } }
  for (const i of everything) if (ids.has(i.id) && i.type !== 'folder') await removeStored(i.project_id, i.id)
  must(await sb.from('items').delete().in('id', its.map(i => i.id)).select('id'))
}
export async function removeStored(projectId: string, itemId: string) {
  const dir = `${projectId}/${itemId}`
  for (;;) {
    const l = must(await sb.storage.from('files').list(dir, { limit: 100 }))
    if (!l.length) return
    const gone = must(await sb.storage.from('files').remove(l.map(f => `${dir}/${f.name}`)))
    if (!gone.length) throw new Error("Some stored files couldn't be removed.")
  }
}

const MIME: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac', opus: 'audio/ogg', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', psd: 'image/vnd.adobe.photoshop', psb: 'image/vnd.adobe.photoshop', tif: 'image/tiff', tiff: 'image/tiff', avif: 'image/avif', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12', xls: 'application/vnd.ms-excel', ods: 'application/vnd.oasis.opendocument.spreadsheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', accdb: 'application/vnd.ms-access', mdb: 'application/vnd.ms-access', sqlite: 'application/vnd.sqlite3', db: 'application/vnd.sqlite3', graph: 'application/vnd.hangar.graph+json', zip: 'application/zip', epub: 'application/epub+zip', md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', json: 'application/json' }
const CODE = /^(txt|md|markdown|csv|tsv|json|json5|jsonl|ndjson|geojson|topojson|kml|gpx|ics|vcf|vcard|srt|vtt|ass|ssa|sub|lrc|ipynb|tex|bib|rst|adoc|asciidoc|org|diff|patch|mdx|mts|cts|cjs|vue|svelte|astro|graphql|gql|proto|dart|zig|nim|ex|exs|erl|hs|ml|fs|fsx|clj|lisp|el|scm|rkt|r|jl|m|mm|pl|pm|tcl|vb|vbs|bas|pas|f90|f|cob|asm|s|sol|v|sv|vhd|vhdl|cmake|make|mk|dockerfile|gradle|properties|conf|cfg|plist|nfo|url|webloc|desktop|service|editorconfig|npmrc|htaccess|hlsl|wgsl|frag|vert|comp|shader|cginc|uss|uxml|asmdef|prefab|unity|mat|meta|rbxlx|rbxmx|osu|cue|m3u|m3u8|pls|xspf|rss|atom|xsd|xslt?|resx|csproj|sln|props|targets|vcxproj|gn|bzl|nix|dhall|hcl|tf|tfvars|wat|js|mjs|ts|tsx|jsx|css|scss|html?|xml|ya?ml|toml|ini|cfg|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|sh|bat|ps1|sql|lua|luau|gd|tscn|tres|godot|glsl|log|env|gitignore)$/
export const ext = (n: string) => (n.includes('.') ? n.split('.').pop()! : '').toLowerCase()
export const guessMime = (n: string) => MIME[ext(n)] ?? 'application/octet-stream'
export type Kind = 'folder' | 'doc' | 'board' | 'photo' | 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'sheet' | 'slides' | 'word' | 'data' | 'graph' | 'zip' | 'model' | 'font' | 'book' | 'mail' | 'other'
/** By the end of the name, because browsers don't agree on what these are. */
const BY_EXT: [RegExp, Kind][] = [[/^(xlsx|xlsm|xltx|xltm|xls|xlsb|xlt|xlw|ods|ots|fods|csv|tsv|tab|dif|slk|sylk|dbf|numbers|wk1|wk3|wks|et)$/, 'sheet'], [/^(pptx|pptm|ppsx|ppsm|potx|potm|odp|otp|key)$/, 'slides'], [/^(docx|docm|dotx|dotm|doc|dot|odt|ott|rtf|pages)$/, 'word'], [/^(accdb|mdb|accde|mde|accdt|sqlite|sqlite3|db|db3|s3db|sl3)$/, 'data'], [/^(graph|ggb)$/, 'graph'],
  [/^(zip|tar|gz|tgz|7z|rar|bz2|tbz2?|xz|txz|jar|apk|cab|iso|whl|cbz|cbr|war|xpi|crx|unitypackage)$/, 'zip'], [/^(glb|gltf|bbmodel|obj|stl|ply|fbx|3mf|dae|3ds|off|vox|pcd|xyz|usdz|amf|wrl|vrml|step|stp|iges|igs|dxf)$/, 'model'], [/^(ttf|otf|woff2?|ttc)$/, 'font'], [/^(epub|fb2)$/, 'book'], [/^(eml|msg|mbox)$/, 'mail']]
export const byExt = (n: string): Kind | undefined => BY_EXT.find(([r]) => r.test(ext(n)))?.[1]
export function kindOf(i: Pick<Item, 'type' | 'mime' | 'name'>): Kind {
  if (i.type !== 'file') return i.type
  const b = i.mime?.split(';')[0], m = b && b !== 'application/octet-stream' ? b : guessMime(i.name)
  if (/\.(ts|tsx)$/i.test(i.name)) return 'text' // browsers call TypeScript "video/mp2t"
  const k = byExt(i.name); if (k) return k
  if (/photoshop/.test(m) || /\.ps[db]$/i.test(i.name)) return 'photo'
  if (m.startsWith('image/') && !/tiff|heic/.test(m)) return 'image'
  if (m.startsWith('video/')) return 'video'
  if (m.startsWith('audio/')) return 'audio'
  if (m === 'application/pdf') return 'pdf'
  if (m.startsWith('text/') || CODE.test(ext(i.name))) return 'text'
  return 'other'
}

// ---- how an item looks ----
/** Icon, color, labels and a note travel with the item, as extra parts after its file type: "text/plain; icon=Star; color=2d70b3". */
export type Looks = { icon?: string; color?: string; tags?: string[]; note?: string; pic?: string }
export const baseMime = (m: string | null | undefined) => (m ?? '').split(';')[0].trim()
export function looksOf(i: { mime: string | null }): Looks { const o: Looks = {}; if (!i.mime?.includes(';')) return o; for (const p of i.mime.split(';').slice(1)) { const [k, v = ''] = p.trim().split('='); let t = v; try { t = decodeURIComponent(v) } catch { continue } if (k === 'icon') o.icon = t; else if (k === 'color' && /^[0-9a-f]{6}$/i.test(t)) o.color = '#' + t; else if (k === 'tags') o.tags = t.split('\n').filter(Boolean); else if (k === 'note') o.note = t; else if (k === 'pic' && /^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/.test(t)) o.pic = t } return o }
export const withLooks = (mime: string | null | undefined, l: Looks, type: ItemType = 'file'): string | null => { const e = [l.icon && ['icon', l.icon], l.color && ['color', l.color.slice(1)], l.tags?.length && ['tags', l.tags.join('\n')], l.note && ['note', l.note], l.pic && ['pic', l.pic]].filter(Boolean) as [string, string][], b = baseMime(mime) || (type === 'folder' ? 'inode/directory' : type === 'file' ? 'application/octet-stream' : 'text/x-hangar'); return e.length ? b + e.map(([k, v]) => `; ${k}=${encodeURIComponent(v)}`).join('') : type === 'file' ? b : null }
/** A new file type for a saved file, keeping its icon and labels. */
export const keepLooks = (mime: string, was: string | null | undefined) => withLooks(mime, looksOf({ mime: was ?? null })) ?? mime

// ---- formatting ----
export const bytes = (n: number) => { const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1000 && i < 3) { n /= 1000; i++ } return `${i && n < 10 ? n.toFixed(1) : Math.round(n)} ${u[i]}` }
export const clock = (s: number) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(s % 60).padStart(2, '0') }
export function ago(d: string) {
  const s = (Date.now() - +new Date(d)) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 604800) return `${Math.floor(s / 86400)} d ago`
  return new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
export const day = (d: string) => new Date(d + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
export const today = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10) }
export const COLORS = ['#2f6fed', '#d9480f', '#0b8a5f', '#b3267a', '#8a6100', '#5b4bd6', '#0a7f96', '#51626b']
export const store = {
  get(k: string) { try { return localStorage.getItem('hangar-' + k) } catch { return null } },
  set(k: string, v: string) { try { localStorage.setItem('hangar-' + k, v) } catch {} },
}
