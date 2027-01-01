import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import type { Photograph } from './chapters'
import { Check } from './Check'
import { Decision } from './Decision'
import type { Extras } from './extras'
import { Gallery } from './Gallery'
import { linesOf, statuses, type Request } from './ledger'
import { Linked } from './Linked'
import { useMember } from './member'
import { evidenceOf, inWords, picturesOf, proposalOf, uploadsOf, type Names, type Proposal } from './proposal'

const headings: Record<Proposal['kind'], string> = {
  edit: 'Правка',
  relative: 'Новий родич',
  photo: 'Світлина',
  portrait: 'Портрет',
  removal: 'Видалення людини',
  contact: 'Контакт',
  words: 'Уточнення словами',
}
function headingOf({ kind, changes }: Proposal) {
  if (kind !== 'photo') return headings[kind]
  const paper = (changes.to?.kind ?? changes.was?.kind) === 'document'
  if (changes.remove) return paper ? 'Видалення документа' : 'Видалення світлини'
  return paper ? 'Документ' : headings.photo
}
const day = new Intl.DateTimeFormat('uk', { dateStyle: 'long' })
export const onDay = (date: string) => day.format(new Date(date))

/** Pictures to look at before deciding. Files of a refused proposal are gone. */
function picturesFor(proposal: Proposal, status: string, archive: Extras['photos'] | undefined): Photograph[] {
  const gone = new Set(status === 'rejected' ? uploadsOf(proposal) : [])
  const paths = new Map([...(archive?.values() ?? [])].map(({ id, path }) => [id, path]))
  const taken = proposal.kind === 'photo' ? inWords(proposal.changes.to?.date_text) : ''
  return picturesOf(proposal, (id) => paths.get(id)).flatMap((path) => {
    const photo = archive?.get(path)
    return gone.has(path) ? [] : { path, ...(taken && { taken }), ...(photo && { photo }) }
  })
}
interface Told {
  names: Names
  /** The person's name, and whether the tree still has a page for them. */
  person: { name: string; shown: boolean }
  author: string
  photos: Extras['photos'] | undefined
}
export interface OneProps {
  request: Request
  told: Told
  done: (what: string) => void
}
/** One proposal: what it is, about whom, what changes and how that is known. */
export function One({ request, told: { names, person, author, photos }, done }: OneProps) {
  const title = useId()
  const own = request.requested_by === useMember().userId
  const proposal = proposalOf(request.kind, request.proposed_changes)
  const pictures = picturesFor(proposal, request.status, photos)
  const waits = request.status === 'pending'
  return (
    <section className="request" aria-labelledby={title}>
      <h3 id={title}>
        {headingOf(proposal)}
        {': '}
        {request.person_id && person.shown ? (
          <Link to="/ui/person/$id" params={{ id: request.person_id }}>
            {person.name}
          </Link>
        ) : (
          person.name
        )}
      </h3>
      <p className="meta">
        {own ? 'Ваша пропозиція. ' : `Пропонує ${author}. `}
        {onDay(request.created_at)}
        {waits && `, ${statuses.pending ?? ''}`}
      </p>
      {!waits && <Verdict status={request.status} kind={proposal.kind} />}
      <Lines request={request} proposal={proposal} names={names} />
      {pictures.length > 0 && <Gallery name={person.name} photos={pictures} />}
      {waits && (
        <>
          <Check person={request.person_id} proposal={proposal} />
          <Decision request={request} own={own} done={done} />
        </>
      )}
    </section>
  )
}
/** What was decided comes before the change itself, so that a refused one is never read as the truth. */
function Verdict({ status, kind }: { status: string; kind: Proposal['kind'] }) {
  const refused = status === 'rejected'
  return (
    <p className="verdict" data-refused={refused || undefined}>
      <strong>{refused ? 'Відхилено.' : 'Схвалено.'}</strong>
      {refused && ' Запис лишився, яким був.'}
      {/* Plain words change nothing by themselves. */}
      {!refused && kind !== 'words' && ' Зміну внесено.'}
    </p>
  )
}
/** An accepted change replaces what was. Of a refused one, what was still stands and the wish is crossed out. */
function Change({ was, to, refused }: { was?: string | undefined; to?: string | undefined; refused: boolean }) {
  const wish = to ? <Linked text={to} /> : 'прибрати'
  if (refused) {
    return (
      <>
        {was && <span className="kept">{was}</span>}
        <s>{wish}</s>
      </>
    )
  }
  return (
    <>
      {was && <del>{was}</del>}
      {to ? <ins>{wish}</ins> : <em>{wish}</em>}
    </>
  )
}
function Lines({ request, proposal, names }: { request: Request; proposal: Proposal; names: Names }) {
  // Plain words are the proposal itself and are already said above.
  const evidence = proposal.kind === 'words' ? '' : evidenceOf(proposal)
  return (
    <dl>
      {linesOf(proposal, names).map(({ what, was, to }, i) => (
        // Two new addresses or events of one kind have the same words, so the place tells them apart.
        <div key={`${String(i)} ${what}`}>
          <dt>{what}</dt>
          <dd>
            <Change was={was} to={to} refused={request.status === 'rejected'} />
          </dd>
        </div>
      ))}
      {evidence && (
        <div>
          <dt>Звідки це відомо</dt>
          <dd>
            <Linked text={evidence} />
          </dd>
        </div>
      )}
      {request.review_note && (
        <div>
          <dt>Відповідь</dt>
          <dd>{request.review_note}</dd>
        </div>
      )}
    </dl>
  )
}
