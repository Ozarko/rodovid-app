import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { getBrowserClient } from '../auth/browser-client'
import { isAbsent } from '../family-ui/extras'
import { useMember } from '../family-ui/member'
import { listInvites, listMembers, role, type FamilyMember } from './admin-api'
import { overviewSchema, type Overview } from './limits'

/** Somebody who reads the archive. What the database does not tell yet is left out. */
export interface Reader extends Pick<FamilyMember, 'user_id' | 'role' | 'person_id'> {
  email?: string | null
  joined_at?: string | undefined
  last_sign_in_at?: string | null
}
const readers = z.array(
  z.object({
    user_id: z.uuid(),
    role,
    person_id: z.string().nullable(),
    email: z.string().nullable(),
    joined_at: z.string(),
    last_sign_in_at: z.string().nullable(),
  }),
)
const formers = z.array(
  z.object({ user_id: z.uuid(), person_id: z.string().nullable(), email: z.string().nullable(), left_at: z.string() }),
)
export type Former = z.infer<typeof formers>[number]

interface Answer {
  data: unknown
  error: { code: string } | null
}
/** Null stands for a database that has not learned this yet. */
async function ask<T>(answer: PromiseLike<Answer>, schema: z.ZodType<T>) {
  const { data, error } = await answer
  if (isAbsent(error?.code)) return null
  if (error) throw new Error('Read failed', { cause: error })
  return schema.parse(data)
}
async function everyone(signal: AbortSignal): Promise<Reader[]> {
  const known = await ask(getBrowserClient().rpc('admin_members').abortSignal(signal), readers)
  return known ?? (await listMembers()).map(({ created_at, ...one }) => ({ ...one, joined_at: created_at }))
}
function useAdmin<T>(what: string, queryFn: (context: { signal: AbortSignal }) => Promise<T>) {
  const { userId } = useMember()
  return useQuery({ queryKey: ['family-admin', userId, what], queryFn, retry: false, staleTime: 0 })
}
export const useInvites = () => useAdmin('invites', listInvites)
export const useReaders = () => useAdmin('members', ({ signal }) => everyone(signal))
export const useFormers = () =>
  useAdmin('former', ({ signal }) => ask(getBrowserClient().rpc('admin_former_members').abortSignal(signal), formers))
export const useOverview = () =>
  useAdmin('overview', async ({ signal }): Promise<Overview | null> => {
    const told = await ask(getBrowserClient().rpc('admin_overview').abortSignal(signal), overviewSchema)
    const today = new Date().toISOString().slice(0, 10)
    // The first look of the day writes the size down, so the growth can be told later. Nobody waits for it.
    if (told?.database_days?.every(({ day }) => day !== today)) void getBrowserClient().rpc('note_usage').then()
    return told
  })
/** Whoever comes or goes changes more than this page. */
export function useRefresh() {
  const cache = useQueryClient()
  return () => {
    for (const key of ['family-admin', 'family-membership', 'authors']) void cache.invalidateQueries({ queryKey: [key] })
  }
}

async function change(answer: PromiseLike<Answer>) {
  const { data, error } = await answer
  if (error) throw new Error('Not changed', { cause: error })
  return data
}
export const setRole = (user: string, to: 'admin' | 'viewer') =>
  change(getBrowserClient().rpc('set_member_role', { p_user_id: user, p_role: to }))
export const revokeMember = (user: string) => change(getBrowserClient().rpc('revoke_member', { p_user_id: user }))
/** Resolves to the person in the tree, or to null when somebody else has that place now. */
export const restoreMember = (user: string) => change(getBrowserClient().rpc('restore_member', { p_user_id: user }))
