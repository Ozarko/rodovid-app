import { titleOf } from './books.ts'
import { evidenceOf, picturesOf, proposalOf, rowsOf, type Names, type Proposal, type Row } from './proposal.ts'

export interface Request {
  id: string
  kind: string
  person_id: string | null
  requested_by: string | null
  created_at: string
  status: string
  proposed_changes: unknown
  review_note: string | null
}
export interface Mention {
  person_id: string | null
  event_id: string | null
  page: string | null
  source_text: string | null
  sources: { title: string } | null
}
export const statuses: Record<string, string> = { pending: 'очікує', approved: 'схвалено', rejected: 'відхилено' }
const columns = [
  ...['запит', 'статус', 'коли надіслано', 'хто надіслав', 'id людини', 'людина', 'роки життя', 'поле'],
  ...['було', 'пропонують', 'звідки це відомо', 'джерела вже в архіві', 'відповідь перевірки'],
]
/** A table cell. What people wrote must never run as a formula when the file is opened as a spreadsheet. */
const cell = (value: string) => `"${value.replace(/^(?=[=+\-\t\r]|@(?!\w+@$))/, "'").replaceAll('"', '""')}"`

/** What a proposal asks for. It always has something to say, or a reviewer would decide blindly. */
export function linesOf(proposal: Proposal, names: Names): Row[] {
  const rows = rowsOf(proposal, names)
  if (rows.length) return rows
  // Earlier requests hold only a note in plain words.
  if (proposal.kind === 'words') return [{ what: 'Уточнення словами', was: '', to: proposal.changes.evidence }]
  if (proposal.kind === 'photo') return [{ what: 'Позначки облич на світлині', was: '', to: 'змінено' }]
  return [{ what: 'Зміни', was: '', to: 'записи лишаються такими самими' }]
}

interface Known {
  name: (person: string | null) => string
  years: (person: string | null) => string
  author: (user: string | null) => string
  mentions: Mention[]
  names: Names
  /** The file of a photograph that is already in the archive. */
  pathOf: (photo: string) => string | undefined
}
function sourcesOf({ person_id }: Request, proposal: Proposal, mentions: Mention[]) {
  const events = new Set(proposal.kind === 'edit' ? proposal.changes.events.map(({ id }) => id) : [])
  const sources = mentions
    .filter((one) => (one.event_id ? events.has(one.event_id) : one.person_id && one.person_id === person_id))
    .map((one) => [titleOf(one.sources?.title ?? '').name, one.page, one.source_text].filter(Boolean).join(', '))
  return [...new Set(sources)].join('; ')
}
/** Every changed field of every request as one row, with what the archive already knows about it. */
export function ledger(requests: Request[], { name, years, author, mentions, names, pathOf }: Known) {
  // Contacts of the living never leave the archive.
  const rows = requests.filter(({ kind }) => kind !== 'contact').flatMap((request) => {
    const proposal = proposalOf(request.kind, request.proposed_changes)
    const files = picturesOf(proposal, pathOf).map((path) => ({ what: 'Файл', was: '', to: path }))
    const sources = sourcesOf(request, proposal, mentions)
    return [...linesOf(proposal, names), ...files].map(({ what, was, to }) => [
      ...[request.id, statuses[request.status] ?? request.status, request.created_at, author(request.requested_by)],
      ...[request.person_id ?? '', name(request.person_id), years(request.person_id), what, was, to],
      ...[evidenceOf(proposal), sources, request.review_note ?? ''],
    ])
  })
  return [columns, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
}
