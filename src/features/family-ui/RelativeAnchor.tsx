import { useEffect, useRef, useState } from 'react'
import { Act } from './Act'
import { Face } from './Face'
import { kinHint, type Graph, type Node } from './graph'
import { useLife } from './lives'
import { useSection } from './page'

interface RelativeAnchorProps {
  graph: Graph
  person: Node
  pick: (id: string) => void
  /** What the new person will be to this one, once it is known. */
  label: string | undefined
}
/** Whose relative it is: a thread leads from a known face to a place that is still empty. */
export function RelativeAnchor({ graph, person, pick, label }: RelativeAnchorProps) {
  const { years, past, photo } = useLife()(person.id)
  const { open, button, edit, close } = useSection()
  return (
    <div className="whose">
      <h3>Чий це родич?</h3>
      <div className="tied">
        <Face id={person.id} photo={photo} past={past} />
        <svg aria-hidden className="thread" viewBox="0 0 120 40" preserveAspectRatio="none" fill="none">
          <path d="M0 20C20 4 40 4 60 20s40 16 60 0" />
          <path d="M0 20c20 14 40 14 60 0s40-14 60 0" />
        </svg>
        <svg aria-hidden className="place" viewBox="0 0 72 72" fill="none">
          <circle cx="36" cy="36" r="34" />
          <path d="M36 26v20M26 36h20" />
        </svg>
        <p>
          <strong>{person.display_name}</strong>
          {years && <small>{years}</small>}
        </p>
        <p aria-hidden>{label ?? 'Нова людина'}</p>
      </div>
      {open ? (
        <Search
          graph={graph}
          close={close}
          pick={(id) => {
            pick(id)
            close()
          }}
        />
      ) : (
        <Act ref={button} sign="edit" className="quiet" onClick={edit}>
          Вибрати іншу людину
        </Act>
      )}
    </div>
  )
}
const most = 12
/** Words in any order: some people write the surname first, and some last. */
function found(graph: Graph, term: string) {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return [...graph.values()].filter(({ display_name }) => {
    const name = display_name.toLowerCase()
    return words.every((word) => name.includes(word))
  })
}
function countInWords(term: string, all: number) {
  if (!term.trim()) return 'Почніть писати прізвище або ім’я.'
  if (!all) return 'Нікого не знайдено.'
  return all > most ? `Знайдено ${String(all)}. Тут перші ${String(most)}, допишіть ім’я.` : `Знайдено ${String(all)}.`
}
function Results({ graph, people, pick }: { graph: Graph; people: Node[]; pick: (id: string) => void }) {
  const life = useLife()
  return (
    <ul>
      {people.map((one) => (
        <li key={one.id}>
          <button
            type="button"
            onClick={() => {
              pick(one.id)
            }}
          >
            {one.display_name}
            <small>{[life(one.id).years, kinHint(graph, one)].filter(Boolean).join('. ')}</small>
          </button>
        </li>
      ))}
    </ul>
  )
}
function Search({ graph, pick, close }: { graph: Graph; pick: (id: string) => void; close: () => void }) {
  const [term, search] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const people = found(graph, term)
  useEffect(() => {
    input.current?.focus()
  }, [])
  return (
    <search
      className="search"
      onKeyDown={(event) => {
        // The first Escape leaves the search, the next one leaves the dialog.
        if (event.key !== 'Escape') return
        event.preventDefault()
        close()
      }}
    >
      <label className="field">
        <span>Знайти людину</span>
        <input
          ref={input}
          type="search"
          value={term}
          onChange={(event) => {
            search(event.target.value)
          }}
        />
      </label>
      <p aria-live="polite">{countInWords(term, people.length)}</p>
      <Results graph={graph} people={people.slice(0, most)} pick={pick} />
      <Act sign="cancel" className="quiet" onClick={close}>
        Не змінювати
      </Act>
    </search>
  )
}
