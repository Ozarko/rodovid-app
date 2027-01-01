import { Link } from '@tanstack/react-router'
import { useGraph } from '../family-ui/data'
import { usePending } from '../family-ui/send'
import { roomsOf } from './growth'
import { useInvites, useOverview, useReaders } from './members'
import { waiting } from './waiting'
import './admin.css'

/** Everything is asked for at once, and each answer counts as soon as it comes. */
function useErrands() {
  const graph = useGraph()
  const pending = usePending()
  const invites = useInvites()
  const readers = useReaders()
  const overview = useOverview()
  const asked = { правки: pending, запрошення: invites, читачів: readers, 'зайняте місце': overview }
  return {
    errands: waiting({
      now: new Date(),
      pending: pending.data,
      // Without the readers it is not known who has already come, and without the tree nobody has a name.
      invites: readers.isPending || graph.isPending ? undefined : invites.data,
      members: readers.data,
      spaces: overview.data ? roomsOf(overview.data, new Date()) : undefined,
      readOnly: overview.data?.read_only,
      nameOf: (person) => graph.data?.get(person)?.display_name ?? 'людина не в дереві',
    }),
    lost: Object.entries(asked).flatMap(([what, { isError }]) => (isError ? [what] : [])),
    looking: [graph, ...Object.values(asked)].some(({ isPending }) => isPending),
  }
}
/** What waits for the administrator. A silent answer hides none of the others. */
export function Overview() {
  const { errands, lost, looking } = useErrands()
  return (
    <section data-divide>
      <h2>Що чекає на мене</h2>
      {errands.length > 0 && (
        <ul className="errands">
          {errands.map(({ key, text, to }) => (
            <li key={key}>
              <Link to={to}>{text}</Link>
            </li>
          ))}
        </ul>
      )}
      <p role="status">{looking ? 'Дивлюся, що нового…' : !errands.length && !lost.length && 'Нічого не чекає.'}</p>
      {lost.length > 0 && <p role="alert">Не вдалося прочитати {lost.join(', ')}. Оновіть сторінку.</p>}
    </section>
  )
}
