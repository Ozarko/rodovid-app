import { motion, useReducedMotion } from 'motion/react'
import { useContext, useState, useRef } from 'react'

import { useGraph } from './data'
import { TreeSelection, useMember } from './member'
import { focus, heart, kinHint } from './graph'
import type { Graph, Node } from './graph'
import { MapView } from './Map'
import { Face } from './Face'
import { useLife } from './lives'
import { useForesight } from './record'
import { hero, together } from './pace'
import { usePlace } from './Return'
import { SceneContext } from './Wood'
import './cloth.css'

export function Tree() {
  const query = useGraph()
  const { person_id } = useMember()
  if (query.isError) return <p role="alert">Не вдалося завантажити або перевірити зв’язки.</p>
  if (!query.data) return <p role="status">Завантаження…</p>
  if (!query.data.size) return <p>У дереві ще немає людей.</p>
  return <Explorer graph={query.data} initial={person_id} key={person_id} />
}

function Explorer({ graph, initial }: { graph: Graph; initial: string | null }) {
  const selection = useContext(TreeSelection)
  if (!selection) throw new Error('Tree workspace required')
  const scene = useContext(SceneContext)
  const [grows] = useState(() => scene.growing())
  const { chosen: id, pick: set, standAt } = usePlace(selection, grows)
  // Without a linked profile the tree still opens, on its best connected person.
  const current = focus(graph, id) ?? heart(graph)
  useForesight(current)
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
function Matches({ graph, term, pick }: { graph: Graph; term: string; pick: (id: string) => void }) {
  const names = new Set<string>()
  const duplicates = new Set<string>()
  const results = [...graph.values()].filter((p) => p.display_name.toLowerCase().includes(term.trim().toLowerCase()))
  for (const p of results) {
    if (names.has(p.display_name)) duplicates.add(p.display_name)
    names.add(p.display_name)
  }
  return (
    <div className="results">
      <p role="status">
        Знайдено {results.length} з {graph.size}
      </p>
      {results.map((p) => (
        <button
          key={p.id}
          onClick={() => {
            pick(p.id)
          }}
        >
          {p.display_name}
          {duplicates.has(p.display_name) && <small>{kinHint(graph, p)}</small>}
        </button>
      ))}
    </div>
  )
}
function Lookup({ graph, current, pick }: { graph: Graph; current: Node | undefined; pick: (id: string) => void }) {
  const [term, search] = useState('')
  const [open, show] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  function reveal() {
    show(true)
  }
  return (
    <search
      className="lookup"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false)
      }}
      onKeyDownCapture={(e) => {
        if (e.key === 'Escape') {
          input.current?.focus()
          show(false)
          search('')
        }
      }}
    >
      <input
        ref={input}
        type="search"
        placeholder="Знайти людину"
        aria-label="Знайти людину"
        value={term}
        onFocus={reveal}
        onClick={reveal}
        onChange={(e) => {
          search(e.target.value)
          show(true)
        }}
      />
      {(open || !current) && (
        <Matches
          graph={graph}
          term={term}
          pick={(id) => {
            search('')
            show(false)
            pick(id)
          }}
        />
      )}
    </search>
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
