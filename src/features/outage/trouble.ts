/** Why something does not work, as far as the answer itself says it. Nothing is guessed: the rest is unknown. */
export type Trouble = 'offline' | 'limit' | 'readonly' | 'asleep' | 'silent' | 'stale' | 'expired' | 'unknown'
/** What came instead of an answer. */
export interface Heard {
  /** The code of an HTTP answer, and its words. */
  status?: number
  said?: string
  /** What was thrown when no answer came at all. */
  thrown?: unknown
  online?: boolean
}

/** A part of the site that is no longer on the server, in the words of every browser. */
const missingPart =
  /dynamically imported module|Importing a module script failed|Unable to preload CSS|Failed to load module script/i
/** The words of a browser that got no answer: Chrome, Firefox, Safari, and the Supabase client over them. */
const noAnswer = /Failed to fetch|NetworkError|Load failed|network connection|Failed to send a request/i
/** 25006 is a write in read-only mode, 53100 is a full disk. Storage and sign-in pass on only the words. */
const readOnly = /"(25006|53100)"|in a read-only transaction/
const spentSession = /"PGRST303"|JWT expired|"(refresh_token_not_found|refresh_token_already_used|session_not_found|session_expired)"/

const wordsOf = (thrown: unknown) => (thrown instanceof Error ? `${thrown.name}: ${thrown.message}` : String(thrown))
function withoutAnswer(thrown: unknown, online: boolean): Trouble | undefined {
  const words = wordsOf(thrown)
  if (words.startsWith('AbortError')) return undefined
  const part = missingPart.test(words)
  if (!part && !noAnswer.test(words)) return 'unknown'
  if (!online) return 'offline'
  return part ? 'stale' : 'silent'
}
/** 544 is a gateway that waited too long, and from 520 on it is the network in front of Supabase that answers. */
const silent = (status: number) => [502, 503, 504, 544].includes(status) || (status >= 520 && status <= 530)
function byStatus(status: number): Trouble | undefined {
  if (status < 400) return undefined
  if (status === 402) return 'limit'
  if (status === 540) return 'asleep'
  return silent(status) ? 'silent' : 'unknown'
}
/** One place that tells what happened. Undefined means that nothing did. */
export function troubleOf({ status, said = '', thrown, online = true }: Heard): Trouble | undefined {
  if (status === undefined) return thrown === undefined ? undefined : withoutAnswer(thrown, online)
  if (status >= 400 && status !== 402 && status !== 540) {
    if (readOnly.test(said)) return 'readonly'
    if (spentSession.test(said)) return 'expired'
  }
  return byStatus(status)
}

/** With these the whole archive is out of reach, and it is worth asking again until it answers. */
export type Outage = 'offline' | 'limit' | 'asleep' | 'silent'
const outages = new Set<Trouble | undefined>(['offline', 'limit', 'asleep', 'silent'])
export const isOutage = (trouble: Trouble | undefined): trouble is Outage => outages.has(trouble)

export type Reason = 'egress' | 'files' | 'database' | 'payment'
const reasons: [RegExp, Reason][] = [
  [/overdue_payment/, 'payment'],
  [/exceed(ed)?_(cached_)?egress/, 'egress'],
  [/exceed(ed)?_storage/, 'files'],
  [/exceed(ed)?_db_size/, 'database'],
]
/** Which limit it was, when Supabase names one we know. */
export const reasonOf = (said: string) => reasons.find(([code]) => code.test(said))?.[1]

const second = 1000
/** The pause before the next try: short at first, then longer. A limit or sleep does not end within seconds. */
export function pauseOf(trouble: Trouble, tries: number) {
  const slow = trouble === 'limit' || trouble === 'asleep'
  const [first, most] = slow ? [60 * second, 900 * second] : [5 * second, 120 * second]
  return Math.min(most, first * 2 ** Math.min(tries, 10))
}
