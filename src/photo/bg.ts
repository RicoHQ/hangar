import type { Algo } from './algo'
let w: Worker | null = null, n = 0; const wait = new Map<number, [(v: any) => void, (e: any) => void]>()
/** Run a slow algorithm off the main thread. */
export function bg<K extends keyof Algo>(fn: K, ...args: Parameters<Algo[K]>): Promise<ReturnType<Algo[K]>> {
  if (!w) { w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); w.onmessage = e => { const p = wait.get(e.data.id); wait.delete(e.data.id); if (e.data.err) p?.[1](new Error(e.data.err)); else p?.[0](e.data.out) }; w.onerror = () => { wait.forEach(p => p[1](new Error('This took more memory than the browser allows. Try a smaller area.'))); wait.clear(); w = null } }
  return new Promise((ok, no) => { const id = ++n; wait.set(id, [ok, no]); w!.postMessage({ id, fn, args }) })
}
