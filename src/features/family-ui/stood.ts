import { useRouter } from '@tanstack/react-router'
import { useLayoutEffect } from 'react'

/** How far down a story was read when a relative was opened from it, for every entry of the browser history. */
const depths = new Map<string, number>()
let walking: string | undefined
const keyOf = (state: { __TSR_key?: string | undefined }) => state.__TSR_key ?? ''

/** The page glides to its top before the next story comes, so the router would remember the top. This remembers the place. */
export function keepDepth(state: { __TSR_key?: string | undefined }, top: number) {
  walking = keyOf(state)
  depths.set(walking, top)
}
/** Back leads to where the reader was on the story, as soon as the story is long enough again. */
export function useDepth(ready: boolean) {
  const router = useRouter()
  useLayoutEffect(
    () =>
      router.subscribe('onBeforeLoad', ({ fromLocation }) => {
        const from = fromLocation && keyOf(fromLocation.state)
        // By any other way the page is left where it stands, and the router itself remembers that.
        if (from !== undefined && from !== walking) depths.delete(from)
        walking = undefined
      }),
    [router],
  )
  useLayoutEffect(() => {
    const depth = depths.get(keyOf(router.latestLocation.state))
    if (!ready || depth === undefined) return
    const back = () => {
      window.scrollTo({ top: depth, behavior: 'instant' })
    }
    back()
    // The router puts a page it knows nothing about at the top in the same breath.
    return router.subscribe('onRendered', back)
  }, [ready, router])
}
