import { useRef, useState } from 'react'
import { useGraph } from '../family-ui/data'
import type { Graph } from '../family-ui/graph'
import { useMember } from '../family-ui/member'
import { InviteForm } from './InviteForm'
import { InviteList } from './Invites'
import { Readers } from './Readers'
import { useFormers, useInvites, useReaders, useRefresh, type Reader } from './members'
import { isOpen } from './waiting'
import './admin.css'

function Invitations({ graph, readers = [], refresh }: { graph: Graph; readers: Reader[] | undefined; refresh: () => void }) {
  const invites = useInvites()
  const heading = useRef<HTMLHeadingElement>(null)
  const [guest, choose] = useState<string>()
  const [said, say] = useState('')
  const inside = new Set(readers.flatMap(({ person_id }) => person_id ?? []))
  // Nobody is asked twice: an account or an invitation that still works is enough.
  const taken = new Set([...inside, ...(invites.data ?? []).filter((one) => isOpen(one)).map(({ person_id }) => person_id)])
  // The form stands above the list, so the reader is led to it.
  const anew = (person: string) => {
    choose(person)
    heading.current?.focus()
  }
  return (
    <section className="readers" data-divide>
      <h2 ref={heading} tabIndex={-1}>Запрошення</h2>
      <InviteForm {...{ graph, taken, guest, choose, say }} onChanged={refresh} />
      <p role="status">{said}</p>
      {invites.isPending && <p role="status">Завантаження…</p>}
      {invites.isError && <p role="alert">Не вдалося прочитати запрошення. Оновіть сторінку.</p>}
      {invites.data && <InviteList {...{ graph, inside, say }} invitations={invites.data} choose={anew} onChanged={refresh} />}
    </section>
  )
}
/** Who reads the archive, and who is on the way to it. */
export function People() {
  const { userId } = useMember()
  const graph = useGraph().data
  const readers = useReaders()
  const formers = useFormers()
  const refresh = useRefresh()
  if (!graph) return <p role="status">Завантаження…</p>
  return (
    <>
      {readers.isPending && <p role="status">Завантаження…</p>}
      {readers.isError && <p role="alert">Не вдалося прочитати учасників. Оновіть сторінку.</p>}
      {formers.isError && <p role="alert">Не вдалося прочитати, хто читав архів раніше. Оновіть сторінку.</p>}
      {readers.data && <Readers graph={graph} readers={readers.data} formers={formers.data ?? undefined} me={userId} onChanged={refresh} />}
      <Invitations graph={graph} readers={readers.data} refresh={refresh} />
    </>
  )
}
