import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Act, Sign } from './Act'
import { other, ownName, recorded, sought, type Occasion, type Part } from './occasions'
import { walk } from './walk'
import './happened.css'

interface HappenedProps {
  /** What can still be told, and everything that ever could. */
  parts: Part[]
  all: Part[]
  value: Occasion | undefined
  pick: (one: Occasion) => void
  open: boolean
  show: (open: boolean) => void
  /** Closes the whole sheet. */
  leave: () => void
}
type ResultsProps = Pick<HappenedProps, 'parts' | 'all' | 'value' | 'pick'> & { typed: string }
/** An event of any other name is always in sight: above the whole list, and after what was found. */
function Other({ name, pick }: { name: string; pick: HappenedProps['pick'] }) {
  return (
    <button
      type="button"
      className="other"
      onClick={() => {
        pick(other(name))
      }}
    >
      <Sign sign="add" />
      <strong>Інша подія</strong>
      <span>{name ? `Назвати «${name}»` : 'зі своєю назвою'}</span>
    </button>
  )
}
function Results({ parts, all, value, pick, typed }: ResultsProps) {
  const found = sought(parts, typed)
  const told = recorded(all, parts, typed)
  const any = <Other name={ownName(parts, typed)} pick={pick} />
  return (
    <div className="results">
      {!typed && any}
      <div className="parts">
        {found.map(({ name, all }) => (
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
      </div>
      <p role="status">
        {told.length > 0
          ? `Уже записано: ${told.join(', ')}. Змінити запис можна олівцем біля події.`
          : !found.length && 'У списку такого немає. Додайте як іншу подію, назву можна буде змінити.'}
      </p>
      {typed && any}
    </div>
  )
}
const Arrow = () => (
  <svg aria-hidden width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3">
    <path d="M2 4.2l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
/** The way out: back to what was chosen before, or out of the sheet. */
function Foot({ value, keep, leave }: Pick<HappenedProps, 'value' | 'leave'> & { keep: () => void }) {
  return (
    <div className="foot">
      <div className="actions">
        <Act sign={value ? 'back' : 'cancel'} onClick={value ? keep : leave}>
          {value ? `Лишити «${value.title ?? value.label}»` : 'Скасувати'}
        </Act>
      </div>
    </div>
  )
}
/** What the field says: the words being typed, or else what was chosen. */
function useSearch({ parts, value, open, show, pick }: HappenedProps) {
  const input = useRef<HTMLInputElement>(null)
  const [term, search] = useState<string>()
  const typed = (term ?? '').trim()
  const choose = (one: Occasion) => {
    search(undefined)
    pick(one)
  }
  /** Back to what was chosen before. */
  const keep = () => {
    search(undefined)
    if (value) show(false)
  }
  const keys: Record<string, (event: KeyboardEvent<HTMLElement>) => void> = {
    // The first Escape leaves the search, and only the next one the whole sheet.
    Escape: (event) => {
      if (!open || (!typed && !value)) return
      event.preventDefault()
      keep()
    },
    Enter: (event) => {
      if (event.target !== input.current) return
      event.preventDefault()
      if (open && typed) choose(sought(parts, typed)[0]?.all[0] ?? other(ownName(parts, typed)))
      else show(true)
    },
  }
  const press = (event: KeyboardEvent<HTMLElement>) => {
    keys[event.key]?.(event)
    if (open) walk(event, input)
    else if (event.key === 'ArrowDown') show(true)
  }
  return { input, term, typed, search, choose, keep, press }
}
/** What happened is looked for by any word, chosen from the list, or named in one's own words. */
export function Happened(props: HappenedProps) {
  const { parts, all, value, open, show, leave } = props
  const id = useId()
  const { input, term, typed, search, choose, keep, press } = useSearch(props)
  return (
    <search className="happened" data-typed={typed ? true : undefined} onKeyDown={press}>
      <label htmlFor={id}>Що сталося?</label>
      <input
        ref={input}
        id={id}
        type="text"
        autoComplete="off"
        maxLength={100}
        placeholder="Почніть писати, наприклад «школа»"
        aria-describedby={`${id}-help`}
        value={term ?? value?.label ?? ''}
        onClick={({ currentTarget }) => {
          if (!open) currentTarget.select()
          show(true)
        }}
        onChange={({ target }) => {
          search(target.value)
          show(true)
        }}
      />
      <Arrow />
      <small id={`${id}-help`}>Виберіть подію зі списку або назвіть свою.</small>
      {open && <Results {...{ parts, all, value, typed }} pick={choose} />}
      {open && <Foot {...{ value, keep, leave }} />}
    </search>
  )
}
