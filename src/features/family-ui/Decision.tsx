import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getBrowserClient } from '../auth/browser-client'
import { Failed } from '../outage/Failed'
import { Act } from './Act'
import type { Request } from './ledger'
import { withdraw } from './pictures'
import { proposalOf, uploadsOf, type Proposal } from './proposal'
import { refresh } from './shared-reads'

interface Verdict {
  approve: boolean
  note: string
}
const spent =
  'Цю правку вже не можна внести: відтоді дерево змінилося, наприклад місце в родині вже зайняте або запис прибрано. Відхиліть її.'
const reasons: Record<string, string> = {
  '40001': 'Запис змінився після того, як надіслали цю правку. Відхиліть її й попросіть надіслати нову.',
  '22023': spent,
  // An event or a family that no longer belongs to this person.
  '42501': spent,
}
export function reason({ cause }: Error, approve: boolean | undefined) {
  const { code } = (cause ?? {}) as { code?: string }
  const known = approve ? reasons[code ?? ''] : undefined
  return known ?? 'Не вдалося зберегти рішення. Спробуйте ще раз.'
}
export function useDecision({ id, proposal }: { id: string; proposal: Proposal }, done: (what: string) => void) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async ({ approve, note }: Verdict) => {
      const { error, data } = await getBrowserClient().rpc('review_family_change_request', {
        p_request_id: id,
        p_decision: approve ? 'approved' : 'rejected',
        ...(note && { p_note: note }),
      })
      if (error || !data) throw new Error('Review failed', { cause: error })
    },
    onSuccess: async (_, { approve }) => {
      done(approve ? 'Схвалено, запис оновлено.' : 'Відхилено.')
      // Pictures nobody approved do not take up room.
      if (!approve) await withdraw(uploadsOf(proposal))
    },
    onSettled: () => refresh(cache),
  })
}
interface DecisionProps {
  request: Request
  /** Nobody has to answer themselves. */
  own: boolean
  done: (what: string) => void
}
export function Decision({ request, own, done }: DecisionProps) {
  const [note, set] = useState('')
  const proposal = proposalOf(request.kind, request.proposed_changes)
  const decision = useDecision({ id: request.id, proposal }, done)
  const decide = (approve: boolean) => () => {
    decision.mutate({ approve, note: note.trim() })
  }
  // The database cannot carry out plain words, so approving them would always fail.
  const words = proposal.kind === 'words'
  return (
    <>
      {words && (
        <p className="meta">
          Застосунок не може внести це сам. Внесіть потрібне на сторінці людини, а запит відхиліть і поясніть у
          відповіді.
        </p>
      )}
      {!own && (
        <label className="field">
          <span>Відповідь, якщо потрібна</span>
          <input
            value={note}
            maxLength={2000}
            onChange={({ target }) => {
              set(target.value)
            }}
          />
        </label>
      )}
      <div className="actions">
        {!words && (
          <Act sign="save" type="submit" disabled={decision.isPending} onClick={decide(true)}>
            Схвалити
          </Act>
        )}
        <Act sign="cancel" disabled={decision.isPending} onClick={decide(false)}>
          Відхилити
        </Act>
      </div>
      {decision.isError && <Failed>{reason(decision.error, decision.variables.approve)}</Failed>}
    </>
  )
}
