import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { useGraph } from './data'
import { ifThere } from './extras'
import { useMember } from './member'

type Reply<T> = PromiseLike<{ data: T[] | null; error: unknown }>
/** Long lists of ids do not fit into one address of a request. */
export async function byIds<T>(ids: string[], read: (some: string[]) => Reply<T>) {
  const rows: T[] = []
  for (let at = 0; at < ids.length; at += 100) {
    const { data, error } = await read(ids.slice(at, at + 100))
    if (error || !data) throw new Error('Read failed', { cause: error })
    rows.push(...data)
  }
  return rows
}
export type Who = (id: string | null | undefined) => string | undefined
/** Names of people, also of those who are put away and so are absent from the tree. */
export function useWho(ids: (string | null)[]): Who {
  const { userId } = useMember()
  const graph = useGraph().data
  const absent = graph ? [...new Set(ids.flatMap((id) => (id && !graph.has(id) ? id : [])))].sort() : []
  const found = useQuery({
    queryKey: ['people put away', userId, absent],
    enabled: absent.length > 0,
    retry: false,
    queryFn: ({ signal }) =>
      byIds(absent, (some) =>
        getBrowserClient().from('people').select('id,display_name').in('id', some).abortSignal(signal),
      ),
  }).data
  return (id) => graph?.get(id ?? '')?.display_name ?? found?.find((one) => one.id === id)?.display_name
}
/** Who used to read the archive. What they proposed is still signed with their name. */
async function former(signal: AbortSignal) {
  const { data, error } = await getBrowserClient()
    .from('family_former_members')
    .select('user_id,person_id')
    .abortSignal(signal)
  if (error) throw new Error('Read failed', { cause: error })
  return data
}
/** Who is behind an account. Only an administrator may read the accounts of others. */
export function useAuthors(enabled: boolean) {
  const { userId } = useMember()
  const graph = useGraph().data
  const people = useQuery({
    queryKey: ['authors', userId],
    staleTime: 0,
    enabled,
    retry: false,
    queryFn: async ({ signal }) => {
      const [{ data, error }, gone] = await Promise.all([
        getBrowserClient().from('family_memberships').select('user_id,person_id').abortSignal(signal),
        ifThere(former(signal)),
      ])
      if (error) throw new Error('Read failed', { cause: error })
      return new Map([...gone, ...data].map(({ user_id, person_id }) => [user_id, person_id]))
    },
  }).data
  return (user: string | null) => graph?.get(people?.get(user ?? '') ?? '')?.display_name
}
