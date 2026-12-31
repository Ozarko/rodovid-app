import { useSyncExternalStore } from 'react'

// One cloth carries one tradition. The choice is a look, not a claim about the family.
export const traditions = {
  opillia: 'Опільська',
  lemko: 'Лемківська',
} as const
export type Tradition = keyof typeof traditions
const key = 'rodovid-tradition'
const listeners = new Set<() => void>()
let chosen: Tradition | undefined

export function isTradition(value: unknown): value is Tradition {
  return typeof value === 'string' && Object.hasOwn(traditions, value)
}
function read(): Tradition {
  if (chosen) return chosen
  let saved: string | null = null
  try {
    saved = localStorage.getItem(key)
  } catch {
    // Storage can be blocked. The default still works.
  }
  chosen = isTradition(saved) ? saved : 'opillia'
  return chosen
}
export function choose(next: Tradition) {
  chosen = next
  try {
    localStorage.setItem(key, next)
  } catch {
    // The choice then lasts until the page closes.
  }
  listeners.forEach((listener) => {
    listener()
  })
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function useTradition() {
  return useSyncExternalStore(subscribe, read, () => 'opillia' as const)
}
