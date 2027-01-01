import { useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { useLinks } from './links'
import type { LandMap } from './villages'
import './land.css'

/** The old map lies over the modern one, and is cut at the border. */
function Sheet({ map: { title, old_title, old_path, now_path }, border }: { map: LandMap; border: number }) {
  const links = useLinks([now_path, ...(old_path ? [old_path] : [])])
  const old = old_path ? links?.get(old_path) : undefined
  return (
    <div className="sheet" style={{ '--border': `${String(border)}%` } as CSSProperties}>
      <img src={links?.get(now_path)} alt={`${title}, сучасна карта`} draggable={false} />
      {old && (
        <>
          <img className="old" src={old} alt={`${title}, ${old_title ?? ''}`} draggable={false} />
          <i />
        </>
      )}
    </div>
  )
}
/** One land long ago and now. The border between the two maps is moved by hand, and both can be seen closer. */
export function Atlas({ map }: { map: LandMap }) {
  const { old_title, width, height, credit } = map
  const [border, move] = useState(50)
  const [near, come] = useState(false)
  const land = useRef<HTMLDivElement>(null)
  const closer = () => {
    flushSync(() => {
      come(!near)
    })
    const { scrollWidth = 0, clientWidth = 0, scrollHeight = 0, clientHeight = 0 } = land.current ?? {}
    land.current?.scrollTo((scrollWidth - clientWidth) / 2, (scrollHeight - clientHeight) / 2)
  }
  return (
    <figure className="atlas" style={{ '--ratio': width / height } as CSSProperties}>
      <div
        className="land"
        ref={land}
        style={{ aspectRatio: `${String(width)} / ${String(height)}` }}
        {...(near && {
          'data-near': true,
          'data-lenis-prevent': true,
          tabIndex: 0,
          role: 'group',
          'aria-label': 'Карта зблизька',
        })}
      >
        <Sheet map={map} border={border} />
      </div>
      <div className="hands">
        {old_title && (
          <label>
            <span>{old_title}</span>
            <input
              type="range"
              min="0"
              max="100"
              value={border}
              aria-label="Межа між старою і сучасною картою"
              onChange={({ target }) => {
                move(Number(target.value))
              }}
            />
            <span>Тепер</span>
          </label>
        )}
        <button type="button" aria-pressed={near} onClick={closer}>
          {near ? 'Уся карта' : 'Ближче'}
        </button>
      </div>
      <figcaption>{credit}</figcaption>
    </figure>
  )
}
