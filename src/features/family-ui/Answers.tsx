import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { useNames } from './known'
import { useMember } from './member'
import { proposalOf, rowsOf } from './proposal'
import { onDay } from './Request'
import { minute } from './shared-reads'

const month = 30 * 24 * 60 * 60 * 1000
/** What was refused is told to its author on the page it was about, for a month. */
export function Answers({ person }: { person: string }) {
  const { userId } = useMember()
  const { data = [] } = useQuery({
    queryKey: ['requests', userId, 'refused', person],
    staleTime: minute,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error } = await getBrowserClient()
        .from('family_change_requests')
        .select('id,kind,proposed_changes,review_note,reviewed_at')
        .eq('requested_by', userId)
        .eq('person_id', person)
        .eq('status', 'rejected')
        .gte('reviewed_at', new Date(Date.now() - month).toISOString())
        .order('reviewed_at', { ascending: false })
        .limit(5)
        .abortSignal(signal)
      if (error) throw new Error('Read failed', { cause: error })
      return data.map(({ kind, proposed_changes, ...row }) => ({
        ...row,
        proposal: proposalOf(kind, proposed_changes),
      }))
    },
  })
  const names = useNames(data.map(({ proposal }) => proposal))
  if (!data.length) return null
  return (
    <ul className="waiting refused">
      {data.map(({ id, proposal, review_note, reviewed_at }) => (
        <li key={id}>
          <p>
            <strong>Вашу зміну відхилено.</strong> {reviewed_at && onDay(reviewed_at)}
          </p>
          <p className="fine">
            {rowsOf(proposal, names)
              .map(({ what, to }) => [what, to].filter(Boolean).join(': '))
              .join('; ')}
          </p>
          {review_note && <p>Відповідь: {review_note}</p>}
        </li>
      ))}
    </ul>
  )
}
