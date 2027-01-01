import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'
import { knock } from '#/integrations/supabase/client'
import { pauseOf, type Trouble } from './trouble'
import { watch } from './watch'

export const useWatch = () => useSyncExternalStore(watch.subscribe, watch.now, watch.first)

/** Only what failed is asked for again. What has been read stays as it is. */
const anew = (cache: QueryClient) =>
  cache.refetchQueries({ type: 'active', predicate: ({ state }) => state.status === 'error' })

/** Asks whether the archive is back, and if so reads what is missing. */
export async function again(cache: QueryClient) {
  const { trying, outage } = watch.now()
  if (trying) return
  watch.trying(true)
  try {
    if (outage) await knock()
    if (!watch.now().outage) await anew(cache)
  } catch {
    // What is wrong has already been heard on the way.
  } finally {
    watch.trying(false)
  }
}
/** Tries again by itself, with longer and longer pauses, and only while somebody is looking. */
export function useReturn(trouble: Trouble | undefined) {
  const cache = useQueryClient()
  const { tries, trying } = useWatch()
  useEffect(() => {
    if (!trouble || trying) return
    const stop = new AbortController()
    const go = () => {
      if (document.hidden) document.addEventListener('visibilitychange', go, { once: true, signal: stop.signal })
      else void again(cache)
    }
    const soon = setTimeout(go, pauseOf(trouble, tries))
    return () => {
      clearTimeout(soon)
      stop.abort()
    }
  }, [cache, trouble, tries, trying])
}
