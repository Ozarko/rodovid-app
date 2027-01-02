import { getBrowserClient } from '../auth/browser-client'
import { albumOf, ifThere, stories, type Extras } from './extras'
import { inTime } from './homes'
import { vowed } from './chapters'
import { pages } from './graph'
import type { closest } from './shared'

type Near = ReturnType<typeof closest>

/** Births, weddings and farewells of the closest people. */
function nearby({ people, families }: Near, signal: AbortSignal) {
  const happened = (owner: 'person_id' | 'family_id', ids: string[], kinds: string[]) =>
    pages((a, b) =>
      getBrowserClient()
        .from('events')
        .select('id,kind,date_text,place,family_id,person_id')
        .in(owner, ids)
        .in('kind', kinds)
        .order('id')
        .range(a, b)
        .abortSignal(signal),
    )
  return Promise.all([happened('person_id', people, ['BIRT', 'DEAT']), happened('family_id', families, ['MARR'])])
}

type Owner = 'person_id' | 'family_id' | 'event_id'
const citationFields =
  'id,page,source_text,notes,event_id,family_id,person_id,source_id,sources(id,title,author,publication,notes)'
export const quotedFields = `${citationFields},citation_readings(fits,readings(id,languages,original,translation,note,reading_details(kind,words)))` as const
const mediaFields = 'id,title,object_path,original_reference,event_id,source_id,family_id,person_id'
export function citations(signal: AbortSignal, owner?: Owner | 'source_id', id?: string) {
  return pages((a, b) => {
    const q = getBrowserClient().from('citations').select(citationFields)
    if (owner && id !== undefined) q.eq(owner, id)
    return q.order('id').range(a, b).abortSignal(signal)
  })
}
export function media(signal: AbortSignal, owner: Owner | 'source_id', id: string) {
  return pages((a, b) =>
    getBrowserClient()
      .from('media_references')
      .select(mediaFields)
      .eq(owner, id)
      .order('id')
      .range(a, b)
      .abortSignal(signal),
  )
}
export function sources(signal: AbortSignal) {
  return pages((a, b) =>
    getBrowserClient()
      .from('sources')
      .select('id,title,author,publication,notes')
      .order('id')
      .range(a, b)
      .abortSignal(signal),
  )
}
/** The whole archive, light enough to search while typing. */
export async function archive(signal: AbortSignal) {
  const quotes = pages((a, b) =>
    getBrowserClient()
      .from('citations')
      .select('id,page,source_text,notes,source_id,person_id,family_id,events(kind,person_id,family_id)')
      .order('id')
      .range(a, b)
      .abortSignal(signal),
  )
  const [books, rows] = await Promise.all([sources(signal), quotes])
  return { sources: books, quotes: rows }
}
/** The archive itself decides who has passed away, because it also refuses what does not fit. */
async function hasPassed(id: string, signal: AbortSignal) {
  const { data, error } = await getBrowserClient().rpc('family_person_passed', { p_person_id: id }).abortSignal(signal)
  if (error) throw new Error('Read failed', { cause: error })
  return [data]
}
interface Whose {
  id: string
  families: string[]
  near: Near
}
/** Everything told about one person. The events of a family count only where the person founded it. */
export async function profile({ id, families, near }: Whose, extras: Promise<Extras>, signal: AbortSignal) {
  const db = getBrowserClient()
  const happened = (owner: 'person_id' | 'family_id', ids: string[]) =>
    pages((a, b) =>
      db
        .from('events')
        .select('id,kind,date_text,notes,place,family_id')
        .in(owner, ids)
        .order('id')
        .range(a, b)
        .abortSignal(signal),
    )
  const quoted = (owner: Owner, ids: string[]) =>
    pages((a, b) =>
      db.from('citations').select(quotedFields).in(owner, ids).order('id').range(a, b).abortSignal(signal),
    )
  const [person, own, shared, about, married, known, lived, [passed = true], theirs] = await Promise.all([
    db.from('people').select('notes').eq('id', id).abortSignal(signal).single(),
    happened('person_id', [id]),
    happened('family_id', families),
    quoted('person_id', [id]),
    quoted('family_id', families),
    extras,
    ifThere(
      pages((a, b) => db.rpc('person_homes', { p_person_id: id }).range(a, b).abortSignal(signal)),
      () =>
        pages((a, b) =>
          db
            .from('person_addresses')
            .select('id,address,from_date,to_date')
            .eq('person_id', id)
            .order('id')
            .range(a, b)
            .abortSignal(signal),
        ),
    ),
    ifThere(hasPassed(id, signal)),
    nearby(near, signal),
  ])
  if (person.error) throw new Error('Missing person')
  const told = <T extends { id: string }>(rows: T[]) =>
    rows
      .filter((event) => !known.hidden.event.has(event.id))
      .map((event) => ({ title: null, region: null, ...known.details.get(event.id), ...event }))
  const events = vowed(told([...own, ...shared]))
  const ids = events.map((event) => event.id)
  const where = events.map((event) => event.place)
  const [proofs, past] = await Promise.all([quoted('event_id', ids), stories(where, signal)])
  return {
    ...{ notes: person.data.notes, events, refs: [...about, ...married, ...proofs], stories: past },
    theirs: vowed(told(theirs.flat())),
    files: albumOf(id, new Set(ids), known),
    addresses: inTime(lived.filter((one) => !known.hidden.address.has(one.id))),
    portrait: known.portraits.get(id) ?? null,
    passed,
  }
}
