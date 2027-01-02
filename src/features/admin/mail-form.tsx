import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'
import { Act } from '../family-ui/Act'
import { Field } from '../family-ui/Field'
import { Choice } from '../family-ui/Choice'
import { inSight } from '../family-ui/keyboard'
import { sendInvite, type GuestRole } from './admin-api'
import { AskAdmin } from './AskAdmin'

const roles = [
  { key: 'viewer', label: 'Звичайним користувачем: переглядає дерево й пропонує зміни' },
  { key: 'admin', label: 'Адміністратором: схвалює зміни, запрошує й керує доступом' },
]

interface MailFormProps {
  person: string
  name: string
  role: GuestRole
  cast: (role: GuestRole) => void
  sent: (email: string) => void
  /** The other way out of the form. */
  children: ReactNode
}
/** One address, and the letter is on its way. */
export function MailForm({ person, name, role, cast, sent, children }: MailFormProps) {
  const [wrong, setWrong] = useState<string>()
  /** The address an administrator is about to be invited to. Any change in the form takes the question back. */
  const [asked, ask] = useState<string>()
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const field = form.current?.querySelector('input')
    if (!wrong || !field) return
    field.focus({ preventScroll: true })
    inSight(field.closest<HTMLElement>('.field') ?? field)
  }, [wrong])
  const letter = useMutation({
    mutationFn: (email: string) => sendInvite(person, email, role),
    onSettled: () => { ask(undefined) },
    onSuccess: (remark, email) => {
      if (remark) setWrong(remark)
      else sent(email)
    },
    onError: () => {
      setWrong('Не вдалося з’єднатися. Перевірте інтернет і спробуйте ще раз.')
    },
  })
  return (
    <form
      ref={form}
      noValidate
      onInput={() => { ask(undefined) }}
      onSubmit={(event) => {
        event.preventDefault()
        const email = z.email().safeParse(z.string().parse(new FormData(event.currentTarget).get('email')).trim())
        setWrong(email.success ? undefined : 'Перевірте електронну пошту, наприклад name@example.com.')
        if (!email.success) return
        if (role === 'admin' && asked !== email.data) ask(email.data)
        else letter.mutate(email.data)
      }}
    >
      <Choice name="role" legend="Ким запросити" options={roles} value={role} pick={(key) => { cast(key === 'admin' ? 'admin' : 'viewer') }} />
      <Field name="email" label="Електронна пошта" type="email" most={254} wrong={wrong} hint="Сюди прийде лист із запрошенням." />
      {asked ? <AskAdmin name={name} email={asked} busy={letter.isPending} back={() => { ask(undefined) }} /> : <div className="actions">
        <Act sign="save" type="submit" disabled={letter.isPending}>{letter.isPending ? 'Надсилаю…' : 'Надіслати запрошення'}</Act>
        {children}
      </div>}
    </form>
  )
}
