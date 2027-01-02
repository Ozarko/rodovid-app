import { useEffect, useRef, useState } from 'react'
import { Act } from './Act'
import { kinHint, type Graph, type Node } from './graph'
import { useLife } from './lives'
import { called, found } from './search'

const most = 12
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
            {called(graph, one)}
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
  const all = found(graph, people, term)
  useEffect(() => {
    input.current?.focus()
  }, [])
  return (
    <search
      className="search"
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === input.current) {
          // Enter must not send the form around the search. It takes the name only when there is no other.
          event.preventDefault()
          if (all.length === 1 && all[0]) pick(all[0].id)
        }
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
        Скасувати
      </Act>
    </search>
  )
}
