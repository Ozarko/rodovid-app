import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Graph, Node } from './graph'
import { useMember } from './member'
import type { useRecord } from './record'
import type { Sent } from './send'
import { compare } from './shared-reads'

/** A date field that nobody could read. */
export const unread = 'Дату не вдалося прочитати. Напишіть, наприклад, «22 серпня 1993», «1890» або «близько 1890».'

export interface Page {
  graph: Graph
  person: Node
  record: NonNullable<ReturnType<typeof useRecord>['data']>
}
/** The person whose story is open. Outside of a story nothing can be edited. */
export const PageContext = createContext<Page | null>(null)
export function usePage() {
  const page = useContext(PageContext)
  if (!page) throw new Error('Story required')
  return page
}
/** The village of every record that names a house, so its number can lead there. */
export const Doors = createContext<Map<string, string>>(new Map())
const parts = '.passage > div, .identity > div, [data-divide]'
/** The part grows or shrinks to its new height, and everything below it moves along. */
function unfold(part: HTMLElement, before: number) {
  const after = part.offsetHeight
  if (before === after || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  part.animate(
    [before, after].map((height) => ({ height: `${String(height)}px`, overflowY: 'clip' })),
    { duration: 420, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
  )
}
/** A long form pushes its own part out of sight, so after it closes the reader is led back to where they wrote. */
function bringBack(part: HTMLElement) {
  const { top } = part.getBoundingClientRect()
  if (top < 0 || top > innerHeight - 120) part.scrollIntoView({ block: 'start' })
}
/** One part of a page that opens for editing. When it closes, the keyboard returns to its button. */
export function useSection() {
  const { userId } = useMember()
  const cache = useQueryClient()
  const [open, set] = useState(false)
  const [sent, tell] = useState<Sent>()
  const button = useRef<HTMLButtonElement>(null)
  const was = useRef(false)
  const part = useRef<HTMLElement>(null)
  const tall = useRef(0)
  useEffect(() => {
    if (was.current && !open) button.current?.focus({ preventScroll: true })
    was.current = open
  }, [open])
  useLayoutEffect(() => {
    if (!tall.current || !part.current) return
    if (!open) bringBack(part.current)
    unfold(part.current, tall.current)
  }, [open])
  return {
    ...{ open, sent, button },
    edit: (event?: { currentTarget: Element }) => {
      part.current = event?.currentTarget.closest<HTMLElement>(parts) ?? null
      tell(undefined)
      void compare(cache, userId).then(() => {
        tall.current = part.current?.offsetHeight ?? 0
        set(true)
      })
    },
    close: (outcome?: Sent) => {
      tall.current = part.current?.offsetHeight ?? 0
      tell(outcome)
      set(false)
    },
  }
}
export const outcomes: Record<Sent, string> = {
  sent: 'Запропоновано. Зміна стоїть поруч і чекає схвалення.',
}
