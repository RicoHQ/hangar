import { ALGO } from './algo'
self.onmessage = (e: MessageEvent) => { const { id, fn, args } = e.data; try { (self as any).postMessage({ id, out: (ALGO as any)[fn](...args) }) } catch (x: any) { (self as any).postMessage({ id, err: x.message }) } }
