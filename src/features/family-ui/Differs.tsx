import { Fragment, type ReactNode } from 'react'
import { toldOf, type Differing } from './discord'

/** Brings the reader to the words of a record. Where they are told in full comes first. */
function openRecord(reading: string) {
  const places = [...document.querySelectorAll<HTMLElement>('[data-readings]')].filter((one) =>
    one.dataset.readings?.split(' ').includes(reading),
  )
  const place = places.find((one) => one.dataset.told === '') ?? places[0]
  if (!place) return
  const folded = place.dataset.told === '' ? null : place.querySelector('details')
  if (folded) folded.open = true
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  place.focus({ preventScroll: true })
  place.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
}
function Way({ to, children }: { to: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => {
        openRecord(to)
      }}
    >
      {children}
    </button>
  )
}
/** A quiet line beside an event whose record counts the years otherwise. */
export function Differs({ all }: { all: Differing[] }) {
  return all.map((one) => {
    const { record, claim, other, expected } = toldOf(one)
    return (
      <p key={one.reading} className="differs">
        У <Way to={one.reading}>{record}</Way> {claim}{' '}
        {one.other && (
          <Fragment>
            <Way to={one.other.reading}>{other}</Way>{' '}
          </Fragment>
        )}
        {expected}
      </p>
    )
  })
}
