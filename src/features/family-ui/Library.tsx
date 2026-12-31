import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Field, Dialog } from '#/design-system/kit'
import { useMember } from './member'
import { Evidence, SourceFiles } from './Evidence'
import { sources, citations } from './records'
import { Admin } from './Manage'

export function Library() {
  const { userId } = useMember()
  const [limit, show] = useState(50)
  const [term, set] = useState('')
  const q = useQuery({
    queryKey: ['archive', userId],
    retry: false,
    queryFn: ({ signal }) => Promise.all([sources(signal), citations(signal)]),
  })
  if (q.isError) return <p role="alert">Архів недоступний</p>
  if (!q.data) return <p>Завантаження архіву…</p>
  const match = (values: (string | null)[]) => values.join(' ').toLowerCase().includes(term.trim().toLowerCase())
  const list = q.data[0].filter((s) => match([s.title, s.author, s.publication, s.notes]))
  const rows = q.data[1].filter((r) => match([r.sources?.title ?? null, r.source_text, r.page, r.notes, r.id]))
  return (
    <>
      <h1>Архів</h1>
      <Field
        label="Назва, автор, сторінка або текст"
        value={term}
        onChange={(e) => {
          show(50)
          set(e.target.value)
        }}
      />
      <h2>Джерела · {list.length}</h2>
      {list.slice(0, limit).map((s) => (
        <Dialog key={s.id} title={s.title}>
          <p>
            {s.author} {s.publication}
          </p>
          <p>{s.notes}</p>
          <SourceFiles id={s.id} />
        </Dialog>
      ))}
      <h2>Цитати · {rows.length}</h2>
      {rows.slice(0, limit).map((r) => (
        <Evidence key={r.id} row={r} />
      ))}
      {Math.max(list.length, rows.length) > limit && (
        <button
          onClick={() => {
            show(limit + 50)
          }}
        >
          Показати ще по 50
        </button>
      )}
      {!list.length && !rows.length && <p>Записів не знайдено</p>}
    </>
  )
}
export function Research() {
  const { role } = useMember()
  return (
    <>
      <h1>Дослідження</h1>
      <p>ШІ недоступний. Провайдера не підключено.</p>
      {role === 'admin' && <Admin research />}
    </>
  )
}
export function Access() {
  return <p>Доступ підтверджено · {useMember().role}</p>
}
