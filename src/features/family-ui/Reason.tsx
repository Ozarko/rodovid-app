import { useId, useState, type ReactNode } from 'react'
import './reason.css'

/** A small "i" with the reason beside it. It opens by hand, by touch and from the keyboard, and Escape closes it. */
export function Reason({ ask, children }: { ask: string; children: ReactNode }) {
  const [open, show] = useState(false)
  const id = useId()
  return (
    <span
      className="reason"
      onPointerEnter={({ pointerType }) => {
        if (pointerType === 'mouse') show(true)
      }}
      onPointerLeave={({ pointerType }) => {
        if (pointerType === 'mouse') show(false)
      }}
    >
      <button
        type="button"
        aria-label={ask}
        aria-expanded={open}
        aria-controls={id}
        onClick={({ nativeEvent }) => {
          // A mouse has already opened it by coming here.
          show((nativeEvent as PointerEvent).pointerType === 'mouse' || !open)
        }}
        onBlur={() => {
          show(false)
        }}
        onKeyDown={({ key }) => {
          if (key === 'Escape') show(false)
        }}
      >
        <i aria-hidden>i</i>
      </button>
      <span id={id} role="status">
        {open && <span>{children}</span>}
      </span>
    </span>
  )
}
