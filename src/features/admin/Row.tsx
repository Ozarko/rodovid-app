import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Face } from '../family-ui/Face'
import type { Graph } from '../family-ui/graph'
import { useLife } from '../family-ui/lives'

/** Somebody with a face. The sign stands for them only when it is known who they are. */
export function Row({ graph, id, name, children }: { graph: Graph; id: string | null; name: string; children: ReactNode }) {
  const life = useLife()
  const person = graph.get(id ?? '')
  return (
    <li>
      <Face id={id ?? 'nobody'} photo={id ? life(id).photo : undefined} />
      <div>
        {person ? <Link to="/ui/person/$id" params={{ id: person.id }}>{person.display_name}</Link> : <strong>{name}</strong>}
        {children}
      </div>
    </li>
  )
}
