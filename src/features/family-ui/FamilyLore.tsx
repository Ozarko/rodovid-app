import { Link } from '@tanstack/react-router'
import type { Graph } from './graph'
import { Linked } from './Linked'
import { tellerOf, type Lore, type Memory } from './lore'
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
/** The life is read first, then the voices of the family. How it was found out opens at a touch. */
export function FamilyLore({ lore: { life, memories, research }, graph }: { lore: Lore; graph: Graph }) {
  return (
    <div className="lore">
      {life.length > 0 && (
        <section className="life">
          {life.map((line, i) => (
            <p key={i}>
              <Linked text={line} />
            </p>
          ))}
        </section>
      )}
      {memories.length > 0 && (
        <section>
          <h2>Спогади родини</h2>
          {memories.map((memory, i) => (
            <Remembered key={i} memory={memory} graph={graph} />
          ))}
        </section>
      )}
      {research.length > 0 && (
        <details>
          <summary>Дослідження</summary>
          {research.map((line, i) => (
            <p key={i}>
              <Linked text={line} />
            </p>
          ))}
        </details>
      )}
    </div>
  )
}
