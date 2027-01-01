import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Membership } from '../family-ui/member'
import { LoginForm, PasswordSetup } from './auth-forms'
import { getBrowserClient } from './browser-client'
import { useFamilyAuth } from './use-family-auth'
import { arrival } from './arrival'
import { Invited } from './invited'
import { JoinForm, useJoinLink } from './join-form'

export function SignOut() {
  const queryClient = useQueryClient()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  async function signOut() {
    setFailed(false)
    setBusy(true)
    try {
      const { error } = await getBrowserClient().auth.signOut()
      if (error) setFailed(true)
      else queryClient.clear()
    } catch { setFailed(true) }
    finally { setBusy(false) }
  }
  return (
    <>
      <button type="button" disabled={busy} onClick={() => { void signOut() }} className="mt-5 rounded-lg border border-line px-4 py-2">Вийти</button>
      {failed && <p role="alert">Не вдалося вийти. Спробуйте ще раз.</p>}
    </>
  )
}

function SignedOut({ invalidPasswordLink }: { invalidPasswordLink: boolean }) {
  return <>
    {invalidPasswordLink && <p role="alert">Посилання вже не діє. Увійдіть або попросіть нове, через «Забули пароль?».</p>}
    <LoginForm />
  </>
}

/** An invitation is for somebody new, and the browser still belongs to another reader. */
function Occupied({ onBack }: { onBack: () => void }) {
  return <>
    <p>Щоб прийняти запрошення, спочатку вийдіть із поточного акаунта.</p>
    <div className="doors">
      <SignOut />
      <button className="mt-5 block underline" type="button" onClick={onBack}>Повернутися до архіву</button>
    </div>
  </>
}

function JoinGate({ token, onBack }: { token: string; onBack: () => void }) {
  const { ready, session, failed } = useFamilyAuth(false)
  if (!ready) return <p role="status">Завантаження…</p>
  if (failed) return <p role="alert">Авторизація недоступна. Спробуйте пізніше.</p>
  if (session) return <Occupied onBack={onBack} />
  return <JoinForm token={token} onBack={onBack} />
}

/** Somebody came by the letter. Their account opens only when they say so themselves, not when the page is merely looked at. */
function InvitedGate({ token, onBack }: { token: string; onBack: () => void }) {
  const { ready, session, failed } = useFamilyAuth(false)
  const [accepting, accept] = useState(false)
  if (!ready) return <p role="status">Завантаження…</p>
  if (failed) return <p role="alert">Авторизація недоступна. Спробуйте пізніше.</p>
  if (session && !accepting) return <Occupied onBack={onBack} />
  return <Invited token={token} accept={accept} onBack={onBack} />
}

interface GateProps extends React.PropsWithChildren {
  /** What an inner page shows to somebody who may not read it yet. The first screen asks them in. */
  away?: React.ReactNode
}
export function FamilyGate({children, away}:GateProps) {
  const { joinReady, joinToken, invited, discardJoinToken } = useJoinLink()
  if (!joinReady) return <p role="status">Завантаження…</p>
  if (invited !== null) return away ?? <InvitedGate token={invited} onBack={discardJoinToken} />
  if (joinToken !== null) return away ?? <JoinGate token={joinToken} onBack={discardJoinToken} />
  return <AuthenticatedFamilyGate away={away}>{children}</AuthenticatedFamilyGate>
}

function AuthenticatedFamilyGate({children, away}:GateProps) {
  const queryClient = useQueryClient()
  const { ready, session, failed, invalidPasswordLink, passwordSetup, setPasswordSetup, membership } = useFamilyAuth()
  if (!ready) return <p role="status">Завантаження…</p>
  if (failed) return <p role="alert">Авторизація недоступна. Спробуйте пізніше.</p>
  if (!session) return away ?? <SignedOut invalidPasswordLink={invalidPasswordLink} />
  if (passwordSetup) return <PasswordSetup welcome={arrival.welcome(session.user.user_metadata)} onComplete={() => { arrival.done(); setPasswordSetup(false) }} onCancel={async () => {
    arrival.done()
    const { error } = await getBrowserClient().auth.signOut()
    if (error) throw error
    queryClient.clear()
  }} />
  if (membership.isPending) return <p role="status">Перевіряємо доступ…</p>
  if (membership.isError) return <><p role="alert">Не вдалося перевірити доступ.</p><SignOut /></>
  if (membership.data === null) return away ?? <><p role="status">У вас немає активного запрошення до сімейного архіву. Зверніться до адміністратора.</p><SignOut /></>
  return <Membership.Provider key={session.user.id} value={{userId: session.user.id,...membership.data}}>{children}</Membership.Provider>
}
