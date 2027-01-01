import { useDeferredValue, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { Act } from './Act'
import { count } from './books'
import { kinHint, type Graph, type Node } from './graph'
import { useLife } from './lives'
import { found } from './search'

const most = 40
interface LookupProps {
  graph: Graph
  current: Node | undefined
  pick: (id: string) => void
}
function heading(term: string, all: number) {
  if (!term) return 'Напишіть ім’я або прізвище.'
  if (!all) return 'Нікого не знайдено. Спробуйте коротше або інше написання.'
  const said = `Знайдено ${count(all, ['людину', 'людини', 'людей'])}`
  return all > most ? `${said}. Тут перші ${String(most)}, допишіть ім’я.` : `${said}.`
}
function Matches({ graph, people, term, pick }: Omit<LookupProps, 'current'> & { people: Node[]; term: string }) {
  const life = useLife()
  return (
    <div className="results">
      <p role="status">{heading(term, people.length)}</p>
      {people.slice(0, most).map((one) => (
        <button
          key={one.id}
          type="button"
          onClick={() => {
            pick(one.id)
          }}
        >
          {one.display_name}
          <small>{[life(one.id).years, kinHint(graph, one)].filter(Boolean).join('. ')}</small>
        </button>
      ))}
    </div>
  )
}
const Clear = ({ act }: { act: () => void }) => (
  <Act sign="cancel" className="clear" aria-label="Очистити пошук" onClick={act} />
)
/** The arrows walk from the field through the names and back. */
function walk(event: KeyboardEvent<HTMLElement>, input: RefObject<HTMLInputElement | null>) {
  const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!by) return
  const stops = [input.current, ...event.currentTarget.querySelectorAll<HTMLElement>('.results button')]
  const next = stops[stops.indexOf(document.activeElement as HTMLInputElement) + by]
  event.preventDefault()
  next?.focus()
}
/** Finds a person on the tree. Enter takes the first name, Escape puts the search away. */
export function Lookup({ graph, current, pick }: LookupProps) {
  const [term, search] = useState('')
  const [open, show] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const sought = useDeferredValue(term.trim())
  const people = useMemo(() => found([...graph.values()], sought), [graph, sought])
  const choose = (id: string) => {
    search('')
    show(false)
    pick(id)
  }
  const reveal = () => {
    show(true)
  }
  const press = (event: KeyboardEvent<HTMLElement>) => {
    walk(event, input)
    if (event.key === 'Escape') {
      input.current?.focus()
      show(false)
      search('')
    }
    if (event.key !== 'Enter' || event.target !== input.current) return
    // What is on the screen may be a letter behind what is typed.
    const [first] = found([...graph.values()], term)
    if (first) choose(first.id)
  }
  return (
    <search
      className="lookup"
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) show(false)
      }}
      onKeyDown={press}
    >
      <input
        ref={input}
        type="search"
        autoComplete="off"
        placeholder="Знайти людину"
        aria-label="Знайти людину"
        value={term}
        onFocus={reveal}
        onClick={reveal}
        onChange={({ target }) => {
          search(target.value)
          show(true)
        }}
      />
      {term && (
        <Clear
          act={() => {
            search('')
            input.current?.focus()
          }}
        />
      )}
      {(open || !current) && <Matches graph={graph} people={people} term={sought} pick={choose} />}
    </search>
  )
}
