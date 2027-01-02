import { Act } from '../family-ui/Act'
import { inSight } from '../family-ui/keyboard'

/** The question is seen whole, and a hasty Enter says no. */
const toFocus = (button: HTMLButtonElement | null) => {
  if (!button) return
  button.focus({ preventScroll: true })
  inSight(button.closest<HTMLElement>('.changes') ?? button)
}
interface AskAdminProps {
  name: string
  email: string
  busy: boolean
  /** Without it the button sends the form it stands in. */
  yes?: () => void
  back: () => void
}
/** What an administrator sees and does is said once more before the letter goes. */
export function AskAdmin({ name, email, busy, yes, back }: AskAdminProps) {
  return (
    <div className="changes" role="group" aria-label="Запросити адміністратором">
      <p><strong>Запросити людину «{name}» адміністратором?</strong></p>
      <p>Вона бачитиме все, що й ви: також записи, закриті для рідних, і пошту учасників.</p>
      <p>Вона зможе змінювати дерево без схвалення, схвалювати зміни інших, запрошувати, змінювати ролі й забирати доступ, зокрема у вас.</p>
      <p>Лист піде на {email}. Перевірте адресу: права отримає той, хто його відкриє.</p>
      <div className="actions">
        <Act key="yes" sign="save" type={yes ? 'button' : 'submit'} disabled={busy} onClick={yes}>{busy ? 'Надсилаю…' : 'Так, запросити адміністратором'}</Act>
        <Act key="no" ref={toFocus} sign="cancel" className="quiet" disabled={busy} onClick={back}>Скасувати</Act>
      </div>
    </div>
  )
}
