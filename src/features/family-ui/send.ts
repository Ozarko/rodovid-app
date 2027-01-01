import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Json } from '#/integrations/supabase/database.gen'
import { getBrowserClient } from '../auth/browser-client'
import { ifThere } from './extras'
import { useMember } from './member'
import { propose, withdraw } from './pictures'
import { proposalOf, uploadsOf, type Changes, type Kind, type Proposal } from './proposal'
import { minute, refresh } from './shared-reads'

export type Sent = 'sent'
export type Letter = { [K in Kind]: { kind: K; person: string; changes: Changes<K> } }[Kind]
/** A document that proves the change, and what it is: a file, an address on a site, or both. */
export interface Paper {
  file: File | undefined
  url: string | undefined
  description: string
  /** Which document of the list it is. Only the living are asked. */
  kind?: string
}
export interface Parcel {
  files?: File[]
  paper?: Paper | undefined
  /** Files get their places in the archive first, and the proposal names them. */
  letter: (paths: string[]) => Letter
}
/** What has just been sent from this page, until it is shown there. */
export const justSent = new Set<string>()
/** Whoever changes something only proposes it, an administrator too: the record stays until somebody approves. */
export function useSend() {
  const { userId } = useMember()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async ({ files = [], paper, letter }: Parcel): Promise<Sent> => {
      const db = getBrowserClient()
      const paths = await propose(paper?.file ? [...files, paper.file] : files, userId)
      const { kind, person, changes: told } = letter(paths)
      const changes = paper
        ? {
            ...told,
            document: {
              ...(paper.file && { path: paths.at(-1) }),
              ...(paper.url && { url: paper.url }),
              description: paper.description,
              ...(paper.kind && { paper: paper.kind }),
            },
          }
        : told
      const { data, error } = await db.rpc('submit_family_change_request', {
        ...{ p_kind: kind, p_person_id: person, p_proposed_changes: changes as Json },
      })
      if (error || !data) {
        await withdraw(paths)
        throw new Error('Submission failed')
      }
      justSent.add(data)
      return 'sent'
    },
    // A refusal may mean that the record has changed since it was read.
    onSettled: () => refresh(cache),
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
  const { userId, role } = useMember()
  return useQuery({
    queryKey: ['pending', userId],
    // Whoever decides must see at once what waits.
    staleTime: role === 'admin' ? 0 : minute,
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
    onSettled: () => refresh(cache),
  })
}
