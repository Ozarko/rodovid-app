import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { ownName, sought, type Occasion, type Part } from './occasions'
import { walk } from './walk'
import './happened.css'

interface HappenedProps {
  parts: Part[]
  value: Occasion | undefined
  pick: (one: Occasion) => void
}
function Results({ parts, own, value, pick }: HappenedProps & { own: Occasion | undefined }) {
  return (
    <div className="results">
      {parts.map(({ name, all }) => (
        <section key={name} aria-label={name}>
          <h3>{name}</h3>
          {all.map((one) => (
            <button
              key={one.label}
              type="button"
              aria-current={one.label === value?.label || undefined}
              onClick={() => {
                pick(one)
              }}
            >
              {one.label}
            </button>
          ))}
        </section>
      ))}
      {own && (
        <section>
          {!parts.length && <p role="status">У списку такого немає, але назва може бути своя.</p>}
          <button
            type="button"
            onClick={() => {
              pick(own)
            }}
          >
            Назвати «{own.label}»
          </button>
        </section>
      )}
    </div>
  )
}
/** What is typed, and whether the list is open. While nothing is being typed the field tells what was chosen. */
function useSearch(value: Occasion | undefined) {
  const input = useRef<HTMLInputElement>(null)
  const [term, search] = useState<string>()
  const [open, show] = useState(false)
  return {
    ...{ input, term, open, shown: open || !value },
    type: (words: string) => {
      search(words)
      show(true)
    },
    reveal: () => {
      show(true)
    },
    /** Whoever has chosen nothing yet keeps the words they typed. */
    leave: () => {
      show(false)
      if (value) search(undefined)
    },
    settle: () => {
      search(undefined)
      show(false)
      input.current?.focus()
    },
  }
}
const Arrow = () => (
  <svg aria-hidden width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3">
    <path d="M2 4.2l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
/** What happened is looked for by any word, chosen from the list, or named in one's own words. */
export function Happened({ parts, value, pick }: HappenedProps) {
  const id = useId()
  const { input, term, open, shown, type, reveal, leave, settle } = useSearch(value)
  const typed = term ?? ''
  const found = sought(parts, typed)
  const own = ownName(parts, typed)
  const choose = (one: Occasion) => {
    pick(one)
    settle()
  }
  const keys: Record<string, (event: KeyboardEvent<HTMLElement>) => void> = {
    // The first Escape leaves the search, and only the next one the whole sheet.
    Escape: (event) => {
      if (!typed && !(value && open)) return
      event.preventDefault()
      settle()
    },
    Enter: (event) => {
      const first = found[0]?.all[0] ?? own
      if (event.target !== input.current || !typed.trim() || !first) return
      event.preventDefault()
      choose(first)
    },
  }
  return (
    <search
      className="happened"
      data-typed={typed ? true : undefined}
      onKeyDown={(event) => {
        keys[event.key]?.(event)
        if (shown) walk(event, input)
        else if (event.key === 'ArrowDown') reveal()
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) leave()
      }}
    >
      <label htmlFor={id}>Що сталося?</label>
      <input
        ref={input}
        id={id}
        type="text"
        autoComplete="off"
        maxLength={100}
        placeholder="Шукайте або виберіть зі списку"
        value={term ?? value?.label ?? ''}
        onClick={({ currentTarget }) => {
          if (!open) currentTarget.select()
          reveal()
        }}
        onChange={({ target }) => {
          type(target.value)
        }}
      />
      <Arrow />
      {shown && <Results {...{ parts: found, own, value }} pick={choose} />}
    </search>
  )
}
