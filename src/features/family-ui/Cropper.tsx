import { useEffect, useId, useRef, type Dispatch, type KeyboardEvent, type RefObject, type SetStateAction } from 'react'
import { closest, dragged, moved, placed, zoomed, type Crop, type Point } from './crop'
import type { Picture } from './darkroom'

type Change = Dispatch<SetStateAction<Crop>>
const spot = (el: HTMLElement, { clientX, clientY }: MouseEvent): Point => {
  const { left, top, width, height } = el.getBoundingClientRect()
  return { x: (clientX - left) / width - 0.5, y: (clientY - top) / height - 0.5 }
}
/** One finger or the mouse drags the picture, two fingers spread it. */
function useFingers(frame: RefObject<HTMLElement | null>, picture: Picture, change: Change) {
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const stop = new AbortController()
    const { signal } = stop
    const fingers = new Map<number, Point>()
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || fingers.size > 1) return
      el.setPointerCapture(event.pointerId)
      fingers.set(event.pointerId, spot(el, event))
    }
    const move = (event: PointerEvent) => {
      if (!fingers.has(event.pointerId)) return
      const before = [...fingers.values()]
      fingers.set(event.pointerId, spot(el, event))
      const after = [...fingers.values()]
      change((crop) => dragged(picture, crop, before, after))
    }
    const up = ({ pointerId }: PointerEvent) => {
      fingers.delete(pointerId)
    }
    el.addEventListener('pointerdown', down, { signal })
    el.addEventListener('pointermove', move, { signal })
    el.addEventListener('lostpointercapture', up, { signal })
    return () => {
      stop.abort()
    }
  }, [frame, picture, change])
}
/** React listens to the wheel passively, and then the page would scroll as well. */
function useWheel(frame: RefObject<HTMLElement | null>, picture: Picture, change: Change) {
  useEffect(() => {
    const el = frame.current
    const turn = (event: WheelEvent) => {
      if (!el) return
      event.preventDefault()
      const by = event.deltaY * (event.deltaMode ? 16 : 1)
      const at = spot(el, event)
      change((crop) => zoomed(picture, crop, crop.zoom * Math.exp(-by * 0.002), at))
    }
    el?.addEventListener('wheel', turn, { passive: false })
    return () => el?.removeEventListener('wheel', turn)
  }, [frame, picture, change])
}
const hundredths = (part: number) => Math.round(part * 100)
const step = 0.04
const ways: Record<string, Point> = {
  ArrowLeft: { x: -step, y: 0 },
  ArrowRight: { x: step, y: 0 },
  ArrowUp: { x: 0, y: -step },
  ArrowDown: { x: 0, y: step },
}
interface CropperProps {
  picture: Picture
  crop: Crop
  change: Change
}
/** A picture under a round frame, the same as the face will have in the tree. For a screen reader it is a slider with two ways. */
export function Cropper({ picture, crop, change }: CropperProps) {
  const frame = useRef<HTMLDivElement>(null)
  const hint = useId()
  useFingers(frame, picture, change)
  useWheel(frame, picture, change)
  const press = (event: KeyboardEvent) => {
    const way = ways[event.key]
    if (!way) return
    event.preventDefault()
    change((crop) => moved(picture, crop, way))
  }
  const { width, height, left, top } = placed(picture, crop)
  const most = closest(picture)
  const share = (part: number) => `${String(part)}%`
  return (
    <>
      <div
        ref={frame}
        className="frame"
        role="slider"
        aria-label="Місце світлини в колі"
        aria-valuenow={hundredths(crop.x)}
        aria-valuetext={`${String(hundredths(crop.x))} % зліва, ${String(hundredths(crop.y))} % згори`}
        aria-describedby={hint}
        tabIndex={0}
        onKeyDown={press}
      >
        <img
          src={picture.url}
          alt=""
          draggable={false}
          style={{ width: share(width), height: share(height), left: share(left), top: share(top) }}
        />
      </div>
      <p id={hint} className="fine">
        Пересувайте світлину пальцем, мишкою або стрілками на клавіатурі.
      </p>
      <label className="nearer">
        Наблизити
        <input
          type="range"
          min={1}
          max={most}
          step={0.01}
          value={crop.zoom}
          disabled={most <= 1}
          aria-valuetext={`${String(hundredths(crop.zoom))} %`}
          onChange={({ target }) => {
            const zoom = target.valueAsNumber
            change((crop) => zoomed(picture, crop, zoom))
          }}
        />
      </label>
    </>
  )
}
