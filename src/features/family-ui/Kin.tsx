import { Link } from '@tanstack/react-router'
import { motion, useReducedMotion } from 'motion/react'
import { Face } from './Face'
import { likely } from './certainty'
import type { Graph, Node } from './graph'
import { useLife } from './lives'
import { hero, together } from './pace'
import { AddRelative } from './RelativeDoor'
import { siblings } from './shared'
import { useStroll } from './stroll'
import { Waiting } from './Waiting'

/** The closest people, those who wait for approval, and the way to add one more. */
export function Kin({ graph, person }: { graph: Graph; person: Node }) {
  const groups = [
    ['Батьки', person.parents],
    ['Подружжя', person.partners],
    ['Діти', person.children],
    ['Брати й сестри', siblings(graph, person)],
  ] as const
  const walk = useStroll(graph, person)
  const known = groups.filter(([, ids]) => ids.size)
  return (
    <div className="kindred" data-divide>
      {known.length ? (
        <nav className="kin" aria-label="Рідні">
          {known.map(([title, ids]) => (
            <div key={title}>
              <h2>{title}</h2>
              <Faces {...{ graph, ids, walk }} page={person.id} />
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
interface FacesProps {
  graph: Graph
  ids: Set<string>
  /** Whose page it is. A face moves only when this changes. */
  page: string
  walk: ReturnType<typeof useStroll>
}
function Faces({ graph, ids, page, walk: { met, stays, stroll } }: FacesProps) {
  const life = useLife()
  const still = useReducedMotion()
  return (
    <ul>
      {[...ids].map((id) => {
        const { years, past, photo } = life(id)
        const other = graph.get(id)
        // Among people who are all outside the tree the word would only repeat itself.
        const told = [years, other?.tie === 'likely' && likely].filter(Boolean).join(', ')
        return (
          <li key={id} data-stays={stays?.has(id) ? true : undefined} data-new={met.has(id) ? undefined : true}>
            <Link
              to="/ui/person/$id"
              params={{ id }}
              onClick={(event) => {
                stroll(event, id)
              }}
            >
              <motion.span
                className="moving"
                {...(still ? {} : { layoutId: 'portrait-' + id, layoutDependency: page })}
                transition={{ duration: hero, ease: together }}
              >
                <Face id={id} photo={photo} past={past} />
              </motion.span>
              <span>
                {other?.display_name}
                {told && <small>{told}</small>}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
