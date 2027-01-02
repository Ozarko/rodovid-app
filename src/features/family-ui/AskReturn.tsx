import { Act } from './Act'
import { inSight } from './keyboard'

/** The question is seen whole, and a hasty Enter says no. */
const toFocus = (button: HTMLButtonElement | null) => {
  if (!button) return
  button.focus({ preventScroll: true })
  inSight(button.closest<HTMLElement>('.recall') ?? button)
}
interface AskReturnProps {
  name: string
  twin: string | undefined
  busy: boolean
  yes: () => void
  back: () => void
}
/** One touch used to bring a record back, and a double came back by accident. */
export function AskReturn({ name, twin, busy, yes, back }: AskReturnProps) {
  return (
    <div className="recall" role="group" aria-label={`Повернути: ${name}`}>
      <p>
        <strong>Повернути «{name}» у дерево?</strong>
      </p>
      <p>{twin ? `У родині стане двоє з таким ім'ям: ще є ${twin}.` : 'Запис знову побачать рідні.'}</p>
      <div className="actions">
        <Act key="yes" sign="add" disabled={busy} onClick={yes}>
          {busy ? 'Повертаю…' : 'Так, повернути'}
        </Act>
        <Act key="no" ref={toFocus} sign="cancel" className="quiet" disabled={busy} onClick={back}>
          Скасувати
        </Act>
      </div>
    </div>
  )
}
