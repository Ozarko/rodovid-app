import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { getBrowserClient } from '../auth/browser-client'
import { Hint } from './Hint'
import { again, useReturn, useWatch } from './return'
import type { Trouble } from './trouble'
import { words } from './words'
import './outage.css'

/** Two ends of one thread that do not meet. */
function Parted() {
  return (
    <svg aria-hidden className="parted" viewBox="0 0 320 56" fill="none" stroke="currentColor" strokeLinecap="round">
      <g>
        <path strokeWidth="2.4" d="M0 30C34 12 58 46 92 30 110 21 122 22 134 33" />
        <path strokeWidth="1" d="M134 33c5 3 8 8 7 13M134 33c7 0 11 3 14 7M134 33c6-3 10-3 15-1" />
      </g>
      <g>
        <path strokeWidth="2.4" d="M320 26C286 44 262 10 228 26 210 35 200 34 188 23" />
        <path strokeWidth="1" d="M188 23c-5-3-8-8-7-13M188 23c-7 0-11-3-14-7M188 23c-6 3-10 3-15 1" />
      </g>
    </svg>
  )
}
interface PageProps {
  title: string
  children: ReactNode
}
/** A page that says why there is nothing on it. On the first screen it stands under the name of the archive. */
export function Empty({ title, children }: PageProps) {
  const cover = useLocation({ select: (l) => l.pathname === '/' })
  const Heading = cover ? 'h2' : 'h1'
  return (
    <section className="outage">
      {!cover && <Parted />}
      <Heading>{title}</Heading>
      {children}
    </section>
  )
}
export const Reload = () => (
  <button
    type="button"
    onClick={() => {
      location.reload()
    }}
  >
    Оновити сторінку
  </button>
)
const SignInAgain = () => (
  <button type="button" onClick={() => void getBrowserClient().auth.signOut({ scope: 'local' })}>
    Увійти ще раз
  </button>
)
function Again() {
  const cache = useQueryClient()
  const { trying } = useWatch()
  return (
    <button type="button" disabled={trying} onClick={() => void again(cache)}>
      {trying ? 'Перевіряю…' : 'Спробувати ще раз'}
    </button>
  )
}
/** Nothing could be read. It keeps trying, and the page opens by itself once it can. */
export function Outage() {
  const { outage, expired } = useWatch()
  const what: Trouble = outage ?? (expired ? 'expired' : 'unknown')
  // Known outages are asked about in one place for the whole site.
  useReturn(what === 'unknown' ? what : undefined)
  return (
    <Empty title={words[what].title}>
      <p role="alert">{words[what].text}</p>
      {what === 'expired' ? <SignInAgain /> : <Again />}
      <Hint trouble={what} />
    </Empty>
  )
}
/** The words of waiting, until it turns out that there is nothing to wait for. */
export function Awaited({ failed = false, children }: { failed?: boolean; children: ReactNode }) {
  const { outage } = useWatch()
  return failed || outage ? <Outage /> : <p role="status">{children}</p>
}
export function Gone() {
  return (
    <Empty title="Такої сторінки немає">
      <p>Можливо, адресу скопійовано не повністю.</p>
      <Link className="pill" to="/ui/tree">
        До дерева
      </Link>
    </Empty>
  )
}
