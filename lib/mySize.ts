// Remembers her size on this device, so she chooses it once.
import { useMemo, useSyncExternalStore } from 'react'

const KEY = 'formelle_size'
const listeners = new Set<() => void>()
let memory = '' // used when storage is blocked (private mode)

const read = () => { try { return localStorage.getItem(KEY) || memory } catch { return memory } }
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

export type SizeKind = 'top' | 'trouser' | 'blazer' | 'set'
type Sizes = Partial<Record<SizeKind, string>>

const parse = (raw: string): Sizes => { try { return JSON.parse(raw) || {} } catch { return {} } }

export function kindOf(category: string): SizeKind {
  return category === 'trouser' || category === 'blazer' ? category : category === 'other' ? 'set' : 'top'
}

export function useMySize() {
  const raw = useSyncExternalStore(subscribe, read, () => '')
  const sizes = useMemo(() => parse(raw), [raw])
  return {
    // a blazer or a set starts from her top size until she says otherwise
    sizeFor: (kind: SizeKind) => sizes[kind] || (kind === 'trouser' ? undefined : sizes.top),
    setSize: (kind: SizeKind, size: string) => {
      const next = { ...parse(read()), [kind]: size }
      if (kind !== 'trouser' && !next.top) next.top = size
      memory = JSON.stringify(next)
      try { localStorage.setItem(KEY, memory) } catch { /* private mode */ }
      listeners.forEach(fn => fn())
    },
  }
}
