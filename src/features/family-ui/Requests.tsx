import { useMutation, useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { getBrowserClient } from '../auth/browser-client'
import { useAuthors, useWho, type Who } from './authors'
import { count } from './books'
import { useGraph } from './data'
import { pages } from './graph'
import { useExtras, useNames } from './known'
import { ledger, type Request } from './ledger'
import { useLife } from './lives'
import { useMember } from './member'
import { proposalOf, type Names } from './proposal'
import { citations } from './records'
import { One } from './Request'
import './requests.css'
import './story.css'

function useRequests(review: boolean) {
  const { userId } = useMember()
  return useQuery({
    queryKey: ['requests', userId, review],
    retry: false,
    queryFn: ({ signal }) =>
      pages((a, b) => {
        const query = getBrowserClient()
          .from('family_change_requests')
          .select('id,kind,person_id,requested_by,created_at,status,proposed_changes,review_note')
        if (!review) query.eq('requested_by', userId)
        return query.order('created_at', { ascending: false }).order('id').range(a, b).abortSignal(signal)
      }),
  })
}
interface Knowing {
  names: Names
  who: Who
  author: (user: string | null) => string | undefined
}
/** One table of all requests, to hand to an assistant or to open as a spreadsheet. */
function useExport(requests: Request[], { names, who, author }: Knowing) {
  const life = useLife()
  const photos = useExtras().data?.photos
  return useMutation({
    mutationFn: async () => {
      const mentions = await citations(new AbortController().signal)
      const paths = new Map([...(photos?.values() ?? [])].map(({ id, path }) => [id, path]))
      const table = ledger(requests, {
        ...{ mentions, names },
        name: (id) => who(id) ?? '',
        years: (id) => (id ? life(id).years : undefined) ?? '',
        author: (user) => author(user) ?? user ?? '',
        pathOf: (id) => paths.get(id),
      })
      // The mark at the start tells spreadsheets that the file is in Unicode.
      const link = URL.createObjectURL(new Blob(['\ufeff', table], { type: 'text/csv;charset=utf-8' }))
      const anchor = Object.assign(document.createElement('a'), {
        href: link,
        download: `pravky-${new Date().toISOString().slice(0, 10)}.csv`,
      })
      anchor.click()
      URL.revokeObjectURL(link)
    },
  })
}
function Export({ requests, knowing }: { requests: Request[]; knowing: Knowing }) {
  const save = useExport(requests, knowing)
  return (
    <>
      <p className="actions">
        <button
          disabled={save.isPending}
          onClick={() => {
            save.mutate()
          }}
        >
          Вивантажити таблицю для AI
        </button>
      </p>
      {save.isError && <p role="alert">Не вдалося зібрати таблицю. Спробуйте ще раз.</p>}
    </>
  )
}
export function Requests({ review = false }: { review?: boolean }) {
  const { data, isError } = useRequests(review)
  if (isError) return <p role="alert">Не вдалося прочитати правки. Оновіть сторінку або спробуйте пізніше.</p>
  if (!data) return <p role="status">Завантаження…</p>
  return <List requests={data} review={review} />
}
function List({ requests, review }: { requests: Request[]; review: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [said, say] = useState('')
  const graph = useGraph().data
  const photos = useExtras().data?.photos
  const knowing = {
    names: useNames(requests.map(({ kind, proposed_changes }) => proposalOf(kind, proposed_changes))),
    who: useWho(requests.map(({ person_id }) => person_id)),
    author: useAuthors(review),
  }
  const one = (request: Request) => {
    const { person_id, requested_by } = request
    const name = knowing.who(person_id) ?? (person_id ? 'людина не в дереві' : 'без людини')
    const told = { names: knowing.names, person: { name, shown: graph?.has(person_id ?? '') ?? false }, photos }
    const author = review && { author: knowing.author(requested_by) ?? 'хтось без імені в дереві' }
    return (
      <One
        key={request.id}
        request={request}
        told={{ ...told, ...author }}
        done={(what) => {
          say(what)
          // The decided proposal goes away together with the button that was in focus.
          heading.current?.focus({ preventScroll: true })
        }}
      />
    )
  }
  const pending = requests.filter(({ status }) => status === 'pending')
  const decided = requests.filter(({ status }) => status !== 'pending')
  return (
    <div className="requests" data-divide>
      <h2 ref={heading} tabIndex={-1}>
        {review ? 'Правки на перевірку' : 'Мої правки'}
      </h2>
      <p role="status">{said}</p>
      {!requests.length && <p>Правок ще немає. Їх надсилають зі сторінки людини, кнопкою «Редагувати».</p>}
      {requests.length > 0 && !pending.length && <p>Нічого не очікує перевірки.</p>}
      {review && requests.length > 0 && <Export requests={requests} knowing={knowing} />}
      {pending.map(one)}
      {decided.length > 0 && <Decided requests={decided} one={one} />}
    </div>
  )
}
/** Old decisions stay at hand but out of the way. Their pictures are asked for only when someone looks. */
function Decided({ requests, one }: { requests: Request[]; one: (request: Request) => React.ReactNode }) {
  const [open, set] = useState(false)
  return (
    <details
      className="decided"
      onToggle={({ currentTarget }) => {
        set(currentTarget.open)
      }}
    >
      <summary>{count(requests.length, ['вирішена правка', 'вирішені правки', 'вирішених правок'])}</summary>
      {open && requests.map(one)}
    </details>
  )
}
