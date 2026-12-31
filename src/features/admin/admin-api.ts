import { pages } from '../family-ui/graph'
import { z } from 'zod'
import { getBrowserClient } from '../auth/browser-client'

const role = z.enum(['admin', 'editor', 'viewer'])
const invite = z.object({
  id: z.uuid(), reserved_email: z.email().nullable(), person_id: z.string(),
  reserved_at: z.string().nullable(), finalized_at: z.string().nullable(), failed_at: z.string().nullable(),
  expires_at: z.string(), claimed_at: z.string().nullable(), revoked_at: z.string().nullable(),
})
const member = z.object({ user_id: z.uuid(), role, person_id: z.string().nullable() })
const person = z.object({ id: z.string(), display_name: z.string() })
const secureLink = z.url().refine((value) => {
  const link = new URL(value)
  return link.origin === 'https://ozarko.github.io' && link.pathname === '/rodovid-app/' && link.hash.startsWith('#join=')
})
const createResponse = z.object({ invitation: invite, action_link: secureLink })
const inviteList = z.object({ invitations: z.array(invite) })
const memberList = z.object({ members: z.array(member) })

export type FamilyInvite = z.infer<typeof invite>
export type FamilyMember = z.infer<typeof member>
export type FamilyPerson = z.infer<typeof person>

async function callAdmin(body: Record<string, string | null>) {
  const response = await getBrowserClient().functions.invoke<unknown>('family-admin', { body })
  const error: unknown = response.error
  if (error) throw new Error('Не вдалося виконати операцію.')
  return response.data
}

export async function listInvites() {
  return inviteList.parse(await callAdmin({ action: 'list_invites' })).invitations
}

export async function listMembers() {
  return memberList.parse(await callAdmin({ action: 'list_members' })).members
}

export async function listPeople() {
  const data=await pages((a,b)=>getBrowserClient().from('people').select('id, display_name').order('display_name').order('id').range(a,b))
  return z.array(person).parse(data)
}

export async function createInvite(personId: string) {
  return createResponse.parse(await callAdmin({
    action: 'create_link', person_id: z.string().min(1).parse(personId),
    role: 'viewer',
  }))
}

export async function revokeInvite(invitationId: string) {
  return z.object({ invitation: invite }).parse(await callAdmin({
    action: 'revoke_invite', invitation_id: z.uuid().parse(invitationId),
  }))
}

export async function bindPerson(userId: string, personId: string | null) {
  return z.object({ membership: member }).parse(await callAdmin({
    action: 'bind_person', user_id: z.uuid().parse(userId), person_id: personId,
  }))
}
