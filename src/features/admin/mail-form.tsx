import { useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'
import { Act } from '../family-ui/Act'
import { Field } from '../family-ui/Field'
import { sendInvite } from './admin-api'

interface MailFormProps {
  person: string
  sent: (email: string) => void
  /** The other way out of the form. */
  children: ReactNode
}
/** One address, and the letter is on its way. */
export function MailForm({ person, sent, children }: MailFormProps) {
  const [wrong, setWrong] = useState<string>()
  const letter = useMutation({
    mutationFn: (email: string) => sendInvite(person, email),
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
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const email = z.email().safeParse(z.string().parse(new FormData(event.currentTarget).get('email')).trim())
        setWrong(email.success ? undefined : 'Перевірте електронну пошту, наприклад name@example.com.')
        if (email.success) letter.mutate(email.data)
        else event.currentTarget.querySelector('input')?.focus()
      }}
    >
      <Field name="email" label="Електронна пошта" type="email" most={254} wrong={wrong} hint="Сюди прийде лист із запрошенням." />
      <div className="actions">
        <Act sign="save" type="submit" disabled={letter.isPending}>{letter.isPending ? 'Надсилаю…' : 'Надіслати запрошення'}</Act>
        {children}
      </div>
    </form>
  )
}
