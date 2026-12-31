import { useEffect, useState } from 'react'
import { getBrowserClient } from '../auth/browser-client'
import type { Photograph } from './chapters'
import { cutOf, type Crop, type Size } from './crop'

/** A photograph of the archive, or a file from the device. */
export type Source = Photograph | File
export interface Picture extends Size {
  blob: Blob
  url: string
}
/** It did not arrive, or it did and the browser cannot read it. */
export type Trouble = 'lost' | 'unread'

/** Phones write down how they were held. The picture is turned the right way up. */
const decoded = (blob: Blob) => createImageBitmap(blob, { imageOrientation: 'from-image' })

async function fetched(from: Source) {
  if (from instanceof File) return from
  // A picture shown through a link would lock the canvas, so the bytes themselves are needed.
  const { data } = await getBrowserClient().storage.from('family-archive').download(from.path)
  return data
}
async function developed(from: Source): Promise<Omit<Picture, 'url'> | Trouble> {
  const blob = await fetched(from).catch(() => null)
  if (!blob) return 'lost'
  const bitmap = await decoded(blob).catch(() => null)
  if (!bitmap) return 'unread'
  const { width, height } = bitmap
  bitmap.close()
  return { blob, width, height }
}
/** Nothing is returned while the picture is on its way. */
export function usePicture(from: Source): Picture | Trouble | undefined {
  const [made, make] = useState<{ from: Source; result: Picture | Trouble }>()
  useEffect(() => {
    let gone = false
    let url: string | undefined
    void developed(from).then((result) => {
      if (gone) return
      if (typeof result === 'string') {
        make({ from, result })
        return
      }
      url = URL.createObjectURL(result.blob)
      make({ from, result: { ...result, url } })
    })
    return () => {
      gone = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [from])
  return made?.from === from ? made.result : undefined
}
/** Cuts the chosen square out. It is encoded without loss, because storing it encodes it once more. */
export async function cut({ blob, width, height }: Picture, crop: Crop) {
  const { x, y, side, out } = cutOf({ width, height }, crop)
  const bitmap = await decoded(blob)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = out
  const pen = canvas.getContext('2d')
  if (pen) {
    pen.imageSmoothingQuality = 'high'
    // A see-through picture would turn black as a JPEG.
    pen.fillStyle = '#f4eee2'
    pen.fillRect(0, 0, out, out)
    pen.drawImage(bitmap, x, y, side, side, 0, 0, out, out)
  }
  bitmap.close()
  const file =
    pen &&
    (await new Promise<Blob | null>((done) => {
      canvas.toBlob(done, 'image/png')
    }))
  if (!file) throw new Error('Portrait not cut')
  return new File([file], 'portrait.png', { type: 'image/png' })
}
