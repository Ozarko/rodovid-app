import { useSyncExternalStore } from 'react'

/** How much of the family the tree shows around the chosen person. */
export const reaches = {
  line: 'Пряма лінія',
  clan: 'Увесь рід',
  all: 'Уся родина',
} as const
export type Reach = keyof typeof reaches
const listeners = new Set<() => void>()
// It lasts until the page closes: the tree opens on the direct line, as it always did.
let chosen: Reach = 'line'

export const reachNow = () => chosen
export function widen(next: Reach) {
  chosen = next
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
export const useReach = () => useSyncExternalStore(subscribe, reachNow, () => 'line' as const)
