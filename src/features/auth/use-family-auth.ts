import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { keepFor } from '../family-ui/keeping'
import { arrival } from './arrival'
import { getBrowserClient } from './browser-client'

const membershipSchema = z.object({
  role: z.enum(['admin', 'editor', 'viewer']),
  person_id: z.string().nullable(),
})

function isPasswordLink() {
  const type = new URLSearchParams(window.location.hash.slice(1)).get('type')
  return type === 'invite' || type === 'recovery'
}

const spentLink = () => new URLSearchParams(window.location.hash.slice(1)).has('error')

async function claimMembership(signal: AbortSignal) {
  const { data, error } = await getBrowserClient().rpc('claim_family_invitation').abortSignal(signal)
  if (error?.code === '42501') return null
  if (error) throw new Error('Не вдалося підтвердити запрошення.')
  const rows = z.array(membershipSchema).parse(data)
  return rows[0] ?? null
}

async function getMembership(userId: string | undefined, signal: AbortSignal) {
  if (!userId) return null
  const { data, error } = await getBrowserClient()
    .from('family_memberships')
    .select('role, person_id')
    .eq('user_id', userId)
    .abortSignal(signal)
    .maybeSingle()
  if (error) throw new Error('Не вдалося перевірити доступ.')
  return data === null ? claimMembership(signal) : membershipSchema.parse(data)
}

/**
 * Who was here a page ago. Every page asks anew who is signed in, and the answer is nearly always the same person:
 * then nothing that has been read is thrown away, and the next page opens at once.
 */
let last: Session | null | undefined

/** Whoever leaves by themselves needs no word about it. */
export const parting = { asked: false }
/** The browser still keeps a session, even when it could not be renewed. */
export const remembered = () =>
  typeof window !== 'undefined' && Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key))
/** Asked before the client starts, because it puts away what is spent. */
const kept = remembered()
let over = false
function ends(event: string, next: Session | null) {
  // What the browser kept matters only at the first answer. Later pages ask again, also after somebody has left.
  const held = event === 'INITIAL_SESSION' ? kept && last === undefined : !!last
  if (next) over = false
  else if (held) over = !parting.asked
  return over
}

/** A link from a letter counts once. Later the same person may be told of again, with the password already saved. */
function byLink() {
  let arriving = isPasswordLink() && !spentLink()
  return (event: string, next: Session | null) => {
    if (!next) return false
    if (arriving || arrival.fresh() || event === 'PASSWORD_RECOVERY') arrival.owe(next.user.id)
    arriving = false
    return arrival.owes(next.user.id)
  }
}

export function useFamilyAuth(checkMembership = true) {
  const cache = useQueryClient()
  const [ready, setReady] = useState(last !== undefined)
  const [session, setSession] = useState<Session | null>(last ?? null)
  const [passwordSetup, setPasswordSetup] = useState(() => arrival.fresh() || arrival.owes(last?.user.id))
  const [failed, setFailed] = useState(false)
  const [invalidPasswordLink, setInvalidPasswordLink] = useState(false)
  const [lapsed, setLapsed] = useState(over)

  useEffect(() => {
    try {
      const passwordLink = isPasswordLink()
      const linkFailed = spentLink()
      const owes = byLink()
      if (passwordLink && !linkFailed) setPasswordSetup(true)
      if (linkFailed) setInvalidPasswordLink(true)
      const {
        data: { subscription },
      } = getBrowserClient().auth.onAuthStateChange((event, nextSession) => {
        if (!nextSession || last?.user.id !== nextSession.user.id) cache.clear()
        setLapsed(ends(event, nextSession))
        keepFor(nextSession)
        last = nextSession
        setSession(nextSession)
        if (owes(event, nextSession)) setPasswordSetup(true)
        if (event === 'INITIAL_SESSION' && !nextSession && passwordLink) {
          setPasswordSetup(false)
          setInvalidPasswordLink(true)
        }
        if (nextSession) setInvalidPasswordLink(false)
        if (event === 'SIGNED_OUT') {
          arrival.done()
          setPasswordSetup(false)
        }
        setReady(true)
      })
      return () => {
        subscription.unsubscribe()
      }
    } catch {
      setFailed(true)
      setReady(true)
    }
  }, [cache])

  const validSession = useValidSession(session)
  const userId = validSession?.user.id
  const membership = useQuery({
    queryKey: ['family-membership', userId],
    enabled: checkMembership && ready && userId !== undefined && !passwordSetup,
    queryFn: ({ signal }) => getMembership(userId, signal),
    retry: false,
    refetchOnWindowFocus: true,
    staleTime: 0,
    // Access is checked again on every page, but the page does not wait for the same answer.
    gcTime: 60_000,
  })

  return { ready, session: validSession, failed, invalidPasswordLink, lapsed: lapsed || session !== validSession, passwordSetup, setPasswordSetup, membership }
}

function useValidSession(session: Session | null) {
  const [expired, setExpired] = useState<Session | null>(null)
  const cache = useQueryClient()
  useEffect(() => {
    if (!session?.expires_at) return
    const timer = setTimeout(
      () => {
        setExpired(session)
        cache.clear()
        keepFor(null)
      },
      Math.max(0, session.expires_at * 1000 - Date.now()),
    )
    return () => {
      clearTimeout(timer)
    }
  }, [session, cache])
  return session && session !== expired && session.expires_at && session.expires_at * 1000 > Date.now() ? session : null
}
