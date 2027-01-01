import type { Address } from './homes.ts'
import type { Happening } from './chapters.ts'
import { dateFrom } from './dates.ts'
import { inWords, type Changes } from './proposal.ts'

export type Read = (key: string) => string
/** What a form says: fields nobody can understand, and the changes, if there are any. */
export interface Draft<T> {
  wrong: string[]
  changes?: T
}
export const flat = (place: string | null) => (place ?? '').replace(/\s+/g, ' ').trim()
const status = /^СТАТУС:\s*[^.]+\.\s*/
const blank = (value: string) => value.trim() || null
const same = (a: string | null, b: string) => (a ?? '').replace(/\r/g, '').trim() === b.replace(/\r/g, '').trim()

/** A date in the words of the form. Undefined means that nobody can read it. */
export const dateOf = (words: string) => (words.trim() ? dateFrom(words) : null)

interface About {
  name: string
  notes: string | null
}
/** What the form shows. A mark of proof further in the notes stays in sight, so an edit never loses it. */
export const editable = (notes: string | null) => (notes ?? '').replace(status, '').trim()
/** Untouched fields keep their exact original wording, and the mark of proof before the notes stays. */
export function aboutFrom({ name, notes }: About, read: Read): Draft<Pick<Changes<'edit'>, 'person'>> {
  const said = read('name').trim()
  const [head = ''] = status.exec(notes ?? '') ?? []
  const about = read('notes')
  const person = {
    ...(said !== name.trim() && { display_name: { was: name, to: said } }),
    ...(!same((notes ?? '').slice(head.length), about) && { notes: { was: notes, to: blank(head + about.trim()) } }),
  }
  return { wrong: said ? [] : ['name'], ...(Object.keys(person).length > 0 && { changes: { person } }) }
}
type Known = Pick<Happening, 'kind' | 'family_id'> & Partial<Happening> & { own?: boolean }
const factOf = ({ kind, title = null, date_text = null, place = null, notes = null, region = null }: Known) => ({
  // A wedding may be named as the vows in church.
  ...((kind === 'EVEN' || title) && { title }),
  ...{ date_text, place, notes, region },
})

/** Dates of a form: untouched words keep the exact date of the record. */
function dated<K extends string>(was: Record<K, string | null>, keys: readonly K[], read: Read, name = (key: K): string => key) {
  const dates = keys.map((key) => {
    const words = read(name(key))
    return [key, words.trim() === inWords(was[key]) ? was[key] : dateOf(words)] as const
  })
  return {
    wrong: dates.filter(([, date]) => date === undefined).map(([key]) => name(key)),
    to: Object.fromEntries(dates.map(([key, date]) => [key, date ?? null])) as Record<K, string | null>,
  }
}
const kept = (old: string | null, said: string) => (same(old, said) ? old : blank(said))
const differ = (a: object, b: object) => JSON.stringify(a) !== JSON.stringify(b)

