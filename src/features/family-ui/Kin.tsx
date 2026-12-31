import { Link } from '@tanstack/react-router'
import { Face } from './Face'
import type { Graph, Node } from './graph'
import { useLife } from './lives'
import { AddRelative } from './RelativeDoor'
import { Waiting } from './Waiting'

function siblings(graph: Graph, { id, parents }: Node) {
  const born = [...parents].flatMap((parent) => [...(graph.get(parent)?.children ?? [])])
  return new Set(born.filter((other) => other !== id))
}
/** The closest people, those who wait for approval, and the way to add one more. */
export function Kin({ graph, person }: { graph: Graph; person: Node }) {
  const groups = [
    ['Батьки', person.parents],
    ['Подружжя', person.partners],
    ['Діти', person.children],
    ['Брати й сестри', siblings(graph, person)],
  ] as const
  const known = groups.filter(([, ids]) => ids.size)
  return (
    <div className="kindred" data-divide>
      {known.length ? (
        <nav className="kin" aria-label="Рідні">
          {known.map(([title, ids]) => (
            <div key={title}>
              <h2>{title}</h2>
              <Faces graph={graph} ids={ids} />
            </div>
          ))}
        </nav>
      ) : (
        <>
          <h2>Рідні</h2>
          <p>Тут ще нікого не записано.</p>
        </>
      )}
      <Waiting of={(one) => one.proposal.kind === 'relative' && one.person_id === person.id} />
      <AddRelative person={person} className="quiet" />
    </div>
  )
}
/** Each face leads on along the same threads. */
function Faces({ graph, ids }: { graph: Graph; ids: Set<string> }) {
  const life = useLife()
  return (
    <ul>
      {[...ids].map((id) => {
        const { years, past, photo } = life(id)
        return (
          <li key={id}>
            <Link to="/ui/person/$id" params={{ id }}>
              <Face id={id} photo={photo} past={past} />
              <span>
                {graph.get(id)?.display_name}
                {years && <small>{years}</small>}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
