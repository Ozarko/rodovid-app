import { useContext, useRef, useLayoutEffect } from 'react'
import { SceneContext } from './Wood'
import { TreeSelection } from './member'
import { layout } from './layout'
import { useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useGraph } from './data'
import { useMember } from './member'
import { Portrait, Relations } from './Tree'
import { Evidence, FileLink } from './Evidence'
import { Smooth } from './Smooth'
import { profile } from './records'
import { dateText } from './graph'
import type { Node } from './graph'
import { Proposal } from './Manage'

export function Profile() {
  const { id } = useParams({ from: '/ui/person/$id' })
  const graph = useGraph()
  const anchor = useRef<HTMLElement>(null)
  const scene = useContext(SceneContext)
  const select = useContext(TreeSelection)?.[1]
  useLayoutEffect(() => {
    const data = graph.data,
      person = data?.get(id)
    if (!graph.isError && data && person && anchor.current) {
      select?.(id)
      return scene.bind(layout(data, person), anchor.current)
    }
  }, [graph.data, graph.isError, id, scene, select])
  if (graph.isError) return <p role="alert">Дерево недоступне</p>
  if (!graph.data) return <p>Завантаження…</p>
  const p = graph.data.get(id)
  if (!p) return <p>Запису немає</p>
  return (
    <article>
      <Smooth />
      <header ref={anchor} className="identity">
        <Portrait person={p} />
        <h1>{p.display_name}</h1>
      </header>
      <Details key={id} person={p} />
      <Relations graph={graph.data} current={p} />
      <Proposal id={id} />
    </article>
  )
}

function Details({ person }: { person: Node }) {
  const { userId } = useMember()
  const q = useQuery({
    queryKey: ['profile', userId, person.id, [...person.families]],
    queryFn: ({ signal }) => profile(person, signal),
    retry: false,
  })
  if (q.isError) return <p role="alert">Не вдалося прочитати профіль</p>
  if (!q.data) return <p>Завантаження…</p>
  const { notes, events, refs, files } = q.data
  return (
    <>
      <p>{notes ?? 'Нотаток немає'}</p>
      <h2>Події</h2>
      {!events.length && <p>Подій немає</p>}
      {events.map((e) => (
        <section key={e.id}>
          <h3>
            {e.kind} · {dateText(e.date_text)}
          </h3>
          {e.family_id && <p>Сімейна подія · {e.family_id}</p>}
          <p>{e.place}</p>
          <p>{e.notes}</p>
          {refs
            .filter((r) => r.event_id === e.id)
            .map((r) => (
              <Evidence key={r.id} row={r} />
            ))}
          {files
            .filter((f) => f.event_id === e.id)
            .map((f) => (
              <FileLink key={f.id} file={f} />
            ))}
        </section>
      ))}
      <h2>Джерела й медіа</h2>
      {!refs.some((r) => !r.event_id) && !files.some((f) => !f.event_id) && <p>Записів немає</p>}
      {refs
        .filter((r) => !r.event_id)
        .map((r) => (
          <Evidence key={r.id} row={r} />
        ))}
      {files
        .filter((f) => !f.event_id)
        .map((f) => (
          <FileLink key={f.id} file={f} />
        ))}
    </>
  )
}
