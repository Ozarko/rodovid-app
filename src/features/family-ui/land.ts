import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { ifThere } from './extras'
import { pages } from './graph'
import { useMember } from './member'
import { landOf } from './villages'

/** All villages with their maps and points. The database gives a guest nothing that may belong to somebody alive. */
async function read(signal: AbortSignal) {
  const db = getBrowserClient()
  const [maps, villages, points, people, numbers] = await Promise.all([
    ifThere(pages((a, b) => db.from('village_maps').select('*').order('id').range(a, b).abortSignal(signal))),
    ifThere(pages((a, b) => db.from('villages').select('*').order('name').range(a, b).abortSignal(signal))),
    ifThere(pages((a, b) => db.from('village_points').select('*').order('id').range(a, b).abortSignal(signal))),
    ifThere(
      pages((a, b) =>
        db
          .from('village_people')
          .select('point_id,person_id,years,doings,certainty')
          .order('point_id')
          .order('person_id')
          .range(a, b)
          .abortSignal(signal),
      ),
    ),
    ifThere(
      pages((a, b) =>
        db
          .from('reading_details')
          .select('words')
          .eq('kind', 'house')
          .order('reading_id')
          .order('words')
          .range(a, b)
          .abortSignal(signal),
      ),
    ),
  ])
  const land = landOf({ maps, villages, points, people })
  return { ...land, numbers: new Set(numbers.map(({ words }) => words)) }
}
export function useLand() {
  const { userId } = useMember()
  return useQuery({ queryKey: ['land', userId], retry: false, queryFn: ({ signal }) => read(signal) })
}
