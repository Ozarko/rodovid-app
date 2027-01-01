import { z } from 'zod'

const named = z.object({ person: z.string().trim().min(1).max(300) })
const debt = z.object({ user: z.string(), invited: z.boolean() })
const shelf = 'rodovid-password-owed'
let fresh = false

function owed() {
  if (typeof window === 'undefined') return undefined
  try {
    return debt.safeParse(JSON.parse(localStorage.getItem(shelf) ?? 'null')).data
  } catch {
    return undefined
  }
}

/**
 * How somebody comes in by a link from a letter. The link leaves the address bar at once and is never stored.
 * Only this is kept: whose account still waits for its password. The link signs them in, and a page that is
 * opened again would otherwise let them by, into an account they could never come back to.
 */
export const arrival = {
  take(name: 'join' | 'invite') {
    if (typeof window === 'undefined') return null
    const token = new URLSearchParams(window.location.hash.slice(1)).get(name)
    if (token !== null) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    return token
  },
  /** The invitation is being accepted, and the account that appears next has no password yet. */
  begin: () => {
    fresh = true
  },
  /** Somebody is in by a link and has to choose a password. */
  owe(user: string) {
    localStorage.setItem(shelf, JSON.stringify({ user, invited: fresh }))
    fresh = false
  },
  done() {
    fresh = false
    localStorage.removeItem(shelf)
  },
  fresh: () => fresh,
  owes: (user: string | undefined) => user !== undefined && owed()?.user === user,
  /** The name the invitation was written for. Empty when the letter did not say it, nothing when nobody was invited. */
  welcome: (about: unknown) => (owed()?.invited ? (named.safeParse(about).data?.person ?? '') : undefined),
}
