import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { keepFor } from '../family-ui/keeping'
import { Membership } from '../family-ui/member'
import { LoginForm } from './auth-forms'
import { PasswordSetup } from './password-setup'
import { getBrowserClient } from './browser-client'
import { Awaited, Outage } from '../outage/Outage'
import { useWatch } from '../outage/return'
import { parting, remembered, useFamilyAuth } from './use-family-auth'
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
    parting.asked = true
    try {
      const { error } = await getBrowserClient().auth.signOut()
      if (error) setFailed(true)
      else queryClient.clear()
    } catch { setFailed(true) }
    finally {
      parting.asked = false
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" disabled={busy} onClick={() => { void signOut() }} className="mt-5 rounded-lg border border-line px-4 py-2">Вийти</button>
      {failed && <p role="alert">Не вдалося вийти. Спробуйте ще раз.</p>}
    </>
  )
}

function SignedOut({ invalidPasswordLink, lapsed }: { invalidPasswordLink: boolean; lapsed: boolean }) {
  return <>
    {lapsed && !invalidPasswordLink && <p role="status">Сеанс завершився. Увійдіть ще раз.</p>}
    {invalidPasswordLink && <p role="alert">Посилання вже не діє: воно живе одну добу й спрацьовує один раз.</p>}
    <LoginForm key={String(invalidPasswordLink)} spentLink={invalidPasswordLink} />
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
  if (!ready || failed) return <Awaited failed={failed}>Завантаження…</Awaited>
  if (session) return <Occupied onBack={onBack} />
  return <JoinForm token={token} onBack={onBack} />
}

/** Somebody came by the letter. Their account opens only when they say so themselves, not when the page is merely looked at. */
function InvitedGate({ token, onBack }: { token: string; onBack: () => void }) {
  const { ready, session, failed } = useFamilyAuth(false)
  const [accepting, accept] = useState(false)
  if (!ready || failed) return <Awaited failed={failed}>Завантаження…</Awaited>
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
  const { ready, session, failed, invalidPasswordLink, lapsed, passwordSetup, setPasswordSetup, membership } = useFamilyAuth()
  const { outage } = useWatch()
  const navigate = useNavigate()
  const wanted = useLocation({ select: (l) => l.state.then ?? '/ui/tree' })
  if (!ready || failed) return <Awaited failed={failed}>Завантаження…</Awaited>
  // A session that could not be renewed is still kept, and it comes back together with the archive.
  if (!session) return outage && remembered() ? <Outage /> : away ?? <SignedOut {...{ invalidPasswordLink, lapsed }} />
  // The first screen asks for the password, and then leads to the page that was wanted.
  if (passwordSetup) return away ?? <PasswordSetup welcome={arrival.welcome(session.user.user_metadata)} onSaved={() => { arrival.done() }} onComplete={() => { setPasswordSetup(false); void navigate({ to: wanted, replace: true }) }} onCancel={async () => {
    arrival.done()
    parting.asked = true
    const { error } = await getBrowserClient().auth.signOut()
    parting.asked = false
    if (error) throw error
    queryClient.clear()
  }} />
  return <Admitted {...{ membership, away }} userId={session.user.id}>{children}</Admitted>
}

interface AdmittedProps extends GateProps {
  membership: ReturnType<typeof useFamilyAuth>['membership']
  userId: string
}
function Admitted({ membership, userId, away, children }: AdmittedProps) {
  const cache = useQueryClient()
  const refused = membership.data === null
  useEffect(() => {
    if (!refused) return
    // Nothing that was read stays with somebody who may not read it any more.
    cache.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'family-membership' })
    keepFor(null)
  }, [refused, cache])
  // Once somebody is let in, a later check that gets no answer takes nothing away from them.
  if (membership.data === undefined) return <><Awaited failed={membership.isError}>Перевіряємо доступ…</Awaited>{membership.isError && <SignOut />}</>
  if (membership.data === null) return away ?? <><p role="status">Доступу до архіву зараз немає: запрошення ще не підтверджене або доступ забрано. Напишіть тому, хто веде архів.</p><SignOut /></>
  return <Membership.Provider key={userId} value={{userId: userId,...membership.data}}>{children}</Membership.Provider>
}
