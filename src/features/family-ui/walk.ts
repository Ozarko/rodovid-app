import type { KeyboardEvent, RefObject } from 'react'

/** The arrows walk from the field through the results and back. */
export function walk(event: KeyboardEvent<HTMLElement>, input: RefObject<HTMLInputElement | null>) {
  const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!by) return
  const stops = [input.current, ...event.currentTarget.querySelectorAll<HTMLElement>('.results button')]
  const next = stops[stops.indexOf(document.activeElement as HTMLInputElement) + by]
  event.preventDefault()
  next?.focus()
}
