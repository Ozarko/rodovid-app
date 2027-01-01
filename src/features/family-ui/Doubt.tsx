import { useEffect, useId, useRef } from 'react'
import { Act } from './Act'
import { useDoubt } from './question'
import { Hem } from './Hem'

/** The one question of the workspace, on the same paper as everything else. Escape means to stay. */
export function Doubt() {
  const question = useDoubt()
  return question ? <Sheet key={question.words} {...question} /> : null
}
function Sheet({ words, go, answer }: NonNullable<ReturnType<typeof useDoubt>>) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    dialog.current?.showModal()
    dialog.current?.querySelector<HTMLElement>('[type=submit]')?.focus()
  }, [])
  const close = (word: string) => () => dialog.current?.close(word)
  return (
    <dialog
      ref={dialog}
      className="doubt"
      aria-labelledby={id}
      onClose={({ currentTarget }) => {
        answer(currentTarget.returnValue === 'go')
      }}
    >
      <Hem />
      <div className="sheet">
        <p id={id} className="ask">
          {words}
        </p>
        <div className="actions">
          <Act sign="edit" type="submit" onClick={close('stay')}>
            Писати далі
          </Act>
          <Act sign="cancel" onClick={close('go')}>
            {go}
          </Act>
        </div>
      </div>
    </dialog>
  )
}
