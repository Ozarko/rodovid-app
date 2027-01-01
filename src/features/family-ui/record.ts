import { useEffect, useMemo } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { founded } from './chapters'
import type { Graph, Node } from './graph'
import { useMember } from './member'
import { profile } from './records'
import { closest } from './shared'
import { extrasOf } from './shared-reads'

/** How a record is asked for, also ahead of its page. */
export function recordOf(userId: string, graph: Graph, person: Node) {
  const families = founded(person)
  const near = closest(graph, person)
  return {
    queryKey: ['profile', userId, person.id, families, near],
    queryFn: ({ client, signal }: { client: QueryClient; signal: AbortSignal }) =>
      profile({ id: person.id, families, near }, client.query(extrasOf(userId)), signal),
    retry: false as const,
  }
}
/** Everything the archive holds about one person. Reading and editing share it. */
export function useRecord(graph: Graph, person: Node) {
  const { userId } = useMember()
  const asked = useMemo(() => recordOf(userId, graph, person), [userId, graph, person])
  const { data, isError } = useQuery(asked)
  return { data, isError }
}
/** Reads the story of whoever stands chosen, so its page opens whole and no thread has to move over the words. */
export function useForesight(graph: Graph | undefined, person: Node | undefined) {
  const { userId } = useMember()
  const cache = useQueryClient()
  useEffect(() => {
    if (!graph || !person) return
    const soon = setTimeout(() => {
      // If this fails, the page itself asks again and tells about it.
      cache.query(recordOf(userId, graph, person)).catch(() => undefined)
    }, 700)
    return () => {
      clearTimeout(soon)
    }
  }, [cache, userId, graph, person])
}
/** The other founder of a family. */
export function partnerIn(graph: Graph, person: Node, family: string | null) {
  if (!family) return undefined
  const other = [...person.partners].find((id) => graph.get(id)?.families.has(family))
  return other && graph.get(other)?.display_name
}
