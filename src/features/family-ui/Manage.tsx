import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getBrowserClient } from '../auth/browser-client'
import { AdminPanel } from '../admin/admin-panel'
import { ResearchPanel } from '../research/research-panel'
import { pages } from './graph'
import { useMember } from './member'

export function Admin({ research = false }: { research?: boolean }) {
  const { role, userId } = useMember()
  const cache = useQueryClient()
  if (role !== 'admin') return <p>Доступ лише для адміністратора</p>
  if (research)
    return (
      <ResearchPanel
        onApplied={() => {
          void cache.invalidateQueries()
        }}
      />
    )
  return (
    <>
      <AdminPanel userId={userId} />
      <Requests review />
    </>
  )
}
export function Account() {
  const member = useMember()
  return (
    <>
      <h1>Акаунт</h1>
      <p>
        {member.role} · {member.person_id ?? 'Профіль не прив’язано'}
      </p>
      <Requests />
    </>
  )
}

export function Proposal({ id }: { id: string }) {
  const [note, set] = useState('')
  const cache = useQueryClient()
  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await getBrowserClient().rpc('submit_family_change_request', {
        p_kind: 'correction',
        p_person_id: id,
        p_proposed_changes: { note: note.trim() },
      })
      if (error || !data) throw new Error('Submission failed')
    },
    onSuccess: () => {
      set('')
      void cache.invalidateQueries({ queryKey: ['requests'] })
    },
  })
  return (
    <section>
      <h2>Запропонувати уточнення</h2>
      <label>
        Що потрібно змінити?
        <textarea
          disabled={mutation.isPending}
          maxLength={4000}
          value={note}
          onChange={(e) => {
            mutation.reset()
            set(e.target.value)
          }}
        />
      </label>
      <button
        disabled={!note.trim() || mutation.isPending}
        onClick={() => {
          mutation.mutate()
        }}
      >
        Надіслати на розгляд
      </button>
      {mutation.isError && <p role="alert">Не вдалося надіслати</p>}
      {mutation.isSuccess && <p role="status">Надіслано. Статус доступний в акаунті.</p>}
    </section>
  )
}

function Requests({ review = false }: { review?: boolean }) {
  const { userId } = useMember()
  const cache = useQueryClient()
  const q = useQuery({
    queryKey: ['requests', userId, review],
    retry: false,
    queryFn: ({ signal }) =>
      pages((a, b) => {
        const query = getBrowserClient()
          .from('family_change_requests')
          .select('id,kind,person_id,status,proposed_changes,review_note')
        if (!review) query.eq('requested_by', userId)
        return query.order('created_at', { ascending: false }).order('id').range(a, b).abortSignal(signal)
      }),
  })
  const decision = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error, data } = await getBrowserClient().rpc('review_family_change_request', {
        p_request_id: id,
        p_decision: status,
      })
      if (error || !data) throw new Error('Review failed')
    },
    onSettled: () => cache.invalidateQueries({ queryKey: ['requests'] }),
  })
  if (q.isError) return <p role="alert">Пропозиції недоступні</p>
  if (!q.data) return <p>Завантаження…</p>
  return (
    <>
      <h2>Пропозиції</h2>
      <p>Схвалення не змінює записи родоводу автоматично.</p>
      {!q.data.length && <p>Пропозицій немає</p>}
      {decision.isError && <p role="alert">Не вдалося підтвердити рішення</p>}
      {q.data.map((r) => (
        <section key={r.id}>
          <h3>
            {r.person_id} · {r.kind} · {r.status}
          </h3>
          <p>{JSON.stringify(r.proposed_changes)}</p>
          <p>{r.review_note}</p>
          {review &&
            r.status === 'pending' &&
            ['approved', 'rejected'].map((status) => (
              <button
                key={status}
                disabled={decision.isPending}
                onClick={() => {
                  decision.mutate({ id: r.id, status })
                }}
              >
                {status === 'approved' ? 'Схвалити' : 'Відхилити'}
              </button>
            ))}
        </section>
      ))}
    </>
  )
}
