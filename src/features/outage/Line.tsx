import { useQueryClient } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { getBrowserClient } from '../auth/browser-client'
import { Hint } from './Hint'
import { again, useReturn, useWatch } from './return'
import { troubleOf } from './trouble'
import { watch } from './watch'
import { words } from './words'
import './outage.css'

/** The browser itself says when it has no network, and when a part of the site is missing. */
function useSigns() {
  const cache = useQueryClient()
  useEffect(() => {
    const stop = new AbortController()
    const { signal } = stop
    const lost = () => {
      watch.out('offline')
    }
    if (!navigator.onLine) lost()
    addEventListener('offline', lost, { signal })
    addEventListener('online', () => void again(cache), { signal })
    addEventListener(
      'vite:preloadError',
      (event) => {
        const online = navigator.onLine
        if (troubleOf({ thrown: event.payload, online }) === 'stale') watch.stale()
        if (online) return
        // Without the network a reload would lose the whole page, so the router must not try one.
        event.preventDefault()
        watch.missed()
      },
      { signal },
    )
    return () => {
      stop.abort()
    }
  }, [cache])
}
/** Once the archive is back, whatever failed meanwhile is read, and a session that could not be renewed is. */
function useRecovery(out: boolean) {
  const cache = useQueryClient()
  const was = useRef(false)
  useEffect(() => {
    if (was.current && !out) {
      void getBrowserClient().auth.getSession()
      void again(cache)
    }
    was.current = out
  }, [cache, out])
}
/** The page learns how much of it the line takes, so nothing is left under it. */
function measure(line: HTMLParagraphElement | null) {
  if (!line) return
  const size = new ResizeObserver(() => {
    document.documentElement.style.setProperty('--outage', `${String(line.offsetHeight)}px`)
  })
  size.observe(line)
  return () => {
    size.disconnect()
  }
}
/** One line under everything that has already been read. Where nothing has, a page says the same instead of it. */
export function Line() {
  const cache = useQueryClient()
  const { outage, stale, trying } = useWatch()
  const cover = useLocation({ select: (l) => l.pathname === '/' })
  useSigns()
  useRecovery(!!outage)
  useReturn(outage)
  const what = outage ?? (stale ? 'stale' : undefined)
  return (
    <div className="outage-line" role="status">
      {what && (
        <p ref={measure}>
          <span>{cover && outage ? `${words[outage].title}.` : words[what].short}</span>{' '}
          {outage ? (
            <button type="button" disabled={trying} onClick={() => void again(cache)}>
              {trying ? 'Перевіряю…' : 'Спробувати ще раз'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                location.reload()
              }}
            >
              Оновити
            </button>
          )}
          <Hint trouble={what} />
        </p>
      )}
    </div>
  )
}
