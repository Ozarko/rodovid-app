import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { contactKinds, isContactKind, type Contact } from './contact'
import { ifThere } from './extras'
import { useMember } from './member'
import { papersAmong } from './papers'
import type { Changes } from './proposal'
import type { Sent } from './send'
import { refresh } from './shared-reads'

/** What documents of the living the archive takes. None, until it has learned to. */
export function usePapers() {
  const { userId } = useMember()
  const { data } = useQuery({
    queryKey: ['paper kinds', userId],
    retry: false,
    staleTime: Infinity,
    queryFn: ({ signal }) =>
      ifThere(
        (async () => {
          const { data, error } = await getBrowserClient().from('paper_kinds').select('kind').order('position').abortSignal(signal)
          if (error) throw new Error('Read failed', { cause: error })
          return data.map(({ kind }) => kind)
        })(),
      ),
  })
  return papersAmong(data ?? [])
}
/** The kind somebody has already given to this document. */
export function usePaperOf(photo: string | undefined) {
  const { userId } = useMember()
  const { data } = useQuery({
    queryKey: ['paper', userId, photo],
    enabled: photo !== undefined,
    retry: false,
    queryFn: ({ signal }) =>
      ifThere(
        (async () => {
          const { data, error } = await getBrowserClient()
            .from('photo_papers')
            .select('kind')
            .eq('photo_id', photo ?? '')
            .abortSignal(signal)
          if (error) throw new Error('Read failed', { cause: error })
          return data.map(({ kind }) => kind)
        })(),
      ),
  })
  return data?.[0]
}
/** Contacts of someone alive. Undefined while they are unknown, and where the archive does not keep them yet. */
export function useContacts(person: string, alive: boolean): Contact[] | undefined {
  const { userId } = useMember()
  const { data } = useQuery({
    queryKey: ['contacts', userId, person],
    enabled: alive,
    retry: false,
    queryFn: ({ signal }) =>
      ifThere(
        (async () => {
          const { data, error } = await getBrowserClient()
            .from('person_contacts')
            .select('id,kind,value')
            .eq('person_id', person)
            .abortSignal(signal)
          if (error) throw new Error('Read failed', { cause: error })
          const known = data.flatMap(({ kind, ...one }) => (isContactKind(kind) ? [{ ...one, kind }] : []))
          return [known.sort((a, b) => contactKinds.indexOf(a.kind) - contactKinds.indexOf(b.kind) || a.value.localeCompare(b.value))]
        })(),
      ),
  })
  return alive ? data?.[0] : undefined
}
interface Turn {
  person: string
  changes: Changes<'contact'>
}
/** An administrator writes at once, and so do people who take away a contact of their own. Everyone else proposes. */
export function useReach() {
  const { role, person_id } = useMember()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async ({ person, changes }: Turn): Promise<Sent | undefined> => {
      const db = getBrowserClient()
      if (role === 'admin') {
        const { error } = await db.rpc('keep_person_contact', { p_person_id: person, p_changes: changes })
        if (error) throw new Error('Contact not kept')
        return undefined
      }
      if (changes.remove && changes.id && person === person_id) {
        const { error } = await db.rpc('remove_own_contact', { p_contact_id: changes.id })
        if (error) throw new Error('Contact not removed')
        return undefined
      }
      const { error } = await db.rpc('submit_family_change_request', {
        ...{ p_kind: 'contact', p_person_id: person, p_proposed_changes: changes },
      })
      if (error) throw new Error('Submission failed')
      return 'sent'
    },
    // A refusal may mean that the contact has changed since it was read.
    onSettled: () => refresh(cache),
  })
}
