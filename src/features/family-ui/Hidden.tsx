import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { getBrowserClient } from '../auth/browser-client'
import { Failed, Unread } from '../outage/Failed'
import { Act } from './Act'
import { AskReturn } from './AskReturn'
import { byIds, useAuthors, useWho, type Who } from './authors'
import { nameOf } from './chapters'
import { useGraph } from './data'
import { ifThere } from './extras'
import { Gallery } from './Gallery'
import { pages, type Graph } from './graph'
import { yearOf } from './life'
import { useLife } from './lives'
import { useMember } from './member'
import { inWords } from './proposal'
import { onDay } from './Request'
import { refresh } from './shared-reads'
import { reasonOf, twinOf, yearsIn } from './why'
import './requests.css'
import './story.css'

const kinds: Record<string, string> = { person: 'Людина', event: 'Подія', photo: 'Світлина', address: 'Адреса' }

/** The tree no longer holds these records, so their names are read one by one. */
async function putAway(signal: AbortSignal) {
  const db = getBrowserClient()
  const records = await ifThere(
    pages((a, b) =>
      db
        .from('hidden_records')
        .select('record_kind,record_id,hidden_at,hidden_by')
        .order('hidden_at', { ascending: false })
        .order('record_id')
        .range(a, b)
        .abortSignal(signal),
    ),
  )
  const ids = (kind: string) => records.flatMap((one) => (one.record_kind === kind ? one.record_id : []))
  const [events, details, photos, addresses] = await Promise.all([
    byIds(ids('event'), (some) =>
      db.from('events').select('id,kind,date_text,person_id,family_id').in('id', some).abortSignal(signal),
    ),
    byIds(ids('event'), (some) =>
      db.from('event_details').select('event_id,title').in('event_id', some).abortSignal(signal),
    ),
    byIds(ids('photo'), (some) =>
      db.from('photos').select('id,path,description,date_text').in('id', some).abortSignal(signal),
    ),
    byIds(ids('address'), (some) =>
      db.from('person_addresses').select('id,person_id,address').in('id', some).abortSignal(signal),
    ),
  ])
  return { records, events, details, photos, addresses }
}
/** Why the records are put away, and who of them has a namesake. Without it they can still be brought back. */
async function whys(records: Stored[], signal: AbortSignal) {
  const db = getBrowserClient()
  const people = records.flatMap((one) => (one.record_kind === 'person' ? one.record_id : []))
  const [decided, ties, events] = await Promise.all([
    pages((a, b) =>
      db
        .from('family_change_requests')
        .select('kind,person_id,proposed_changes')
        .eq('status', 'approved')
        .in('kind', ['removal', 'photo', 'edit'])
        .order('reviewed_at', { ascending: false })
        .order('id')
        .range(a, b)
        .abortSignal(signal),
    ),
    byIds(people, (some) =>
      db.from('family_members').select('person_id,family_id').in('person_id', some).abortSignal(signal),
    ),
    byIds(people, (some) =>
      db
        .from('events')
        .select('person_id,kind,date_text')
        .in('kind', ['BIRT', 'DEAT'])
        .in('person_id', some)
        .abortSignal(signal),
    ),
  ])
  return { decided, ties, events }
}
type Away = Awaited<ReturnType<typeof putAway>>
type Stored = Away['records'][number]
const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(', ')

/** A marriage belongs to a family, so it is known by both of the couple. */
const couple = (graph: Graph | undefined, family: string | null) =>
  [...(graph?.values() ?? [])]
    .filter(({ founded }) => family && founded.has(family))
    .map(({ display_name }) => display_name)
    .join(' і ')
interface Known {
  away: Away
  who: Who
  graph: Graph | undefined
}
const tellers: Record<string, (id: string, known: Known) => string | undefined> = {
  person: (id, { who }) => who(id),
  event: (id, { away, who, graph }) => {
    const event = away.events.find((one) => one.id === id)
    if (!event) return undefined
    const title = away.details.find(({ event_id }) => event_id === id)?.title ?? null
    const year = yearOf(event.date_text)
    return join(nameOf({ kind: event.kind, title }), year, who(event.person_id) ?? couple(graph, event.family_id))
  },
  photo: (id, { away }) => {
    const photo = away.photos.find((one) => one.id === id)
    return photo && join(photo.description, inWords(photo.date_text))
  },
  address: (id, { away, who }) => {
    const home = away.addresses.find((one) => one.id === id)
    return home && join(home.address, who(home.person_id))
  },
}
const NAMELESS = 'запис без назви'

