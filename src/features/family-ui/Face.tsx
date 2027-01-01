import { memo, useState } from 'react'
import { Motif } from './Motif'
import { threadOf } from './stitch'
import { useTradition } from './tradition'

/** A round photograph, or the stitched sign of a person whose photograph is not here yet. */
export const Face = memo(function Face({
  id,
  photo,
  past = false,
  chosen = false,
}: {
  id: string
  photo: string | undefined
  past?: boolean | undefined
  chosen?: boolean
}) {
  const [broken, setBroken] = useState<string>()
  const dyes = threadOf(id, useTradition(id)).join(' ')
  const pictured = photo && photo !== broken
  return (
    <span className="face" data-dyes={dyes} data-photo={pictured ? true : undefined} data-past={past || undefined}>
      {pictured ? (
        <img
          src={photo}
          alt=""
          draggable={false}
          decoding="async"
          onError={() => {
            setBroken(photo)
          }}
        />
      ) : (
        <Motif id={id} sew={chosen} />
      )}
    </span>
  )
})
