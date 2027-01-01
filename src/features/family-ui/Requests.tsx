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

function useRequests() {
  const { userId } = useMember()
  return useQuery({
    queryKey: ['requests', userId],
    retry: false,
    queryFn: ({ signal }) =>
      pages((a, b) =>
        getBrowserClient()
          .from('family_change_requests')
          .select('id,kind,person_id,requested_by,created_at,status,proposed_changes,review_note')
          .order('created_at', { ascending: false })
          .order('id')
          .range(a, b)
          .abortSignal(signal),
      ),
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
/** Everything the family proposed, for the administrator. */
export function Requests() {
  const { data, isError } = useRequests()
  if (isError) return <p role="alert">Не вдалося прочитати правки. Оновіть сторінку або спробуйте пізніше.</p>
  if (!data) return <p role="status">Завантаження…</p>
  return <List requests={data} />
}
function List({ requests }: { requests: Request[] }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [said, say] = useState('')
  const graph = useGraph().data
  const photos = useExtras().data?.photos
  const knowing = {
    names: useNames(requests.map(({ kind, proposed_changes }) => proposalOf(kind, proposed_changes))),
    who: useWho(requests.map(({ person_id }) => person_id)),
    author: useAuthors(true),
  }
  const one = (request: Request) => {
    const { person_id, requested_by } = request
    const name = knowing.who(person_id) ?? (person_id ? 'людина не в дереві' : 'без людини')
    const told = { names: knowing.names, person: { name, shown: graph?.has(person_id ?? '') ?? false }, photos }
    const author = knowing.author(requested_by) ?? 'хтось без імені в дереві'
    return (
      <One
        key={request.id}
        request={request}
        told={{ ...told, author }}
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
        Правки на перевірку
      </h2>
      <p role="status">{said}</p>
      {!requests.length && <p>Правок ще немає. Їх надсилають зі сторінки людини, олівцем біля заголовка.</p>}
      {requests.length > 0 && !pending.length && <p>Нічого не очікує перевірки.</p>}
      {pending.map(one)}
      {decided.length > 0 && <Decided requests={decided} one={one} />}
      {requests.length > 0 && <Export requests={requests} knowing={knowing} />}
    </div>
  )
}
/** Old decisions stay at hand but out of the way. Their pictures are asked for only when someone looks. */
function Decided({ requests, one }: { requests: Request[]; one: (request: Request) => React.ReactNode }) {
  const [open, set] = useState(false)
  const refused = requests.filter(({ status }) => status === 'rejected').length
  return (
    <details
      className="decided"
      onToggle={({ currentTarget }) => {
        set(currentTarget.open)
      }}
    >
      <summary>{count(requests.length, ['вирішена правка', 'вирішені правки', 'вирішених правок'])}: схвалено {requests.length - refused}, відхилено {refused}</summary>
      {open && requests.map(one)}
    </details>
  )
}