/** What administrators agreed to remove. Nothing is destroyed, and everything here can be brought back. */
export function Hidden() {
  const { userId } = useMember()
  const { data, isError } = useQuery({
    queryKey: ['put away', userId],
    staleTime: 0,
    retry: false,
    queryFn: ({ signal }) => putAway(signal),
  })
  return data ? <List away={data} /> : <Unread failed={isError} />
}
/** Tells of each record why it is not in the tree and whom it may double. */
function useWhy(records: Stored[], who: Who, graph: Graph | undefined) {
  const { userId } = useMember()
  const life = useLife()
  const { data, isError } = useQuery({
    queryKey: ['why put away', userId, records.map((one) => `${one.record_kind} ${one.record_id}`)],
    staleTime: 0,
    enabled: records.length > 0,
    retry: false,
    queryFn: ({ signal }) => whys(records, signal),
  })
  return (record: Stored) => {
    if (!data) return { why: isError ? 'Причину не вдалося прочитати.' : 'Читаю причину…' }
    const id = record.record_id
    const person = record.record_kind === 'person'
    const double = person && graph ? twinOf(id, who(id), data.ties, graph) : undefined
    const twin = double && join(double.display_name, life(double.id).years)
    const told = reasonOf(record, data.decided)
    const likely = twin && `Схоже на дубль: у цій самій родині вже є ${twin}.`
    return {
      twin,
      years: person ? yearsIn(id, data.events) : undefined,
      why: [told && `Чому прибрано: ${told}`, likely].filter(Boolean).join(' ') || 'Причину не записано.',
    }
  }
}
function List({ away }: { away: Away }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [said, say] = useState('')
  const graph = useGraph().data
  const author = useAuthors(true)
  const who = useWho([
    ...away.records.flatMap((one) => (one.record_kind === 'person' ? one.record_id : [])),
    ...[...away.events, ...away.addresses].map(({ person_id }) => person_id),
  ])
  const why = useWhy(away.records, who, graph)
  return (
    <section className="away" data-divide>
      <h2 ref={heading} tabIndex={-1}>
        Прибране з дерева
      </h2>
      <p role="status">{said}</p>
      {!away.records.length && <p>Нічого не прибрано.</p>}
      <ul>
        {away.records.map((record) => {
          const { record_kind: kind, record_id: id } = record
          const reason = why(record)
          const name = join(tellers[kind]?.(id, { away, who, graph }) ?? NAMELESS, reason.years)
          return (
            <Item
              key={`${kind} ${id}`}
              {...{ record, name }}
              why={reason.why}
              twin={reason.twin}
              author={author(record.hidden_by)}
              path={kind === 'photo' ? away.photos.find((one) => one.id === id)?.path : undefined}
              done={() => {
                say(`Повернуто: ${name}.`)
                heading.current?.focus({ preventScroll: true })
              }}
            />
          )
        })}
      </ul>
    </section>
  )
}
function useRestore({ record_kind, record_id }: Stored, done: () => void) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await getBrowserClient().rpc('restore_hidden_record', {
        ...{ p_kind: record_kind, p_id: record_id },
      })
      if (error) throw new Error('Not restored', { cause: error })
    },
    onSuccess: done,
    onSettled: () => refresh(cache),
  })
}
/** Whoever changed their mind is where they were. */
const toFocus = (button: HTMLButtonElement | null) => button?.focus({ preventScroll: true })
interface ItemProps {
  record: Stored
  name: string
  why: string
  twin: string | undefined
  author: string | undefined
  path: string | undefined
  done: () => void
}
function Item({ record, name, why, twin, author, path, done }: ItemProps) {
  const restore = useRestore(record, done)
  const [asked, ask] = useState<'never' | 'now' | 'before'>('never')
  return (
    <li>
      <p>
        <strong>{`${kinds[record.record_kind] ?? 'Запис'}: ${name}`}</strong>
      </p>
      <p className="meta">{[`Прибрано ${onDay(record.hidden_at)}`, author].filter(Boolean).join(', ')}</p>
      <p>{why}</p>
      {path && <Gallery name={name} photos={[{ path }]} />}
      {asked === 'now' ? (
        <AskReturn
          {...{ name, twin }}
          busy={restore.isPending}
          yes={() => {
            restore.mutate()
          }}
          back={() => {
            restore.reset()
            ask('before')
          }}
        />
      ) : (
        <Act
          ref={asked === 'before' ? toFocus : undefined}
          sign="add"
          className="quiet"
          aria-label={`Повернути: ${name}`}
          onClick={() => {
            ask('now')
          }}
        >
          Повернути
        </Act>
      )}
      {restore.isError && <Failed>Не вдалося повернути. Спробуйте ще раз.</Failed>}
    </li>
  )
}
