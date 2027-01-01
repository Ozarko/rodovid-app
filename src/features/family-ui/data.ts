import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { doubts, weigh } from './certainty'
import { graphOf, pages } from './graph'
import { useMember } from './member'
import { learn } from './tradition'
import { hiddenOf } from './shared-reads'

export function useGraph() {
  const { userId } = useMember()
  return useQuery({
    queryKey: ['graph', userId],
    retry: false,
    queryFn: async ({ client, signal }) => {
      const db = getBrowserClient()
      const [people, links, hidden, unsure] = await Promise.all([
        pages((a, b) => db.from('people').select('id,display_name,sex').order('id').range(a, b).abortSignal(signal)),
        pages((a, b) =>
          db
            .from('family_members')
            .select('family_id,person_id,role')
            .order('family_id')
            .order('role')
            .order('position')
            .range(a, b)
            .abortSignal(signal),
        ),
        client.query(hiddenOf(userId)),
        pages((a, b) =>
          db.from('people').select('id').filter('notes', 'match', doubts).order('id').range(a, b).abortSignal(signal),
        ),
      ])
      const graph = graphOf(
        people.filter(({ id }) => !hidden.person.has(id)),
        links.filter(({ person_id }) => !hidden.person.has(person_id)),
      )
      learn(graph)
      weigh(
        graph,
        unsure.map(({ id }) => id),
      )
      return graph
    },
  })
}
