import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { motion, useReducedMotion } from 'motion/react'
import { useContext, useLayoutEffect, useState } from 'react'
import { Shell, rise } from '#/design-system/kit'
import { FamilyGate, SignOut } from '../auth/family-gate'
import { TreeSelection, useMember } from './member'
import { Wood, SceneContext } from './Wood'
import './atlas.css'

export function Landing() {
  const still = !!useReducedMotion()
  return (
    <Shell>
      <main className="memory cover">
        <div className="art">
          <Wood />
        </div>
        <motion.section {...rise} initial={still ? false : rise.initial}>
          <Mark />
          <h1>Родовід</h1>
          <p>Приватний сімейний архів. Доступ за запрошенням.</p>
          <div>
            <FamilyGate>
              <Link className="pill" to="/ui/tree">
                Відкрити дерево
              </Link>{' '}
              <SignOut />
            </FamilyGate>
          </div>
        </motion.section>
      </main>
    </Shell>
  )
}

export function Frame() {
  return (
    <Shell>
      <main className="memory" tabIndex={-1}>
        <FamilyGate>
          <MemberSpace />
        </FamilyGate>
      </main>
    </Shell>
  )
}

function MemberSpace() {
  const member = useMember()
  return <Workspace key={JSON.stringify([member.userId, member.role, member.person_id])} />
}
function SceneAccess() {
  const scene = useContext(SceneContext)
  useLayoutEffect(() => scene.enter(), [scene])
  return null
}
function Workspace() {
  const { role, person_id } = useMember()
  const selection = useState(person_id)
  const path = useLocation({ select: (l) => l.pathname })
  useLayoutEffect(() => {
    const main = document.querySelector('main')
    main?.focus({ preventScroll: true })
  }, [path])
  const fast = !!useReducedMotion() || path.startsWith('/ui/admin')
  const profile = path.startsWith('/ui/person/')
  const active = profile ? '/ui/tree' : path
  const items = [
    ['/ui/tree', 'Дерево'],
    ['/ui/archive', 'Архів'],
    ['/ui/research', 'Дослідження'],

    ['/ui/account', 'Акаунт'],
  ] as const
  return (
    <TreeSelection.Provider value={selection}>
      <SceneAccess />
      <nav className="rail" aria-label="Основна навігація">
        <Link className="brand" to="/" aria-label="Родовід">
          <Mark />
          <span>Родовід</span>
        </Link>
        <div className="destinations">
          {items.map(([to, label]) => (
            <Link key={to} to={to} data-section={to.split('/').pop()}>
              {label}
              {active === to && (
                <motion.span
                  aria-hidden
                  className="active-thread"
                  layoutId="active-thread"
                  transition={{ duration: fast ? 0 : 0.25 }}
                />
              )}
            </Link>
          ))}
        </div>
        <div className="utilities">
          {role === 'admin' && <Link to="/ui/admin">Керування</Link>}
          <SignOut />
        </div>
      </nav>
      <Outlet />
    </TreeSelection.Provider>
  )
}
function Mark() {
  return (
    <svg
      aria-hidden
      className="woven-mark"
      width="72"
      height="20"
      viewBox="0 0 72 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M0 10h14l9-9 18 18 18-18 9 9h4M4 10h10l9 9L41 1l18 18 9-9M36 10l5-5 5 5-5 5z" />
    </svg>
  )
}
