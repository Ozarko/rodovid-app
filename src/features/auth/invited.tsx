import { useState } from 'react'
import { arrival } from './arrival'
import { getBrowserClient } from './browser-client'

const spent = 'Це запрошення вже не діє: воно живе одну добу й спрацьовує один раз. Попросіть нове в того, хто вас запросив.'
const offline = 'Не вдалося з’єднатися. Перевірте інтернет і спробуйте ще раз.'

interface InvitedProps {
  token: string
  /** While the invitation is being accepted, the account that appears is the guest's own. */
  accept: (accepting: boolean) => void
  onBack: () => void
}
/** The page behind the letter. Mail programs open links ahead of people, so only the button uses the invitation up. */
export function Invited({ token, accept, onBack }: InvitedProps) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function enter() {
    setBusy(true)
    setMessage('')
    accept(true)
    arrival.begin()
    const error = await getBrowserClient()
      .auth.verifyOtp({ token_hash: token, type: 'invite' })
      .then(({ error }) => error && (error.status && error.status < 500 ? spent : offline), () => offline)
    if (!error) {
      onBack()
      return
    }
    arrival.done()
    accept(false)
    setMessage(error)
    setBusy(false)
  }
  return (
    <form
      className="login mt-6 max-w-md"
      onSubmit={(event) => {
        event.preventDefault()
        void enter()
      }}
    >
      <h2 className="text-lg font-semibold">Вас запросили до родинного дерева</h2>
      <p>Тут живуть імена, світлини й історії вашого роду. Прийміть запрошення, придумайте пароль, і дерево відкриється.</p>
      <button type="submit" disabled={busy || message === spent}>{busy ? 'Відчиняємо…' : 'Прийняти'}</button>
      <button className="underline" type="button" disabled={busy} onClick={onBack}>До входу</button>
      <p role="alert">{message}</p>
    </form>
  )
}
