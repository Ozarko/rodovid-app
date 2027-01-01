import { useEffect, useState } from 'react'
import { Sign } from './Act'

/** Shows a file of this device. A picture the browser cannot draw is refused at once, not after the form is filled. */
export function useSource(file: File | undefined) {
  const [src, show] = useState<string>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (!file) return
    const link = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      show(link)
      fail(false)
    }
    image.onerror = () => {
      show(undefined)
      fail(true)
    }
    image.src = link
    return () => {
      image.onload = image.onerror = null
      URL.revokeObjectURL(link)
    }
  }, [file])
  return { src, failed }
}
export function Picker({ children, choose }: { children: string; choose: (file: File | undefined) => void }) {
  return (
    <label className="pick">
      <Sign sign="picture" />
      {children}
      <input
        type="file"
        accept="image/*"
        onChange={({ target }) => {
          choose(target.files?.[0])
          target.value = ''
        }}
      />
    </label>
  )
}
