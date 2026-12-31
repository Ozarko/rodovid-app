import { useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { founded } from './chapters'
import type { Graph, Node } from './graph'
import { useMember } from './member'
import { profile } from './records'

/** How a record is asked for, also ahead of its page. */
export const recordOf = (userId: string, id: string, families: string[]) => ({
  queryKey: ['profile', userId, id, families],
  queryFn: ({ signal }: { signal: AbortSignal }) => profile(id, families, signal),
  retry: false as const,
})
/** Everything the archive holds about one person. Reading and editing share it. */
export function useRecord(person: Node) {
  const { userId } = useMember()
  const families = useMemo(() => founded(person), [person])
  const { data, isError } = useQuery(recordOf(userId, person.id, families))
  return { data, isError, families }
}
/** Reads the story of whoever stands chosen, so its page opens whole and no thread has to move over the words. */
export function useForesight(person: Node | undefined) {
  const { userId } = useMember()
  const cache = useQueryClient()
  useEffect(() => {
    if (!person) return
    const soon = setTimeout(() => {
      // If this fails, the page itself asks again and tells about it.
      cache.query(recordOf(userId, person.id, founded(person))).catch(() => undefined)
    }, 700)
    return () => {
      clearTimeout(soon)
    }
  }, [cache, userId, person])
}
/** The other founder of a family. */
export function partnerIn(graph: Graph, person: Node, family: string | null) {
  if (!family) return undefined
  const other = [...person.partners].find((id) => graph.get(id)?.families.has(family))
  return other && graph.get(other)?.display_name
}
