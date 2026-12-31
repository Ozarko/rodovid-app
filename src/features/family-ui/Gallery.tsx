import { useState } from 'react'
import type { Photograph } from './chapters'
import { Closer } from './Closer'
import { smallCopy } from './life'
import { said, useLinks } from './links'

/** Photographs are simply there. A click brings one closer, uncropped. */
export function Gallery({ name, photos }: { name: string; photos: Photograph[] }) {
  const links = useLinks(photos.map(({ path }) => smallCopy(path)))
  const [at, open] = useState<number>()
  return (
    <div className="gallery" data-count={Math.min(photos.length, 5)}>
      {photos.map((photo, i) => (
        <button
          key={photo.path}
          data-paper={photo.photo?.kind === 'document' || undefined}
          aria-label={`${said(name, photo)}. Збільшити`}
          onClick={() => {
            open(i)
          }}
        >
          {links?.get(smallCopy(photo.path)) && (
            <img src={links.get(smallCopy(photo.path))} alt="" loading="lazy" decoding="async" draggable={false} />
          )}
        </button>
      ))}
      {at !== undefined && <Closer name={name} photos={photos} at={at} go={open} previews={links} />}
    </div>
  )
}
