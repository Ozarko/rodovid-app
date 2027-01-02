import { z } from 'zod'
import { getBrowserClient } from '../auth/browser-client'

export const role = z.enum(['admin', 'editor', 'viewer'])
const invite = z.object({
  id: z.uuid(), reserved_email: z.email().nullable(), person_id: z.string(), role,
  reserved_at: z.string().nullable(), finalized_at: z.string().nullable(), failed_at: z.string().nullable(),
  expires_at: z.string(), claimed_at: z.string().nullable(), revoked_at: z.string().nullable(),
})
const member = z.object({ user_id: z.uuid(), role, person_id: z.string().nullable(), created_at: z.string().optional() })
const secureLink = z.url().refine((value) => {
  const link = new URL(value)
  return link.origin === 'https://ozarko.github.io' && link.pathname === '/rodovid-app/' && link.hash.startsWith('#join=')
})
const createResponse = z.object({ invitation: invite, action_link: secureLink })
const inviteList = z.object({ invitations: z.array(invite) })
const memberList = z.object({ members: z.array(member) })

export type FamilyInvite = z.infer<typeof invite>
/** As whom a relative comes in. The server decides who may offer it. */
export type GuestRole = 'viewer' | 'admin'
export type FamilyMember = z.infer<typeof member>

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

export async function createInvite(personId: string) {
  return createResponse.parse(await callAdmin({
    action: 'create_link', person_id: z.string().min(1).parse(personId),
    role: 'viewer',
  }))
}

/** Why a letter did not go, in words that say what to do next. */
const refusals: Record<string, string> = {
  invalid_role: 'Запрошувати адміністраторів можна буде після оновлення сервера. Лист не пішов.',
  invalid_email: 'Перевірте електронну пошту, наприклад name@example.com.',
  email_unavailable: 'Ця пошта вже має акаунт або інше чинне запрошення.',
  invitation_not_saved: 'Ця людина вже має запрошення. Відкличте його й спробуйте ще раз.',
  person_already_bound: 'Ця людина вже читає архів.',
  person_has_outstanding_invitation: 'Ця людина вже має запрошення. Відкличте його й спробуйте ще раз.',
  mail_not_ready: 'Пошту сайту ще не налаштовано, тому лист не пішов.',
  letter_not_sent: 'Пошта сайту не прийняла лист, і запрошення вже відкликано. Якщо це повториться, перевірте адресу й пароль скриньки в налаштуваннях пошти Supabase.',
  mail_limit: 'За цю годину надіслано забагато листів. Спробуйте за годину.',
}
const refusal = z.object({ error: z.string() })
/** The letter goes to the relative at once. Resolves to a remark when it did not. */
export async function sendInvite(personId: string, email: string, as: GuestRole) {
  const response = await getBrowserClient().functions.invoke<unknown>('family-admin', {
    body: { action: 'send_invite', person_id: z.string().min(1).parse(personId), email, role: as },
  })
  const error: unknown = response.error
  if (!error) return undefined
  const { context } = error as { context?: unknown }
  const told = refusal.safeParse(context instanceof Response ? await context.json().catch(() => undefined) : undefined)
  return refusals[told.data?.error ?? ''] ?? 'Лист не надіслався. Спробуйте ще раз.'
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
