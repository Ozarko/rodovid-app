import { getBrowserClient } from '../auth/browser-client'
import { smallCopy } from './life'

const archive = () => getBrowserClient().storage.from('family-archive')

async function copyOf(picture: ImageBitmap, longest: number) {
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height)
  const encode = (type: string) =>
    new Promise<Blob | null>((done) => {
      canvas.toBlob(done, type, 0.84)
    })
  const webp = await encode('image/webp')
  // Some browsers cannot write WebP and silently answer with a much larger PNG.
  const blob = webp?.type === 'image/webp' ? webp : await encode('image/jpeg')
  if (!blob) throw new Error('Picture not encoded')
  return blob
}
/** Drawing a picture anew makes it light and leaves out what the camera wrote into it, the place included. */
async function copies(file: File) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const both = [await copyOf(picture, 2400), await copyOf(picture, 480)] as const
  picture.close()
  return both
}
export async function withdraw(paths: string[]) {
  if (paths.length) await archive().remove(paths.flatMap((path) => [path, smallCopy(path)]))
}
async function store(path: string, body: Blob) {
  const { error } = await archive().upload(path, body, { contentType: body.type, cacheControl: '31536000' })
  if (error) throw new Error('Picture not stored')
}
/** Puts pictures into the folder of their author. Others see them only after approval. */
export async function propose(files: File[], userId: string) {
  const paths: string[] = []
  try {
    for (const file of files) {
      const [full, small] = await copies(file)
      const path = `proposals/${userId}/${crypto.randomUUID()}/full.${full.type === 'image/webp' ? 'webp' : 'jpg'}`
      paths.push(path)
      await Promise.all([store(path, full), store(smallCopy(path), small)])
    }
    return paths
  } catch (error) {
    await withdraw(paths)
    throw error
  }
}
