import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { useGraph } from './data'
import { dwellingOf, villageOf } from './dwelling'
import type { Hidden } from './extras'
import { pages } from './graph'
import { useMember } from './member'
import { quotedFields } from './records'
import { hiddenOf } from './shared-reads'

const some = 80
/** An address of a request has an end, so long lists are asked for in parts. */
async function inParts<T>(ids: string[], read: (ids: string[]) => Promise<T[]>) {
  const parts = Array.from({ length: Math.ceil(ids.length / some) }, (_, i) => ids.slice(i * some, (i + 1) * some))
  return (await Promise.all(parts.map(read))).flat()
}
const citedFields = `${quotedFields},events(id,kind,date_text,place,person_id,family_id)` as const
/** Citations of every record that names a house of this number, whatever the village. */
async function cited(number: string, signal: AbortSignal) {
  const db = getBrowserClient()
  const named = await pages((a, b) =>
    db
      .from('reading_details')
      .select('reading_id')
      .eq('kind', 'house')
      .eq('words', number)
      .order('reading_id')
      .range(a, b)
      .abortSignal(signal),
  )
  const links = await inParts(named.map(({ reading_id }) => reading_id), (ids) =>
    pages((a, b) =>
      db
        .from('citation_readings')
        .select('citation_id')
        .in('reading_id', ids)
        .order('citation_id')
        .order('reading_id')
        .range(a, b)
        .abortSignal(signal),
    ),
  )
  return inParts([...new Set(links.map(({ citation_id }) => citation_id))], (ids) =>
    pages((a, b) => db.from('citations').select(citedFields).in('id', ids).order('id').range(a, b).abortSignal(signal)),
  )
}
async function villagesOf(signal: AbortSignal) {
  const rows = await pages((a, b) =>
    getBrowserClient().from('events').select('id,place').not('place', 'is', null).order('id').range(a, b).abortSignal(signal),
  )
  return [...new Set(rows.flatMap(({ place }) => villageOf(place) ?? []))]
}
async function house(number: string, away: Promise<Hidden>, signal: AbortSignal) {
  const [lines, villages, hidden] = await Promise.all([cited(number, signal), villagesOf(signal), away])
  return { lines: lines.filter(({ event_id }) => !event_id || !hidden.event.has(event_id)), villages }
}
/** One house in one village, as the records know it. */
export function useDwelling(village: string, number: string) {
  const { userId } = useMember()
  const graph = useGraph()
  const { data, isError } = useQuery({
    queryKey: ['house', userId, number],
    retry: false,
    queryFn: ({ client, signal }) => house(number, client.query(hiddenOf(userId)), signal),
  })
  const dwelling = useMemo(
    () => data && graph.data && dwellingOf(graph.data, data.lines, { village, number, villages: data.villages }),
    [data, graph.data, village, number],
  )
  return { graph: graph.data, dwelling, failed: isError || graph.isError }
}
