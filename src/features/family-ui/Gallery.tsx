import { useState } from 'react'
import type { Photograph } from './chapters'
import { Closer } from './Closer'
import { smallCopy } from './life'
import { said, useLinks } from './links'
import { inWords } from './proposal'
import './papers.css'

interface SightProps {
  name: string
  photo: Photograph
  src: string | undefined
  open: () => void
}
const Small = ({ src }: { src: string | undefined }) =>
  src && <img src={src} alt="" loading="lazy" decoding="async" draggable={false} />

/** A document lies as a sheet, with the words about it beside it: a small page alone tells nothing. */
function Sheet({ name, photo: one, src, open }: SightProps) {
  const { photo, taken } = one
  const words = photo?.description ?? taken ?? 'Документ'
  const when = photo?.date_text ? inWords(photo.date_text) : ''
  return (
    <li>
      <button aria-label={`${said(name, one)}. Роздивитися`} onClick={open}>
        <span className="leaf">
          <Small src={src} />
        </span>
        <span>
          <b>{words}</b>
          {when && !words.includes(when) && <small>{when}</small>}
          <em>Роздивитися</em>
        </span>
      </button>
    </li>
  )
}
/** Photographs are simply there, and documents lie under them. A click brings one closer, uncropped. */
export function Gallery({ name, photos }: { name: string; photos: Photograph[] }) {
  const links = useLinks(photos.map(({ path }) => smallCopy(path)))
  const [at, open] = useState<number>()
  const all = photos.map((photo, i) => ({
    ...{ name, photo, src: links?.get(smallCopy(photo.path)) },
    open: () => {
      open(i)
    },
  }))
  const papers = all.filter(({ photo }) => photo.photo?.kind === 'document')
  const pictures = all.filter((one) => !papers.includes(one))
  return (
    <>
      {pictures.length > 0 && (
        <div className="gallery" data-count={Math.min(pictures.length, 5)}>
          {pictures.map(({ photo, src, open }) => (
            <button key={photo.path} aria-label={`${said(name, photo)}. Збільшити`} onClick={open}>
              <Small src={src} />
            </button>
          ))}
        </div>
      )}
      {papers.length > 0 && (
        <ul className="papers">
          {papers.map((one) => (
            <Sheet key={one.photo.path} {...one} />
          ))}
        </ul>
      )}
      {at !== undefined && <Closer name={name} photos={photos} at={at} go={open} previews={links} />}
    </>
  )
}
