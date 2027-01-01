import { useId, useState } from 'react'
import '../family-ui/door.css'
import { inSight } from '../family-ui/keyboard'

export const wrongEmail = 'Перевірте електронну пошту, наприклад name@example.com.'
export const buttonClasses = 'rounded-lg border border-line bg-white/10 px-4 py-2 font-semibold'
const inputClasses = 'w-full rounded-lg border border-line bg-white/10 px-3 py-2'

/** What is wrong, and at which field. */
export interface Fault {
  at: 'email' | 'password' | 'confirmation'
  text: string
}
/** One fault at a time. The cursor goes to it, and so does the page: a phone shows only a strip above its keyboard. */
export function useFault() {
  const [fault, setFault] = useState<Fault>()
  function blame(form: HTMLFormElement, at: Fault['at'], text: string) {
    setFault({ at, text })
    requestAnimationFrame(() => {
      const field = form.querySelector<HTMLElement>(`[name=${at}]`)
      field?.focus({ preventScroll: true })
      const part = field?.closest<HTMLElement>('.field')
      if (part) inSight(part)
    })
  }
  return { fault, blame, clear: () => { setFault(undefined) } }
}

interface FieldProps extends React.ComponentProps<'input'> {
  label: string
  name: Fault['at']
  fault: Fault | undefined
  /** Something beside the label. */
  aside?: React.ReactNode
}
/** The fault stands right under the line that is written in. */
export function Field({ label, name, fault, aside, ...rest }: FieldProps) {
  const id = useId()
  const wrong = fault?.at === name ? fault.text : ''
  return (
    <div className="field">
      <div className="label">
        <label htmlFor={id}>{label}</label>
        {aside}
      </div>
      <input className={inputClasses} id={id} name={name} aria-invalid={!!wrong} aria-describedby={wrong ? id + 'fault' : undefined} {...rest} />
      <p className="fault" id={id + 'fault'} role="alert">{wrong}</p>
    </div>
  )
}

export interface EmailProps {
  email: string
  setEmail: (email: string) => void
}
/** The address is written once, also when the password turns out to be forgotten. */
export function EmailField({ email, setEmail, fault }: EmailProps & { fault: Fault | undefined }) {
  return <Field label="Електронна пошта" name="email" fault={fault} type="email" autoComplete="email" value={email} onChange={({ target }) => { setEmail(target.value) }} />
}

/** Letters instead of dots, when somebody asks to see what they have written. */
export function useShown() {
  const [shown, show] = useState(false)
  const toggle = (
    <button className="peek" type="button" aria-pressed={shown} onClick={() => { show(!shown) }}>{shown ? 'Сховати пароль' : 'Показати пароль'}</button>
  )
  return { type: shown ? 'text' : 'password', toggle }
}
