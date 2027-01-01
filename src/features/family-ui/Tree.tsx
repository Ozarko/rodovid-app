import { motion, useReducedMotion } from 'motion/react'
import { useCallback, useContext, useState } from 'react'

import { Awaited } from '../outage/Outage'
import { useGraph } from './data'
import { TreeSelection, useMember } from './member'
import { focus, heart } from './graph'
import type { Graph, Node } from './graph'
import { MapView } from './Map'
import { Face } from './Face'
import { useLife } from './lives'
import { Lookup } from './Lookup'
import { useForesight } from './record'
import { hero, together } from './pace'
import { usePlace } from './Return'
import { prepare } from './sheet'
import { SceneContext } from './Wood'
import './cloth.css'

export function Tree() {
  const query = useGraph()
  const { person_id } = useMember()
  if (!query.data) return <Awaited failed={query.isError}>Завантаження…</Awaited>
  if (!query.data.size) return <p>У дереві ще немає людей.</p>
  return <Explorer graph={query.data} initial={person_id} key={person_id} />
}

function Explorer({ graph, initial }: { graph: Graph; initial: string | null }) {
  const selection = useContext(TreeSelection)
  if (!selection) throw new Error('Tree workspace required')
  const scene = useContext(SceneContext)
  const [grows] = useState(() => scene.growing())
  const { chosen: id, pick, standAt } = usePlace(selection, grows)
  const set = useCallback(
    (next: string) => {
      const person = graph.get(next)
      if (!person) return
      void prepare(graph, person).then((wanted) => {
        if (wanted) pick(next)
      })
    },
    [graph, pick],
  )
  // Without a linked profile the tree still opens, on its best connected person.
  const current = focus(graph, id) ?? heart(graph)
  useForesight(graph, current)
  return (
    <div className="explore" data-near={!grows || undefined}>
      <h1>Родинне дерево</h1>
      {current ? <MapView graph={graph} current={current} pick={set} grows={grows} stand={standAt(current.id)} /> : <p>У дереві ще немає людей.</p>}
      <div className="tools">
        {initial && graph.has(initial) && id !== initial && (
          <button
            onClick={() => {
              set(initial)
            }}
          >
            До мене
          </button>
        )}
        <Lookup graph={graph} current={current} pick={set} />
      </div>
    </div>
  )
}
export function Portrait({ person }: { person: Node }) {
  const still = useReducedMotion()
  return (
    <motion.span
      aria-hidden
      {...(still ? {} : { layoutId: 'portrait-' + person.id })}
      transition={{ duration: hero, ease: together }}
    >
      <Face id={person.id} photo={useLife()(person.id).photo} />
    </motion.span>
  )
}
