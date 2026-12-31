import { useIsMutating } from '@tanstack/react-query'
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Act } from './Act'
import { useGraph } from './data'
import { focus, heart, type Graph, type Node } from './graph'
import { TreeSelection } from './member'
import { outcomes } from './page'
import { RelativeAnchor } from './RelativeAnchor'
import { RelativeForm } from './RelativeForm'
import type { Sent } from './send'
import './relative.css'

interface RelativeProps {
  person: string | undefined
  close: () => void
}
/** Adds a person next to someone who is already in the tree. */
export function Relative({ person, close }: RelativeProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const busy = useIsMutating() > 0
  // The dialog opens before the form inside looks for its first field.
  useLayoutEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="newcomer"
      aria-labelledby="newcomer-title"
      onCancel={(event) => {
        if (busy) event.preventDefault()
      }}
      onClose={close}
    >
      <h2 id="newcomer-title">Додати родича</h2>
      <Start person={person} leave={() => dialog.current?.close()} />
    </dialog>
  )
}
interface StartProps {
  person: string | undefined
  leave: () => void
}
function Start({ person, leave }: StartProps) {
  const { data: graph, isError } = useGraph()
  if (graph) return <Begin graph={graph} person={person} leave={leave} />
  return (
    <Notice leave={leave}>
      {isError ? <p role="alert">Дерево недоступне. Спробуйте пізніше.</p> : <p role="status">Завантаження…</p>}
    </Notice>
  )
}
function Begin({ graph, person, leave }: StartProps & { graph: Graph }) {
  const chosen = useContext(TreeSelection)?.[0] ?? null
  // Without a choice the tree shows its best connected person, and so does the dialog.
  const start = focus(graph, person ?? chosen) ?? heart(graph)
  if (start) return <Steps graph={graph} start={start} leave={leave} />
  return (
    <Notice leave={leave}>
      <p>У дереві ще немає людей, тому немає до кого додати родича.</p>
    </Notice>
  )
}
function Notice({ children, leave }: { children: ReactNode; leave: () => void }) {
  return (
    <>
      {children}
      <div className="actions">
        <Act sign="cancel" onClick={leave}>
          Закрити
        </Act>
      </div>
    </>
  )
}
function Steps({ graph, start, leave }: { graph: Graph; start: Node; leave: () => void }) {
  const [first] = useState(start)
  const [id, pick] = useState(first.id)
  const [label, choose] = useState<string>()
  const [sent, tell] = useState<Sent>()
  const person = graph.get(id) ?? first
  if (sent)
    return (
      <Outcome
        sent={sent}
        leave={leave}
        again={() => {
          choose(undefined)
          tell(undefined)
        }}
      />
    )
  return (
    <>
      <RelativeAnchor graph={graph} person={person} pick={pick} label={label} />
      <RelativeForm
        {...{ graph, person, label, choose }}
        close={(outcome) => {
          if (outcome) tell(outcome)
          else leave()
        }}
      />
    </>
  )
}
function Outcome({ sent, again, leave }: { sent: Sent; again: () => void; leave: () => void }) {
  const words = useRef<HTMLParagraphElement>(null)
  // The form is gone together with its button, so the keyboard moves to the words that replace it.
  useEffect(() => {
    words.current?.focus()
  }, [])
  return (
    <>
      <p ref={words} className="told" tabIndex={-1}>
        {outcomes[sent]}
      </p>
      <div className="actions">
        <Act sign="add" onClick={again}>
          Додати ще
        </Act>
        <Act sign="cancel" onClick={leave}>
          Закрити
        </Act>
      </div>
    </>
  )
}
