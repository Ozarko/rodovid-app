import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Json } from '#/integrations/supabase/database.gen'
import { getBrowserClient } from '../auth/browser-client'
import { ifThere } from './extras'
import { useMember } from './member'
import { propose, withdraw } from './pictures'
import { proposalOf, uploadsOf, type Changes, type Kind, type Proposal } from './proposal'

export type Sent = 'saved' | 'sent'
export type Letter = { [K in Kind]: { kind: K; person: string; changes: Changes<K> } }[Kind]
export interface Parcel {
  files?: File[]
  /** Files get their places in the archive first, and the proposal names them. */
  letter: (paths: string[]) => Letter
}
/** An administrator's own proposal is approved at once, but it still leaves a trace in the same table. */
export function useSend() {
  const { userId, role } = useMember()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async ({ files = [], letter }: Parcel): Promise<Sent> => {
      const db = getBrowserClient()
      const paths = await propose(files, userId)
      const { kind, person, changes } = letter(paths)
      const { data, error } = await db.rpc('submit_family_change_request', {
        ...{ p_kind: kind, p_person_id: person, p_proposed_changes: changes as Json },
      })
      if (error || !data) {
        await withdraw(paths)
        throw new Error('Submission failed')
      }
      if (role !== 'admin') return 'sent'
      const review = await db.rpc('review_family_change_request', { p_request_id: data, p_decision: 'approved' })
      return review.error ? 'sent' : 'saved'
    },
    onSuccess: () => cache.invalidateQueries(),
  })
}
export interface Pending {
  id: string
  person_id: string | null
  created_at: string
  author: string | null
  mine: boolean
  proposal: Proposal
}
/** What waits for a decision. The whole family sees it, with the name of whoever proposed it. */
export function usePending() {
  const { userId } = useMember()
  return useQuery({
    queryKey: ['pending', userId],
    retry: false,
    queryFn: async ({ signal }): Promise<Pending[]> => {
      const rows = await ifThere(
        (async () => {
          const { data, error } = await getBrowserClient().rpc('family_pending_changes').abortSignal(signal)
          if (error) throw new Error('Read failed', { cause: error })
          return data
        })(),
      )
      return rows.map(({ kind, proposed_changes, ...row }) => ({ ...row, proposal: proposalOf(kind, proposed_changes) }))
    },
  })
}
/** An author changes their mind before anyone has looked. */
export function useTakeBack() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, proposal }: Pending) => {
      const { error } = await getBrowserClient().rpc('withdraw_family_change_request', { p_request_id: id })
      if (error) throw new Error('Withdrawal failed')
      await withdraw(uploadsOf(proposal))
    },
    onSettled: () => cache.invalidateQueries(),
  })
}