/** A new event from the list already has its name. Later, or when the list does not have it, it is told in other words. */
export const named = ({ id, title, own }: Known) => (id || own ? undefined : title)
/** Only an event of no other kind is named in the form. A wedding keeps whatever it is called. */
const titleOf = (event: Known, read: Read) => (event.kind === 'EVEN' ? (named(event) ?? read('title').trim()) : event.title)
const nameless = ({ kind }: Known, title: string | null | undefined) => kind === 'EVEN' && !title
/** A page shows no birth or wedding of which nothing is told. A death alone still says that someone has passed away. */
const bare = ({ id, kind }: Known, to: object) => !id && kind !== 'DEAT' && !Object.values(to).some(Boolean)
/** An event of the record, or a new one, which has no id yet. */
export function eventFrom(event: Known, read: Read): Draft<Pick<Changes<'edit'>, 'events'>> {
  const was = factOf(event)
  const { wrong, to: time } = dated(was, ['date_text'], read, () => 'date')
  const place = read('place')
  const title = titleOf(event, read)
  const to = {
    ...(title && { title }),
    ...time,
    place: place.trim() === flat(was.place) ? was.place : blank(place),
    notes: kept(was.notes, read('notes')),
    // Only the AI tells of the region. A relative's form carries it along untouched.
    region: was.region,
  }
  if (nameless(event, title)) wrong.unshift('title')
  else if (!wrong.length && bare(event, to)) wrong.push('bare')
  const { id, kind, family_id } = event
  const known = id ? { id, kind, was, to } : { kind, to, ...(family_id && { family_id }) }
  return { wrong, ...((!id || differ(was, to)) && { changes: { events: [known] } }) }
}
type Told = Pick<Changes<'edit'>, 'events'>
/** A new event may bring a picture of itself, which needs a date like every other. The file gets its path last. */
export function pictured({ wrong, changes }: Draft<Told>, description: string | undefined): Draft<(path: string) => Told> {
  if (!changes || !description) return { wrong, ...(changes && { changes: () => changes }) }
  const undated = changes.events?.some(({ to }) => !to?.date_text) && !wrong.includes('date')
  return {
    wrong: undated ? [...wrong, 'year'] : wrong,
    changes: (path) => ({ events: changes.events?.map((event) => ({ ...event, picture: { path, description } })) }),
  }
}
/** An event as it is: only the proof beside it is new. */
export const unchanged = (event: Happening): Pick<Changes<'edit'>, 'events'> => ({
  events: [{ id: event.id, kind: event.kind, was: factOf(event), to: factOf(event) }],
})
export const without = (event: Happening): Pick<Changes<'edit'>, 'events'> => ({
  events: [{ id: event.id, kind: event.kind, was: factOf(event), remove: true }],
})

type Home = Omit<Address, 'id'> & { id?: string }
export function addressFrom(home: Home | undefined, read: Read): Draft<Pick<Changes<'edit'>, 'addresses'>> {
  const { id, address, from_date, to_date } = home ?? { address: '', from_date: null, to_date: null }
  const was = { address, from_date, to_date }
  const { wrong, to: time } = dated(was, ['from_date', 'to_date'], read)
  const to = { address: read('address').replace(/\s+/g, ' ').trim(), ...time }
  if (!to.address) wrong.unshift('address')
  return { wrong, ...(differ(was, to) && { changes: { addresses: [id ? { id, was, to } : { to }] } }) }
}
export const movedOut = ({ id, ...was }: Address): Pick<Changes<'edit'>, 'addresses'> => ({
  addresses: [{ id, was, remove: true }],
})

type Tie = Pick<Changes<'relative'>, 'link' | 'sex' | 'family_id' | 'partner_id'>
/** Whether a new relative has passed away. The archive asks the same before it takes the proposal. */
export const tellsOfPast = (events: Changes<'relative'>['events'] = []) =>
  events.some(
    ({ kind, date_text }) =>
      kind === 'DEAT' || Number(/\b\d{4}\b/.exec(date_text ?? '')?.[0] ?? Infinity) <= new Date().getFullYear() - 110,
  )
export function relativeFrom(tie: Tie, read: Read): Draft<Omit<Changes<'relative'>, 'evidence'>> {
  const name = read('name').replace(/\s+/g, ' ').trim()
  const dates = { born: dateOf(read('born')), died: dateOf(read('died')) }
  const wrong = [...(name ? [] : ['name']), ...(['born', 'died'] as const).filter((key) => dates[key] === undefined)]
  const events = [
    { kind: 'BIRT', date_text: dates.born ?? null, place: blank(read('birthplace')) },
    { kind: 'DEAT', date_text: dates.died ?? null, place: blank(read('deathplace')) },
  ].filter(({ date_text, place }) => date_text ?? place)
  return { wrong, changes: { ...tie, name, events } }
}

type Photo = Changes<'photo'>
export type Tied = Pick<NonNullable<Photo['to']>, 'kind' | 'people' | 'events'>
/** A photograph of an event. Nobody can use one without a description, a time and an event. */
export function photoFrom(read: Read, tied: Tied, date_text: string | null = null): Draft<NonNullable<Photo['to']>> {
  const description = read('description').trim()
  const { wrong, to } = dated({ date_text }, ['date_text'], read, () => 'taken')
  if (!to.date_text && !wrong.length) wrong.push('taken')
  if (!description) wrong.unshift('description')
  if (!tied.events.length) wrong.push('events')
  return { wrong, changes: { ...tied, description, ...to } }
}
