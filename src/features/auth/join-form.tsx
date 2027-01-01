import { useEffect, useState } from 'react'
import type { SubmitEvent } from 'react'
import { z } from 'zod'
import { arrival } from './arrival'
import { getBrowserClient } from './browser-client'

const tokenPattern = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/
const requestSchema = z.object({
  token: z.string().regex(tokenPattern),
  email: z.email(),
})
const neutralMessage = 'Якщо посилання дійсне, на вказану пошту надійде лист. Відкрийте його та встановіть пароль. Якщо листа немає, перевірте спам або зверніться до адміністратора.'

// Capture early, strip the credential from the address bar, and only keep it in memory.
let capturedToken = arrival.take('join')
let capturedInvite = arrival.take('invite')

export function useJoinLink() {
  const [joinToken, setJoinToken] = useState<string | null>(null)
  const [invited, setInvited] = useState<string | null>(null)
  const [joinReady, setJoinReady] = useState(false)
  useEffect(() => { setJoinToken(capturedToken); setInvited(capturedInvite); setJoinReady(true) }, [])
  function discardJoinToken() {
    capturedToken = null
    capturedInvite = null
    setJoinToken(null)
    setInvited(null)
  }
  return { joinReady, joinToken, invited, discardJoinToken }
}

export function JoinForm({ token, onBack }: { token: string; onBack: () => void }) {
  const [busy, setBusy] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = z.email().safeParse(new FormData(event.currentTarget).get('email'))
    if (!email.success) {
      setMessage('Перевірте електронну пошту, наприклад name@example.com.')
      event.currentTarget.querySelector('input')?.focus()
      return
    }
    const body = requestSchema.safeParse({ token, email: email.data })
    setBusy(true)
    setMessage('')
    try {
      if (body.success) await getBrowserClient().functions.invoke<unknown>('family-join', { body: body.data })
    } catch {
      // Never reveal whether an invitation, account, or provider operation exists.
    } finally {
      capturedToken = null
      setCompleted(true)
      setMessage(neutralMessage)
      setBusy(false)
    }
  }
  return (
    <section className="mt-6 max-w-md space-y-4">
      <h2 className="text-lg font-semibold">Вас запросили до родинного дерева</h2>
      {!completed && <form className="space-y-4" noValidate onSubmit={(event) => { void submit(event) }}>
        <p>Напишіть свою пошту. Туди прийде лист, а з нього ви потрапите в дерево.</p>
        <label className="block">Електронна пошта
          <input className="w-full rounded-lg border border-line bg-white/10 px-3 py-2" name="email" type="email" autoComplete="email" />
        </label>
        <button className="rounded-lg border border-line bg-white/10 px-4 py-2 font-semibold" type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Прийняти запрошення'}</button>
      </form>}
      <p role="status">{message}</p>
      <button className="block underline" type="button" disabled={busy} onClick={onBack}>Повернутися до входу</button>
    </section>
  )
}
