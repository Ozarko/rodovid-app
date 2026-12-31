import { useEffect, useRef, useState } from 'react'
import { Act } from './Act'
import { kinHint, type Graph, type Node } from './graph'
import { useLife } from './lives'
import { useSection } from './page'

interface RelativeAnchorProps {
  graph: Graph
  pick: (id: string) => void
}
/** Whose relative it is. Another person takes the middle of the small tree. */
export function RelativeAnchor({ graph, pick }: RelativeAnchorProps) {
  const { open, button, edit, close } = useSection()
  if (!open)
    return (
      <Act ref={button} sign="edit" className="quiet" onClick={edit}>
        Це родич іншої людини
      </Act>
    )
  return (
    <Search
      graph={graph}
      close={close}
      pick={(id) => {
        pick(id)
        close()
      }}
    />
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
