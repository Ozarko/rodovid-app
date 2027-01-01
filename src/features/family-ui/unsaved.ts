import { useBlocker } from '@tanstack/react-router'
import { useEffect, useEffectEvent, type RefObject } from 'react'
import { doubt } from './question'

const written = 'form[data-written]'
/** Marks a form that holds words nobody has sent yet. */
export function write({ currentTarget }: { currentTarget: HTMLFormElement }) {
  currentTarget.dataset.written = ''
}
/** Asks before a form is closed in passing. The cancel button says it plainly and asks nothing. */
export async function forsake(part: Element | null) {
  const unsent = part?.matches(written) ? part : part?.querySelector(written)
  return !unsent || doubt('Ви ще не зберегли написане. Закрити без нього?', 'Закрити без нього')
}
/** Escape leaves a form on the page. A search inside takes the first one, and in a dialog it belongs to the dialog. */
export function useEscape(form: RefObject<HTMLFormElement | null>, leave: () => void) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
    const inside = event.target instanceof Node && form.current?.contains(event.target)
    if (!inside || form.current?.closest('dialog')) return
    event.preventDefault()
    leave()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      press(event)
    }
    document.addEventListener('keydown', listen)
    return () => {
      document.removeEventListener('keydown', listen)
    }
  }, [])
}
/** Words that are written but not sent do not vanish with a stray touch on the menu. */
export function useUnsaved(form: RefObject<HTMLFormElement | null>) {
  const unsent = () => form.current?.matches(written) ?? false
  useBlocker({
    shouldBlockFn: async () =>
      unsent() && !(await doubt('Ви ще не зберегли написане. Піти зі сторінки без нього?', 'Піти без нього')),
    enableBeforeUnload: unsent,
  })
}
