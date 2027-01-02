import { Link } from '@tanstack/react-router'
import type { Graph } from './graph'
import { Linked } from './Linked'
import { tellerOf, type Memory } from './lore'
import './lore.css'

/** "Зі слів" whom and when. The name leads to the one who told it. */
function Teller({ head, graph }: { head: string; graph: Graph }) {
  const teller = tellerOf(graph, head)
  if (!teller) return <h3>{head}</h3>
  const at = head.indexOf(teller.name)
  return (
    <h3>
      {head.slice(0, at)}
      <Link to="/ui/person/$id" params={{ id: teller.id }}>
        {teller.name}
      </Link>
      {head.slice(at + teller.name.length)}
    </h3>
  )
}
function Remembered({ memory: { head, lines }, graph }: { memory: Memory; graph: Graph }) {
  return (
    <div className="memory-of">
      {head && <Teller head={head} graph={graph} />}
      {lines.map(({ words, quoted, aside }, i) =>
        quoted ? (
          <blockquote key={i}>
            «{words}»{aside && <small>{aside}</small>}
          </blockquote>
        ) : (
          <p key={i}>
            <Linked text={words} />
          </p>
        ),
      )}
    </div>
  )
}
/** The life told as one story. It stands by the portrait. */
export function LifeTold({ life }: { life: string[] }) {
  if (!life.length) return null
  return (
    <div className="lore">
      <div className="life">
        {life.map((line, i) => (
          <p key={i}>
            <Linked text={line} />
          </p>
        ))}
      </div>
    </div>
  )
}
/** The voices of the family. */
export function Memories({ memories, graph }: { memories: Memory[]; graph: Graph }) {
  if (!memories.length) return null
  return (
    <section className="wide" data-divide>
      <h2>Спогади родини</h2>
      <div className="lore">
        {memories.map((memory, i) => (
          <Remembered key={i} memory={memory} graph={graph} />
        ))}
      </div>
    </section>
  )
}
/** How it was found out. It closes the page and opens at a touch. */
export function Research({ research }: { research: string[] }) {
  if (!research.length) return null
  return (
    <section className="wide" data-divide>
      <details className="lore">
        <summary>
          <h2>Дослідження</h2>
        </summary>
        {research.map((line, i) => (
          <p key={i}>
            <Linked text={line} />
          </p>
        ))}
      </details>
    </section>
  )
}
