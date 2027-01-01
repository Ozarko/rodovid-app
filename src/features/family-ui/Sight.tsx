import { Link } from '@tanstack/react-router'
import { useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import type { Photograph } from './chapters'
import { useGraph } from './data'
import type { Photo, Tag } from './extras'
import { inWords } from './proposal'
import { Waiting } from './Waiting'

function useNameOf() {
  const graph = useGraph().data
  return ({ id, name }: Tag) => name ?? graph?.get(id ?? '')?.display_name ?? 'людина не в дереві'
}
/** The names right on the faces. */
function Labels({ people }: { people: Tag[] }) {
  const nameOf = useNameOf()
  return people.map(
    (tag) =>
      tag.x !== null &&
      tag.y !== null && (
        <span
          key={tag.id ?? tag.name}
          className="facemark"
          style={{ left: `${String(tag.x * 100)}%`, top: `${String(tag.y * 100)}%` }}
        >
          <span>{nameOf(tag)}</span>
        </span>
      ),
  )
}
interface SightProps {
  src: string | undefined
  alt: string
  /** Whose names are shown on the picture now. */
  people: Tag[]
}
/** The whole picture, and at a touch its real size, with the touched place in the middle. */
export function Sight({ src, alt, people }: SightProps) {
  const [near, come] = useState(false)
  const sheet = useRef<HTMLElement>(null)
  const zoom = ({ currentTarget: picture, clientX, clientY, detail }: MouseEvent<HTMLButtonElement>) => {
    const box = picture.getBoundingClientRect()
    // The keyboard touches no place, so it comes closer to the middle.
    const [x, y] = detail ? [(clientX - box.left) / box.width, (clientY - box.top) / box.height] : [0.5, 0.5]
    flushSync(() => {
      come(!near)
    })
    const { clientWidth = 0, clientHeight = 0 } = sheet.current ?? {}
    sheet.current?.scrollTo(x * picture.offsetWidth - clientWidth / 2, y * picture.offsetHeight - clientHeight / 2)
  }
  return (
    <figure ref={sheet} data-near={near || undefined}>
      <button className="zoom" title={near ? 'Уся світлина' : 'Ближче'} aria-pressed={near} onClick={zoom}>
        <img src={src} alt={alt} draggable={false} />
        <Labels people={people} />
      </button>
    </figure>
  )
}
function People({ photo: { people, kind }, close }: { photo: Photo; close: () => void }) {
  const nameOf = useNameOf()
  const graph = useGraph().data
  if (!people.length) return null
  return (
    <p className="who">
      {kind === 'document' ? 'У документі: ' : 'На фото: '}
      {people.map((tag, i) => (
        <span key={tag.id ?? tag.name}>
          {i > 0 && ', '}
          {tag.id && graph?.has(tag.id) ? (
            <Link to="/ui/person/$id" params={{ id: tag.id }} onClick={close}>
              {nameOf(tag)}
            </Link>
          ) : (
            nameOf(tag)
          )}
        </span>
      ))}
    </p>
  )
}
/** When it was taken, unless the description is the same words. */
function whenOf({ photo, taken }: Photograph) {
  const when = taken ?? inWords(photo?.date_text)
  return photo?.description?.includes(when) ? '' : when
}
export function Caption({ shown, close }: { shown: Photograph; close: () => void }) {
  const { photo } = shown
  const when = whenOf(shown)
  return (
    <div className="caption">
      {photo?.description && <p>{photo.description}</p>}
      {when && <p>{when}</p>}
      {photo && (
        <>
          <People photo={photo} close={close} />
          <Waiting of={({ proposal }) => proposal.kind === 'photo' && proposal.changes.id === photo.id} />
        </>
      )}
    </div>
  )
}
