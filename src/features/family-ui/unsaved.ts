import { useBlocker } from '@tanstack/react-router'
import { useRef } from 'react'

/** Words that are written but not sent do not vanish with a stray touch on the menu. */
export function useUnsaved() {
  const written = useRef(false)
  useBlocker({
    shouldBlockFn: () => written.current && !window.confirm('Ви ще не зберегли написане. Піти зі сторінки без нього?'),
    enableBeforeUnload: () => written.current,
  })
  return () => {
    written.current = true
  }
}
