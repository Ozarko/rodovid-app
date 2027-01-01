import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import './menu.css'

interface MenuProps<K extends string> {
  label: string
  options: { key: K; label: string; sign?: ReactNode }[]
  value: K
  pick: (key: K) => void
}
/** The arrows walk in a ring, and open the list when it is closed. */
function step(event: KeyboardEvent, all: HTMLElement[]) {
  const at = all.indexOf(document.activeElement as HTMLElement)
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key]
  if (to === undefined) return false
  all[(to + all.length) % all.length]?.focus()
  return true
}
const Arrow = () => (
  <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M2 4.2l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
function Options<K extends string>({ label, options, value, pick }: MenuProps<K>) {
  return (
    <div className="options" role="menu" aria-label={label}>
      {options.map(({ key, label: name, sign }) => (
        <button
          key={key}
          type="button"
          role="menuitemradio"
          aria-checked={key === value}
          tabIndex={-1}
          onClick={() => {
            pick(key)
          }}
        >
          {sign}
          <span>{name}</span>
        </button>
      ))}
    </div>
  )
}
/** One of a few. It opens on the same paper, in place of the square list of the browser. */
export function Menu<K extends string>({ label, options, value, pick }: MenuProps<K>) {
  const [open, show] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>('[role=menuitemradio]') ?? [])]
  useEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus({ preventScroll: true })
  }, [open])
  const close = () => {
    show(false)
    button.current?.focus({ preventScroll: true })
  }
  const press = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) close()
    else if (!open && event.key.startsWith('Arrow')) show(true)
    else if (!open || !step(event, items())) return
    event.preventDefault()
  }
  const chosen = options.find(({ key }) => key === value)
  return (
    <div
      ref={root}
      className="menu"
      role="presentation"
      onKeyDown={press}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) show(false)
      }}
    >
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${chosen?.label ?? ''}`}
        onClick={() => {
          show(!open)
        }}
      >
        {chosen?.sign}
        <span>{chosen?.label}</span>
        <Arrow />
      </button>
      {open && (
        <Options
          {...{ label, options, value }}
          pick={(key) => {
            pick(key)
            close()
          }}
        />
      )}
    </div>
  )
}
