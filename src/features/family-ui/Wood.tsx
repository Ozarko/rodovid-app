import {
  createContext,
  useContext,
  useLayoutEffect,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useLocation } from '@tanstack/react-router'
import { useAfterimage } from './afterimage'
import { Sky } from './Nest'
import { Swallow } from './Swallow'
import { controller } from './scene'
import './atlas.css'
export const SceneContext = createContext(controller())
interface Player {
  canvas: RefObject<HTMLCanvasElement | null>
  paused: boolean
  pause: (value: boolean) => void
}
const Playback = createContext<(Player & { done: boolean | null }) | null>(null)
export function Wood() {
  const playback = useContext(Playback)
  return playback && playback.done !== null ? <Controls {...playback} done={playback.done} /> : null
}
export function World({ children }: { children: ReactNode }) {
  const [scene] = useState(controller)
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const art = useRef<SVGSVGElement>(null)
  const [paused, pause] = useState(false)
  const [done, finished] = useState<boolean | null>(null)
  const path = useLocation({ select: (l) => l.pathname })
  useLayoutEffect(() => {
    // Every address is served with the first screen already drawn, and React leaves its attributes as they came.
    if (host.current) host.current.dataset.cover = String(path === '/')
    scene.route(path)
  }, [scene, path])
  useAfterimage(path)
  useEffect(() => {
    let closed = false,
      stop: (() => void) | undefined
    void import('./woodland').then(({ grow }) => {
      if (!closed && canvas.current && art.current) stop = grow(canvas.current, art.current, scene, finished)
    })
    return () => {
      closed = true
      stop?.()
    }
  }, [scene])
  return (
    <SceneContext.Provider value={scene}>
      <div ref={host} aria-hidden className="wood" data-cover={path === '/'} hidden={path !== '/' && !path.startsWith('/ui')}>
        <canvas ref={canvas} />
        <Swallow ref={art} />
      </div>
      <Sky />
      <Playback.Provider value={{ canvas, done, paused, pause }}>{children}</Playback.Provider>
    </SceneContext.Provider>
  )
}
function Controls({ canvas, done, paused, pause }: Player & { done: boolean }) {
  return (
    <>
      <button
        type="button"
        className="weave-control"
        style={{ width: 44, marginRight: 132 }}
        aria-label={paused ? 'Продовжити анімацію' : 'Призупинити анімацію'}
        onClick={() => {
          pause(!paused)
          canvas.current?.dispatchEvent(new Event('pause-weave'))
        }}
      >
        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
          <path d={paused ? 'M4 2L14 8L4 14Z' : 'M4 2h3v12H4zM9 2h3v12H9z'} />
        </svg>
      </button>
      <button
        type="button"
        className="weave-control"
        onClick={() => {
          if (paused && done) {
            pause(false)
            canvas.current?.dispatchEvent(new Event('pause-weave'))
          }
          canvas.current?.dispatchEvent(new Event('weave'))
        }}
      >
        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d={done ? 'M2 7a6 6 0 1 1 1 5M2 2v5h5' : 'M3 3l7 5-7 5zM13 3v10'} />
        </svg>
        {done ? 'Повторити' : 'Пропустити'}
      </button>
    </>
  )
}
