import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { Graph, Node } from './graph'
import type { useRecord } from './record'
import type { Sent } from './send'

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
/** One part of a page that opens for editing. When it closes, the keyboard returns to its button. */
export function useSection() {
  const [open, set] = useState(false)
  const [sent, tell] = useState<Sent>()
  const button = useRef<HTMLButtonElement>(null)
  const was = useRef(false)
  useEffect(() => {
    if (was.current && !open) button.current?.focus({ preventScroll: true })
    was.current = open
  }, [open])
  return {
    ...{ open, sent, button },
    edit: () => {
      tell(undefined)
      set(true)
    },
    close: (outcome?: Sent) => {
      tell(outcome)
      set(false)
    },
  }
}
export const outcomes: Record<Sent, string> = {
  saved: 'Збережено.',
  sent: 'Надіслано. Зміну побачать усі, щойно адміністратор її перевірить.',
}
