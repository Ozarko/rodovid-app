import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { nameOf } from './chapters'
import { useGraph } from './data'
import { extras } from './extras'
import { pages } from './graph'
import { yearOf } from './life'
import { useMember } from './member'
import type { Names, Proposal } from './proposal'

/** Descriptions of photographs, chosen portraits and what is put away, for the whole family tree. */
export function useExtras() {
  const { userId } = useMember()
  return useQuery({ queryKey: ['extras', userId], retry: false, queryFn: ({ signal }) => extras(signal) })
}
const eventsOf = ({ kind, changes }: Proposal) =>
  kind === 'photo' ? [...(changes.was?.events ?? []), ...(changes.to?.events ?? [])] : []

/** Names of everyone and everything the proposals speak of. */
export function useNames(proposals: Proposal[]): Names {
  const { userId } = useMember()
  const graph = useGraph().data
  const details = useExtras().data?.details
  const ids = [...new Set(proposals.flatMap(eventsOf))].sort()
  const events = useQuery({
    queryKey: ['event names', userId, ids],
    enabled: ids.length > 0,
    retry: false,
    queryFn: ({ signal }) =>
      pages((a, b) =>
        getBrowserClient()
          .from('events')
          .select('id,kind,date_text')
          .in('id', ids)
          .order('id')
          .range(a, b)
          .abortSignal(signal),
      ),
  }).data
  const parents = (id: string) => [...(graph?.values() ?? [])].filter(({ founded }) => founded.has(id))
  return {
    family: (id) =>
      parents(id)
        .map(({ display_name }) => display_name)
        .join(' і ') || 'батьки невідомі',
    person: (id) => graph?.get(id)?.display_name ?? 'людина не в дереві',
    event: (id) => {
      const event = events?.find((one) => one.id === id)
      if (!event) return 'подія'
      const name = nameOf({ kind: event.kind, title: details?.get(id)?.title ?? null })
      return [name, yearOf(event.date_text)].filter(Boolean).join(', ')
    },
  }
}
