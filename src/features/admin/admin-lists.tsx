import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { bindPerson, revokeInvite } from './admin-api'
import type { FamilyInvite, FamilyMember, FamilyPerson } from './admin-api'

export function InviteList({ invitations, onChanged }: { invitations: FamilyInvite[]; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function revoke(id: string) {
    setBusy(true)
    setFailed(false)
    try { await revokeInvite(id); onChanged() }
    catch { setFailed(true) }
    finally { setBusy(false) }
  }
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">Запрошення</h3>
      {invitations.length === 0 && <p>Запрошень немає.</p>}
      <ul className="space-y-2">
        {invitations.map((i) => <li key={i.id} className="rounded border p-2">
          <p>{i.reserved_email ?? 'Пошту ще не вказано'} · {i.person_id}</p>
          <InviteStatus invitation={i} />
          {!i.claimed_at && !i.revoked_at && <button className="mt-1 rounded border px-2 py-1" disabled={busy} type="button" onClick={() => { void revoke(i.id) }}>Відкликати</button>}
        </li>)}
      </ul>
      {failed && <p role="alert">Не вдалося відкликати запрошення.</p>}
    </section>
  )
}

function InviteStatus({ invitation }: { invitation: FamilyInvite }) {
  const expired = Date.parse(invitation.expires_at) <= Date.now()
  const status = invitation.claimed_at ? 'Прийнято' : invitation.revoked_at ? 'Відкликано' : invitation.failed_at ? 'Не вдалося надіслати' : expired ? 'Прострочено' : invitation.finalized_at ? 'Очікує підтвердження пошти' : invitation.reserved_at ? 'Зарезервовано' : 'Очікує'
  return <p>{status} · до {new Date(invitation.expires_at).toLocaleString('uk-UA')}</p>
}

export function MemberList({ members, people, onChanged }: { members: FamilyMember[]; people: FamilyPerson[]; onChanged: () => void }) {
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">Учасники</h3>
      <ul className="space-y-2">
        {members.map((member) => <MemberBinding key={member.user_id} member={member} people={people} onChanged={onChanged} />)}
      </ul>
    </section>
  )
}

function MemberBinding({ member, people, onChanged }: { member: FamilyMember; people: FamilyPerson[]; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const personId = new FormData(event.currentTarget).get('personId')
    if (typeof personId !== 'string') return
    setBusy(true)
    setFailed(false)
    try { await bindPerson(member.user_id, personId || null); onChanged() }
    catch { setFailed(true) }
    finally { setBusy(false) }
  }
  return (
    <li className="rounded border p-2">
      <p>{member.user_id} · {member.role}</p>
      <form className="space-y-2" onSubmit={(event) => { void submit(event) }}>
        <label className="block">Прив’язка до родоводу
          <select key={member.person_id} name="personId" className="block w-full rounded border p-1" defaultValue={member.person_id ?? ''}>
            <option value="">Без прив’язки</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.display_name} ({p.id})</option>)}
          </select>
        </label>
        <button className="rounded border p-1" type="submit" disabled={busy}>Зберегти прив’язку</button>
      </form>
      {failed && <p role="alert">Не вдалося зберегти прив’язку.</p>}
    </li>
  )
}
