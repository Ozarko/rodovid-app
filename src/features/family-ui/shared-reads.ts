import type { QueryClient } from '@tanstack/react-query'
import { extras, hiddenRecords } from './extras'

// Several pages need the same lists. They are read once, and whoever leaves a page does not stop them for the others.
const unstopped = () => new AbortController().signal

/** Descriptions of photographs, chosen portraits and what is put away, for the whole family tree. */
export const extrasOf = (userId: string) => ({
  queryKey: ['extras', userId],
  retry: false as const,
  queryFn: () => extras(unstopped()),
})
/** What an administrator agreed to put away. */
export const hiddenOf = (userId: string) => ({
  queryKey: ['hidden', userId],
  retry: false as const,
  queryFn: () => hiddenRecords(unstopped()),
})
/**
 * Reads everything anew after a change. Nobody watches these two lists themselves, so without asking for them again
 * a second change made right after the first would be answered by a reading that began before it.
 */
export const refresh = (cache: QueryClient) =>
  Promise.all([
    cache.invalidateQueries(),
    cache.refetchQueries({ queryKey: ['hidden'] }),
    cache.refetchQueries({ queryKey: ['extras'] }),
  ])

export const minute = 60_000
/** A slow or missing network does not keep the form closed. */
const patience = 2500
/** Before someone writes, the page is compared with the archive, so nothing is written over a record that has changed. */
export async function compare(cache: QueryClient, userId: string) {
  const read = async () => {
    // If this fails, the form opens over what is known.
    await cache.query({ ...extrasOf(userId), staleTime: minute }).catch(() => undefined)
    await cache.refetchQueries({
      type: 'active',
      predicate: ({ queryKey: [what], state }) =>
        (what === 'profile' || what === 'contacts') && Date.now() - state.dataUpdatedAt > minute,
    })
  }
  await Promise.race([read(), new Promise((done) => setTimeout(done, patience))])
}
