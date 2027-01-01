import { count } from '../family-ui/books.ts'
import type { FamilyInvite } from './admin-api'
import { endsSoon, lasting } from './growth.ts'
import { isNoticed, isTight, spaceInWords, type Space } from './limits.ts'

export interface Errand {
  key: string
  text: string
  to: '/ui/admin/proposals' | '/ui/admin/people' | '/ui/admin/storage'
}
/** Everything may come later than the rest, or not at all. */
export interface Known {
  now: Date
  pending?: { created_at: string }[] | undefined
  invites?: FamilyInvite[] | undefined
  members?: { user_id: string; person_id: string | null }[] | undefined
  spaces?: (Space & { left?: number | undefined })[] | undefined
  /** The database takes nothing new. */
  readOnly?: boolean | undefined
  nameOf: (person: string) => string
}

const day = 24 * 60 * 60 * 1000
const thisYear = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'long' })
const otherYear = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'long', year: 'numeric' })
/** The year is said only when it is not this one. */
export function onDate(date: string, now: Date) {
  const at = new Date(date)
  return at.getFullYear() === now.getFullYear() ? thisYear.format(at) : otherYear.format(at).replace(/\s*р\.$/, '')
}
const midnight = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()
function runsOut(date: string, now: Date) {
  const days = Math.round((midnight(new Date(date)) - midnight(now)) / day)
  return days <= 0 ? 'сьогодні' : days === 1 ? 'завтра' : onDate(date, now)
}

/** An invitation still works while nobody has used it, taken it back or let it run out. */
export const isOpen = ({ claimed_at, revoked_at, expires_at }: FamilyInvite, now = Date.now()) =>
  !claimed_at && !revoked_at && Date.parse(expires_at) > now

function proposals({ now, pending = [] }: Known): Errand[] {
  const first = pending.map(({ created_at }) => created_at).sort((a, b) => Date.parse(a) - Date.parse(b))[0]
  if (!first) return []
  const words = count(pending.length, ['правка чекає', 'правки чекають', 'правок чекають'])
  const text = `${words}${pending.length > 1 ? ', найдавніша' : ''} з ${onDate(first, now)}`
  return [{ key: 'proposals', text, to: '/ui/admin/proposals' }]
}
/** What became of one invitation, if it asks for anything. */
function remark(invite: FamilyInvite, now: Date) {
  const left = Date.parse(invite.expires_at) - now.getTime()
  if (left > 0) return invite.failed_at ? 'Лист не надіслався' : `Запрошення спливає ${runsOut(invite.expires_at, now)}`
  // An old invitation is nobody's errand any more.
  return left > -7 * day ? `Запрошення минуло ${onDate(invite.expires_at, now)}` : undefined
}
function invitations({ now, invites = [], members = [], nameOf }: Known): Errand[] {
  const inside = new Set(members.map(({ person_id }) => person_id))
  const latest = new Map<string, FamilyInvite>()
  for (const one of [...invites].sort((a, b) => Date.parse(a.expires_at) - Date.parse(b.expires_at)))
    latest.set(one.person_id, one)
  return [...latest.values()].flatMap((one) => {
    const what = one.claimed_at || one.revoked_at || inside.has(one.person_id) ? undefined : remark(one, now)
    return what ? [{ key: one.id, text: `${what}: ${nameOf(one.person_id)}`, to: '/ui/admin/people' as const }] : []
  })
}
function nameless({ members = [] }: Known): Errand[] {
  const n = members.filter(({ person_id }) => !person_id).length
  const words = count(n, ['акаунт не має', 'акаунти не мають', 'акаунтів не мають'])
  return n ? [{ key: 'nameless', text: `${words} людини в дереві`, to: '/ui/admin/people' }] : []
}
function room(spaces: Known['spaces'] = []): Errand[] {
  return spaces.map((space) => {
    const over = space.used >= space.limit
    const before = over ? 'Межу перевищено. ' : isTight(space) ? 'Місця лишилося мало. ' : ''
    const after = endsSoon(space) ? `, вистачить приблизно на ${lasting(space.left ?? 0)}` : ''
    return { key: space.key, text: `${before}${spaceInWords(space)}${after}`, to: '/ui/admin/storage' }
  })
}
const closed = (readOnly: boolean | undefined): Errand[] =>
  readOnly ? [{ key: 'readonly', text: 'База працює лише для читання: зберегти нічого не вийде', to: '/ui/admin/storage' }] : []

/** What waits for the administrator, the most urgent first. */
export function waiting(known: Known): Errand[] {
  const { spaces = [] } = known
  const letters = invitations(known)
  const begins = (word: string) => letters.filter(({ text }) => text.startsWith(word))
  return [
    ...closed(known.readOnly),
    ...room(spaces.filter(isTight)),
    ...begins('Лист'),
    ...proposals(known),
    ...begins('Запрошення спливає'),
    ...begins('Запрошення минуло'),
    ...room(spaces.filter((one) => (isNoticed(one) || endsSoon(one)) && !isTight(one))),
    ...nameless(known),
  ]
}
