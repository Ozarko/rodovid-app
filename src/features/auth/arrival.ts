import { z } from 'zod'

const named = z.object({ person: z.string().trim().min(1).max(300) })
let fresh = false

/** How somebody comes in by a link from a letter. Nothing of it stays in the address bar or in the storage. */
export const arrival = {
  take(name: 'join' | 'invite') {
    if (typeof window === 'undefined') return null
    const token = new URLSearchParams(window.location.hash.slice(1)).get(name)
    if (token !== null) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    return token
  },
  /** The invitation has been accepted, and the account has no password yet. */
  begin: () => {
    fresh = true
  },
  done: () => {
    fresh = false
  },
  fresh: () => fresh,
  /** The name the invitation was written for. Empty when the letter did not say it. */
  welcome: (about: unknown) => (fresh ? (named.safeParse(about).data?.person ?? '') : undefined),
}
