import { motion, useReducedMotion } from 'motion/react'
import { useContext, useState, useRef } from 'react'
import { Link } from '@tanstack/react-router'

import { useGraph } from './data'
import { TreeSelection, useMember } from './member'
import { focus } from './graph'
import type { Graph, Node } from './graph'
import { MapView } from './Map'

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
  const [id, set] = selection
  const current = focus(graph, id)
  const [expanded, expand] = useState(false)

  function pick(next: string) {
    set(next)
    expand(true)
    requestAnimationFrame(() => {
      const panel = document.querySelector<HTMLElement>('.explore aside')
      panel?.scrollTo(0, 0)
      panel?.querySelector('a')?.focus({ preventScroll: true })
    })
  }
  return (
    <div className="explore">
      <div className="tools">
        <h1>Родинне дерево</h1>
        <Lookup graph={graph} current={current} pick={pick} />
        {initial && graph.has(initial) && id !== initial && (
          <button
            onClick={() => {
              pick(initial)
            }}
          >
            До мене
          </button>
        )}
      </div>
      {current ? (
        <>
          <MapView graph={graph} current={current} pick={pick} />
          <Details graph={graph} current={current} pick={pick} expanded={expanded} expand={expand} />
        </>
      ) : (
        <p>Особистий профіль не прив’язано. Виберіть людину зі списку.</p>
      )}
    </div>
  )
}
interface SelectionProps {
  graph: Graph
  current: Node
  pick: (id: string) => void
}
function Details({
  graph,
  current,
  pick,
  expanded,
  expand,
}: SelectionProps & { expanded: boolean; expand: (value: boolean) => void }) {
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <aside
      aria-label="Відомості про людину"
      data-expanded={expanded}
      onKeyDownCapture={(e) => {
        if (e.key === 'Escape') {
          expand(false)
          toggle.current?.focus()
        }
      }}
    >
      <button
        className="disclose"
        ref={toggle}
        aria-expanded={expanded}
        aria-controls="kin"
        onClick={() => {
          expand(!expanded)
        }}
      >
        <span>{current.display_name}</span>
        {expanded ? 'Згорнути' : 'Деталі'}
      </button>
      <Kin graph={graph} current={current} pick={pick} />
    </aside>
  )
}
function Kin({ graph, current, pick }: SelectionProps) {
  return (
    <div id="kin">
      <div className="identity">
        <Portrait person={current} />
        <h2>{current.display_name}</h2>
      </div>
      <Link to="/ui/person/$id" params={{ id: current.id }}>
        Відкрити профіль <span aria-hidden>↗</span>
      </Link>
      <p>Родинні зв’язки · {current.parents.size + current.partners.size + current.children.size}</p>
      <Relations graph={graph} current={current} pick={pick} />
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
          {duplicates.has(p.display_name) && <small> · {p.id}</small>}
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
export function Relations({ graph, current, pick }: { graph: Graph; current: Node; pick?: (id: string) => void }) {
  const groups = [
    ['Батьки', current.parents],
    ['Подружжя', current.partners],
    ['Діти', current.children],
  ] as const
  return groups.map(([title, ids]) => (
    <section key={title}>
      <h3>{title}</h3>
      {!ids.size && <p>Немає записів</p>}
      {[...ids].map((id) => {
        const name = graph.get(id)?.display_name
        return pick ? (
          <button
            key={id}
            onClick={() => {
              pick(id)
            }}
          >
            {name}
          </button>
        ) : (
          <p key={id}>
            <Link to="/ui/person/$id" params={{ id }}>
              {name}
            </Link>
          </p>
        )
      })}
    </section>
  ))
}

export function Portrait({ person }: { person: Node }) {
  const still = useReducedMotion()
  return (
    <motion.span
      aria-hidden
      {...(still ? {} : { layoutId: 'portrait-' + person.id })}
      transition={{ duration: 0.32, ease: 'easeOut' }}
    >
      {Array.from(person.display_name.trim())[0]}
    </motion.span>
  )
}
