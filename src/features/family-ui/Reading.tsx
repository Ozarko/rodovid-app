import './reading.css'
import { aroundOf, doubt, inTongues, readBy, wordsOf, type Reading } from './readings'

function Words({ text }: { text: string }) {
  return wordsOf(text).map(({ text: words, unsure }, i) =>
    unsure ? (
      <span key={i} className="unsure" title="Читається непевно">
        {words}
        <sup>?</sup>
      </span>
    ) : (
      words
    ),
  )
}
interface Told {
  reading: Reading
  fits: string
}
/** The record in Ukrainian, with everything one should know before trusting it. */
export function Record({ reading, fits }: Told) {
  return (
    <div className="reading">
      <Caution fits={fits} />
      <Text reading={reading} />
    </div>
  )
}
function Caution({ fits }: Pick<Told, 'fits'>) {
  const caution = doubt(fits)
  return caution && <p className="caution">{caution}</p>
}
function Text({ reading }: Pick<Told, 'reading'>) {
  return (
    <>
      <blockquote>
        <Words text={reading.translation} />
      </blockquote>
      {reading.note && <p>{reading.note}</p>}
      <Around reading={reading} />
      <p className="hand">{readBy(reading)}</p>
    </>
  )
}
function Around({ reading }: Pick<Told, 'reading'>) {
  const around = aroundOf(reading.reading_details)
  if (!around.length) return null
  return (
    <dl>
      {around.map(({ name, words }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            <Words text={words} />
          </dd>
        </div>
      ))}
    </dl>
  )
}
export function Original({ reading: { original, languages } }: Pick<Told, 'reading'>) {
  return (
    <details className="reading">
      <summary>Оригінал {inTongues(languages)}</summary>
      <blockquote lang={languages.length === 1 ? languages[0] : undefined}>
        <Words text={original} />
      </blockquote>
    </details>
  )
}
/** The same words where they have been told already, or where they are about somebody else. */
export function Folded({ reading, fits }: Told) {
  return (
    <div className="reading">
      <Caution fits={fits} />
      <details className="reading">
        <summary>Прочитати запис</summary>
        <Text reading={reading} />
        <Original reading={reading} />
      </details>
    </div>
  )
}
