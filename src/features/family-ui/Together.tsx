import { Link } from '@tanstack/react-router'
import './together.css'
import { placeInWords } from './chapters'
import type { Shared } from './shared'

/** What the family lived through together. Each line leads to the relative whose record it is. */
export function Together({ shared, first }: { shared: Shared[]; first: boolean }) {
  return (
    <section className="passage together" data-divide={first ? undefined : true}>
      <ul>
        {shared.map(({ key, id, name, words, year, date, place }) => (
          <li key={key}>
            <span className="when">{year}</span>
            <p>
              {words}{' '}
              <Link to="/ui/person/$id" params={{ id }}>
                {name}
              </Link>
              <small>{[date, placeInWords(place)].filter(Boolean).join(', ')}</small>
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
