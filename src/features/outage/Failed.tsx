import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Hint } from './Hint'
import { again, useWatch } from './return'
import { words } from './words'

interface FailedProps {
  /** What is usually said here, when nothing better is known. */
  children: ReactNode
  /** The form still holds what was written. */
  kept?: boolean
}
/** Beside what could not be saved. Once the archive is back, the usual words ask to try again. */
export function Failed({ children, kept = false }: FailedProps) {
  const { outage, locked } = useWatch()
  const what = outage ?? (locked ? 'readonly' : undefined)
  if (!what) return <p role="alert">{children}</p>
  return (
    <div role="alert" className="unsaved">
      <p>
        {words[what].unsaved}
        {kept && ' Написане лишилося у формі.'}
      </p>
      {what === 'readonly' && <Hint trouble={what} />}
    </div>
  )
}
/** Without the network the browser holds the letter back and sends it later by itself. */
export function Sending() {
  const waits = useWatch().outage === 'offline'
  return (
    <p role="status">
      {waits ? 'Немає інтернету. Надішлеться саме, щойно він з’явиться, тож не закривайте сторінку.' : 'Надсилаю…'}
    </p>
  )
}
/** One part of a page that could not be read, while the rest of it stays. */
export function Unread({ failed, children = 'Завантаження…' }: { failed: boolean; children?: ReactNode }) {
  const cache = useQueryClient()
  const { outage, trying } = useWatch()
  if (!failed && !outage) return <p role="status">{children}</p>
  return (
    <div className="unsaved">
      <p role="alert">{outage ? words[outage].title : 'Цю частину не вдалося прочитати'}.</p>
      <button type="button" disabled={trying} onClick={() => void again(cache)}>
        {trying ? 'Перевіряю…' : 'Спробувати ще раз'}
      </button>
    </div>
  )
}
