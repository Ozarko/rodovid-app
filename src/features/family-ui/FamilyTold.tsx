import { count } from './books'
import { Linked } from './Linked'
import type { Talk } from './told'

const sayings = ['вислів', 'вислови', 'висловів'] as const

/** What the family tells of a person. The retelling is read at once, every word as it was said opens below. */
export function FamilyTold({ tales, talks }: { tales: string[]; talks: Talk[] }) {
  if (!tales.length && !talks.length) return null
  const all = talks.reduce((sum, talk) => sum + talk.sayings.length, 0)
  return (
    <section className="wide told" data-divide>
      <h2>Розповідає родина</h2>
      <p className="basis">Документа про це немає.</p>
      {tales.map((tale, i) => (
        <p key={i}>
          <Linked text={tale} />
        </p>
      ))}
      {all > 0 && (
        <details>
          <summary>Дослівно: {count(all, [...sayings])}</summary>
          {talks.map((talk, i) => (
            <figure key={i}>
              {talk.sayings.map(({ words, when }, j) => (
                <blockquote key={j}>
                  «{words}»{when && <small>{when}</small>}
                </blockquote>
              ))}
              {talk.by && (
                <figcaption>
                  <Linked text={talk.by} />
                </figcaption>
              )}
            </figure>
          ))}
        </details>
      )}
    </section>
  )
}
