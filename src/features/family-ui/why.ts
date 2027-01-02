import type { Graph } from './graph.ts'
import { yearsOf } from './life.ts'
import { evidenceOf, proposalOf } from './proposal.ts'

/** What an administrator approved. The latest comes first. */
export interface Decided {
  kind: string
  person_id: string | null
  proposed_changes: unknown
}
interface Put {
  record_kind: string
  record_id: string
}

/** What one approved proposal put away, each as its kind and id. */
function takenBy({ kind, person_id, proposed_changes }: Decided) {
  const proposal = proposalOf(kind, proposed_changes)
  const taken = new Set<string>()
  const take = (what: string, list: { id?: string | null | undefined; remove?: true | undefined }[]) => {
    for (const one of list) if (one.remove && one.id) taken.add(`${what} ${one.id}`)
  }
  if (proposal.kind === 'removal') take('person', [{ id: person_id, remove: true }])
  if (proposal.kind === 'photo') take('photo', [proposal.changes])
  if (proposal.kind === 'edit') {
    take('event', proposal.changes.events)
    take('address', proposal.changes.addresses)
  }
  return { taken, told: evidenceOf(proposal).trim() }
}
/** What was told when the record was put away. Of what the research itself put away nothing is written. */
export function reasonOf({ record_kind, record_id }: Put, decided: Decided[]) {
  const told = decided.map(takenBy).find(({ taken }) => taken.has(`${record_kind} ${record_id}`))?.told
  return told === '' ? undefined : told
}
/** Somebody of the same name in the same family of the tree. Brothers were named alike too, so it is only a likeness. */
export function twinOf(id: string, name: string | undefined, ties: { person_id: string; family_id: string }[], graph: Graph) {
  const families = ties.flatMap((one) => (one.person_id === id ? one.family_id : []))
  return [...graph.values()].find(
    (one) => one.id !== id && one.display_name === name && families.some((family) => one.families.has(family)),
  )
}
/** A person is told from a namesake by the years. */
export function yearsIn(id: string, events: { person_id: string | null; kind: string; date_text: string | null }[]) {
  const date = (kind: string) => events.find((one) => one.person_id === id && one.kind === kind)?.date_text ?? null
  return yearsOf(date('BIRT'), date('DEAT'))
}
