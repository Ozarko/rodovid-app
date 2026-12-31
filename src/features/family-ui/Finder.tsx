import { useEffect, useRef, useState } from 'react'
import { Act } from './Act'
import { kinHint, type Graph, type Node } from './graph'
import { useLife } from './lives'

const most = 12
/** Words in any order: some people write the surname first, and some last. */
function found(people: Node[], term: string) {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return people.filter(({ display_name }) => {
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
interface FinderProps {
  graph: Graph
  /** Everyone who may be found. */
  people: Node[]
  /** The likely answers. They are shown before anything is typed. */
  near?: Node[]
  pick: (id: string) => void
  close: () => void
}
/** Finds one person of the tree by a name. */
export function Finder({ graph, people, near = [], pick, close }: FinderProps) {
  const [term, search] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const all = found(people, term)
  useEffect(() => {
    input.current?.focus()
  }, [])
  return (
    <search
      className="search"
      onKeyDown={(event) => {
        // Enter in the search must not send the form around it.
        if (event.key === 'Enter' && event.target === input.current) event.preventDefault()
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
      <p aria-live="polite">{countInWords(term, all.length)}</p>
      <Results graph={graph} people={term.trim() ? all.slice(0, most) : near} pick={pick} />
      <Act sign="cancel" className="quiet" onClick={close}>
        Не змінювати
      </Act>
    </search>
  )
}
