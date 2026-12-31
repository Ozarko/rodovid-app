import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { founded } from './chapters'
import type { Graph, Node } from './graph'
import { useMember } from './member'
import { profile } from './records'

/** Everything the archive holds about one person. Reading and editing share it. */
export function useRecord(person: Node) {
  const { userId } = useMember()
  const families = useMemo(() => founded(person), [person])
  const { data, isError } = useQuery({
    queryKey: ['profile', userId, person.id, families],
    queryFn: ({ signal }) => profile(person.id, families, signal),
    retry: false,
  })
  return { data, isError, families }
}
/** The other founder of a family. */
export function partnerIn(graph: Graph, person: Node, family: string | null) {
  if (!family) return undefined
  const other = [...person.partners].find((id) => graph.get(id)?.families.has(family))
  return other && graph.get(other)?.display_name
}
