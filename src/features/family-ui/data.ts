import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { hiddenRecords } from './extras'
import { graphOf, pages } from './graph'
import { useMember } from './member'

export function useGraph() {
  const { userId } = useMember()
  return useQuery({
    queryKey: ['graph', userId],
    retry: false,
    staleTime: 60000,
    queryFn: async ({ signal }) => {
      const db = getBrowserClient()
      const [people, links, hidden] = await Promise.all([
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
        hiddenRecords(signal),
      ])
      return graphOf(
        people.filter(({ id }) => !hidden.person.has(id)),
        links.filter(({ person_id }) => !hidden.person.has(person_id)),
      )
    },
  })
}
