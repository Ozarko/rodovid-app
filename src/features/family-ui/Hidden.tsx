import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { getBrowserClient } from '../auth/browser-client'
import { Act } from './Act'
import { byIds, useAuthors, useWho, type Who } from './authors'
import { nameOf } from './chapters'
import { useGraph } from './data'
import { ifThere } from './extras'
import { Gallery } from './Gallery'
import { pages, type Graph } from './graph'
import { yearOf } from './life'
import { useMember } from './member'
import { inWords } from './proposal'
import { onDay } from './Request'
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
    retry: false,
    queryFn: ({ signal }) => putAway(signal),
  })
  if (isError) return <p role="alert">Не вдалося прочитати, що прибрано з дерева. Спробуйте пізніше.</p>
  return data ? <List away={data} /> : null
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
  // The last record leaves the list, but the word that it is back stays.
  if (!away.records.length && !said) return null
  return (
    <section className="away" data-divide>
      <h2 ref={heading} tabIndex={-1}>
        Прибране з дерева
      </h2>
      <p role="status">{said}</p>
      <ul>
        {away.records.map((record) => {
          const { record_kind: kind, record_id: id } = record
          const name = tellers[kind]?.(id, { away, who, graph }) ?? NAMELESS
          return (
            <Item
              key={`${kind} ${id}`}
              {...{ record, name }}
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
    onSettled: () => cache.invalidateQueries(),
  })
}
interface ItemProps {
  record: Stored
  name: string
  author: string | undefined
  path: string | undefined
  done: () => void
}
function Item({ record, name, author, path, done }: ItemProps) {
  const restore = useRestore(record, done)
  return (
    <li>
      <p>
        <strong>{`${kinds[record.record_kind] ?? 'Запис'}: ${name}`}</strong>
      </p>
      <p className="meta">{[`Прибрано ${onDay(record.hidden_at)}`, author].filter(Boolean).join(', ')}</p>
      {path && <Gallery name={name} photos={[{ path }]} />}
      <Act
        sign="add"
        className="quiet"
        aria-label={`Повернути: ${name}`}
        disabled={restore.isPending}
        onClick={() => {
          restore.mutate()
        }}
      >
        Повернути
      </Act>
      {restore.isError && <p role="alert">Не вдалося повернути. Спробуйте ще раз.</p>}
    </li>
  )
}
