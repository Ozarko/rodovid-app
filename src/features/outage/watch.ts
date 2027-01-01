import { isOutage, reasonOf, troubleOf, type Outage, type Reason, type Trouble } from './trouble.ts'

export interface State {
  /** The archive is out of reach. */
  outage?: Outage | undefined
  /** Which limit, when the answer names it. */
  reason?: Reason | undefined
  /** The last thing that could not be saved, because the database only reads. */
  locked?: string | undefined
  /** A part of the site did not load, most likely because a newer one took its place. */
  stale?: boolean
  /** A part of the site did not come because there was no network. */
  missed?: boolean
  /** The server no longer knows this session. */
  expired?: boolean
  trying?: boolean
  /** How many times in a row it has been asked again. */
  tries: number
}
const calm: State = { tries: 0 }
let state = calm
let recovered = 0
const listeners = new Set<() => void>()

function change(next: Partial<State>) {
  state = { ...state, ...next }
  for (const tell of listeners) tell()
}
export const watch = {
  now: () => state,
  first: () => calm,
  subscribe: (tell: () => void) => {
    listeners.add(tell)
    return () => {
      listeners.delete(tell)
    }
  },
  out(outage: Outage, reason?: Reason) {
    if (state.outage === outage && state.reason === reason) return
    // Whoever answers only now and then is asked less and less often.
    const again = state.outage !== undefined || Date.now() - recovered < 60_000
    change({ outage, reason, locked: undefined, tries: again ? state.tries : 0 })
  },
  well() {
    if (!state.outage) return
    recovered = Date.now()
    change({ outage: undefined, reason: undefined })
  },
  stale() {
    change({ stale: true })
  },
  missed() {
    change({ missed: true })
  },
  trying(trying: boolean) {
    change(trying ? { trying } : { trying, tries: state.tries + 1 })
  },
}

/** The same thing asked for again: the method and the address without the name of a file. */
const actOf = (method: string, { pathname }: URL) => [method, ...pathname.split('/').slice(1, 6)].join(' ')
const serviceOf = ({ pathname }: URL) => pathname.split('/')[1]
/** Records and sign-in speak for the whole archive. One picture or one letter that fails does not. */
const speaks = (service: string | undefined) => service === 'rest' || service === 'auth'

function good(act: string, service: string | undefined) {
  if (state.locked === act) change({ locked: undefined })
  if (state.expired && service === 'rest') change({ expired: false })
  if (speaks(service)) watch.well()
}
function bad(trouble: Trouble | undefined, act: string, service: string | undefined) {
  // Counting the size is nobody's writing. And a plain refusal means that the database writes again.
  const writing = !act.startsWith('GET') && !act.endsWith(' note_usage')
  if (writing && trouble === 'readonly') change({ locked: act })
  else if (writing && service === 'rest' && state.locked) change({ locked: undefined })
  if (trouble === 'expired' && service === 'rest') change({ expired: true })
}
async function heed(act: string, service: string | undefined, answer: Response) {
  if (answer.ok) {
    good(act, service)
    return undefined
  }
  const said = await answer.clone().text().catch(() => '')
  const trouble = troubleOf({ status: answer.status, said })
  bad(trouble, act, service)
  if (isOutage(trouble) && (speaks(service) || trouble !== 'silent')) watch.out(trouble, reasonOf(said))
  // A refusal is an answer too: the archive is there.
  else if (speaks(service)) watch.well()
  return trouble
}
function unanswered(thrown: unknown, service: string | undefined) {
  const trouble = troubleOf({ thrown, online: navigator.onLine })
  if (isOutage(trouble) && (speaks(service) || trouble === 'offline')) watch.out(trouble)
}
const askedBy = (input: RequestInfo | URL, init: RequestInit | undefined) =>
  input instanceof Request
    ? { method: init?.method ?? input.method, url: new URL(input.url) }
    : { method: init?.method ?? 'GET', url: new URL(input) }
/**
 * Listens to every answer on its way to the Supabase client and changes nothing in it, with one exception: the client
 * signs everybody out when a closed or sleeping project refuses to renew a session, and that must not happen.
 */
export const listening =
  (send: typeof fetch): typeof fetch =>
  async (input, init) => {
    const { method, url } = askedBy(input, init)
    const service = serviceOf(url)
    try {
      const answer = await send(input, init)
      const trouble = await heed(actOf(method, url), service, answer)
      const closed = service === 'auth' && isOutage(trouble)
      return closed ? new Response(answer.body, { status: 503, headers: answer.headers }) : answer
    } catch (thrown) {
      unanswered(thrown, service)
      throw thrown
    }
  }
