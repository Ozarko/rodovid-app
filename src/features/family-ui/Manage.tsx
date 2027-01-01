import { Link, Outlet } from '@tanstack/react-router'
import { motion, useReducedMotion } from 'motion/react'
import { Differences } from './Differences'
import { Hidden } from './Hidden'
import { useMember } from './member'
import { Notice } from './Notice'
import { Smooth } from './Smooth'
import '../admin/admin.css'
import './story.css'

const rooms = [
  { to: '/ui/admin', label: 'Що чекає' },
  { to: '/ui/admin/proposals', label: 'Правки' },
  { to: '/ui/admin/people', label: 'Люди' },
  { to: '/ui/admin/records', label: 'Записи' },
  { to: '/ui/admin/storage', label: 'Місце' },
] as const

function Rooms() {
  const still = !!useReducedMotion()
  return (
    <nav className="rooms" aria-label="Розділи керування">
      {rooms.map(({ to, label }) => (
        <Link key={to} to={to} activeOptions={{ exact: true }}>
          {({ isActive }) => (
            <>
              {label}
              {isActive && (
                <motion.span
                  aria-hidden
                  className="room-thread"
                  layoutId="room-thread"
                  transition={{ duration: still ? 0 : 0.25 }}
                />
              )}
            </>
          )}
        </Link>
      ))}
    </nav>
  )
}
/** The shell of every page of the administrator. Nobody else gets as far as asking for the data. */
export function Admin() {
  const { role } = useMember()
  if (role !== 'admin') return (
      <Notice title="Керування">Ця сторінка лише для адміністратора родинного архіву.</Notice>
    )
  return (
    <article className="story" data-frame>
      <Smooth />
      <h1>Керування</h1>
      <Rooms />
      <Outlet />
    </article>
  )
}
/** Where the records and the tree part, and what was put away. */
export function Records() {
  return (
    <>
      <Differences />
      <Hidden />
    </>
  )
}
