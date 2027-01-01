import { useEffect, useState } from 'react'
import type { SubmitEvent } from 'react'
import { FunctionsFetchError } from '@supabase/supabase-js'
import { z } from 'zod'
import { arrival } from './arrival'
import { getBrowserClient } from './browser-client'
import { EmailField, useFault, wrongEmail } from './fields'
import { LetterSent } from './letter-sent'
import { unreached } from './unreached'

const tokenPattern = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/
const requestSchema = z.object({
  token: z.string().regex(tokenPattern),
  email: z.email(),
})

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
  const [to, setTo] = useState('')
  const [email, setEmail] = useState('')
  const { fault, blame, clear } = useFault()
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const address = z.email().safeParse(email.trim())
    if (!address.success) { blame(form, 'email', wrongEmail); return }
    clear()
    const body = requestSchema.safeParse({ token, email: address.data })
    setBusy(true)
    // Only a lost connection is told. Anything else may reveal whether an invitation or an account exists.
    const lost = body.success && (await getBrowserClient()
      .functions.invoke<unknown>('family-join', { body: body.data })
      .then(({ error }) => error instanceof FunctionsFetchError, () => false))
    setBusy(false)
    if (lost) { blame(form, 'email', unreached()); return }
    capturedToken = null
    setTo(address.data)
  }
  if (to)
    return (
      <LetterSent
        email={to}
        provided="запрошення ще дійсне"
        steps={['Відкрийте лист «Вас чекають у родинному дереві».', 'Натисніть у ньому «Прийняти запрошення».', 'Придумайте пароль, і дерево відкриється.']}
        otherwise="Листа немає кілька хвилин? Гляньте у «Спам». Немає й там або в адресі помилка? Попросіть нове запрошення в того, хто вас запросив."
      >
        <button className="underline" type="button" onClick={onBack}>Повернутися до входу</button>
      </LetterSent>
    )
  return (
    <section className="mt-6 max-w-md space-y-4">
      <h2 className="text-lg font-semibold">Вас запросили до родинного дерева</h2>
      <form className="space-y-4" noValidate onSubmit={(event) => { void submit(event) }}>
        <p>Напишіть свою пошту. Туди прийде лист, а з нього ви потрапите в дерево.</p>
        <EmailField {...{ email, setEmail, fault }} />
        <button className="rounded-lg border border-line bg-white/10 px-4 py-2 font-semibold" type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Прийняти запрошення'}</button>
      </form>
      <button className="block underline" type="button" disabled={busy} onClick={onBack}>Повернутися до входу</button>
    </section>
  )
}
