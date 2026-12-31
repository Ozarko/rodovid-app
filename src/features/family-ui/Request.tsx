import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import { Act } from './Act'
import type { Photograph } from './chapters'
import { Decision } from './Decision'
import type { Extras } from './extras'
import { Gallery } from './Gallery'
import { linesOf, statuses, type Request } from './ledger'
import { evidenceOf, inWords, picturesOf, proposalOf, uploadsOf, type Names, type Proposal } from './proposal'
import { useTakeBack } from './send'

const headings: Record<Proposal['kind'], string> = {
  edit: 'Правка',
  relative: 'Новий родич',
  photo: 'Світлина',
  portrait: 'Портрет',
  removal: 'Видалення людини',
  words: 'Уточнення словами',
}
const headingOf = ({ kind, changes }: Proposal) =>
  kind === 'photo' && changes.remove ? 'Видалення світлини' : headings[kind]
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
  /** Only a reviewer is told who proposed it. */
  author?: string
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
        {author && `Пропонує ${author}. `}
        {onDay(request.created_at)}, {statuses[request.status] ?? request.status}
      </p>
      <Lines request={request} proposal={proposal} names={names} />
      {pictures.length > 0 && <Gallery name={person.name} photos={pictures} />}
      {waits && (author ? <Decision request={request} done={done} /> : <Back request={request} done={done} />)}
    </section>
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
            {was && <del>{was}</del>}
            {to ? <ins>{to}</ins> : <em>прибрати</em>}
          </dd>
        </div>
      ))}
      {evidence && (
        <div>
          <dt>Звідки це відомо</dt>
          <dd>{evidence}</dd>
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
/** An author may change their mind while nobody has decided. */
function Back({ request, done }: Pick<OneProps, 'request' | 'done'>) {
  const back = useTakeBack()
  const { id, kind, person_id, created_at, proposed_changes } = request
  return (
    <div className="actions">
      <Act
        sign="cancel"
        className="quiet"
        disabled={back.isPending}
        onClick={() => {
          const proposal = proposalOf(kind, proposed_changes)
          back
            .mutateAsync({ id, person_id, created_at, author: null, mine: true, proposal })
            .then(() => {
              done('Правку відкликано.')
            })
            // The words below the button say that it failed.
            .catch(() => undefined)
        }}
      >
        Відкликати
      </Act>
      {back.isError && <p role="alert">Не вдалося відкликати. Можливо, правку вже перевірили.</p>}
    </div>
  )
}
