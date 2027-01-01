import { useIsMutating } from '@tanstack/react-query'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Act } from './Act'
import { Hem } from './Hem'
import { forsake } from './unsaved'
import './relative.css'

interface OverlayProps {
  title: string
  /** One column of words needs less room than a tree beside a form. */
  slim?: boolean
  close: () => void
  children: (leave: () => void) => ReactNode
}
/** A sheet over the page where something new is told. What is written there never gets lost by a slip. */
export function Overlay({ title, slim, close, children }: OverlayProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const name = useId()
  const busy = useIsMutating() > 0
  const retreat = () => {
    if (busy) return
    void forsake(dialog.current).then((yes) => {
      if (yes) dialog.current?.close()
    })
  }
  // The dialog opens before the form inside looks for its first field.
  useLayoutEffect(() => {
    dialog.current?.showModal()
    heading.current?.focus()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={slim ? 'newcomer slim' : 'newcomer'}
      aria-labelledby={name}
      onCancel={(event) => {
        event.preventDefault()
        retreat()
      }}
      onClose={close}
    >
      <Hem />
      <Act sign="cancel" className="bare leave" aria-label="Закрити" title="Закрити" disabled={busy} onClick={retreat} />
      <div className="sheet">
        <h2 ref={heading} id={name} tabIndex={-1}>
          {title}
        </h2>
        {children(() => dialog.current?.close())}
      </div>
    </dialog>
  )
}
