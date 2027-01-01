import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import { motion, useReducedMotion } from 'motion/react'
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Shell, rise } from '#/design-system/kit'
import { FamilyGate, SignOut } from '../auth/family-gate'
import { useGraph } from './data'
import { Doubt } from './Doubt'
import { focus, heart } from './graph'
import { useLives } from './lives'
import { TreeSelection, useMember } from './member'
import { NestMark } from './Nest'
import { AddRelative, RelativeRoom } from './RelativeDoor'
import { roost } from './roost'
import { sheetOf } from './sheet'
import { Wood, SceneContext } from './Wood'
import './atlas.css'
import './cloth.css'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** The page that was asked for before signing in. */
    then?: string
  }
}

/** The family is ready before anyone enters, and the swallow leaves the nest first. */
function Enter({ leave }: { leave: () => void }) {
  const graph = useGraph().data
  const { person_id } = useMember()
  useLives()
  useEffect(() => {
    const first = graph && (focus(graph, person_id) ?? heart(graph))
    if (!first) return
    const soon = setTimeout(() => sheetOf(graph, first), 300)
    return () => {
      clearTimeout(soon)
    }
  }, [graph, person_id])
  const navigate = useNavigate()
  const asked = useRef(false)
  function enter(event: React.MouseEvent) {
    const wood = document.querySelector('.wood canvas')
    if (!wood || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (asked.current) return
    asked.current = true
    let gone = false
    const go = () => {
      if (gone) return
      gone = true
      clearTimeout(late)
      void navigate({ to: '/ui/tree' })
    }
    // The way in never depends on the animation.
    const late = setTimeout(go, 6000)
    leave()
    wood.dispatchEvent(new CustomEvent('depart', { detail: go }))
  }
  return (
    <Link className="pill" to="/ui/tree" preload="render" onClick={enter}>
      Відкрити дерево
    </Link>
  )
}
const canvas = () => document.querySelector('.wood canvas')
/** The words have been shown since the page was loaded, so coming back does not hide them again. */
let told = false
/** On a phone the tree stands alone until the swallow is home. A touch or the keyboard calls the words at once. */
function useOpening() {
  const [opening, set] = useState(!told)
  useLayoutEffect(() => {
    const reframe = () => canvas()?.dispatchEvent(new Event('reframe'))
    if (!opening) {
      reframe()
      return
    }
    const stop = new AbortController()
    const { signal } = stop
    const begin = () => {
      told = true
      set(false)
    }
    // The words never depend on the animation.
    const late = setTimeout(begin, 9000)
    canvas()?.addEventListener('settled', begin, { signal })
    for (const act of ['pointerdown', 'keydown', 'focusin']) document.addEventListener(act, begin, { signal })
    reframe()
    return () => {
      clearTimeout(late)
      stop.abort()
    }
  }, [opening])
  return opening
}
export function Landing() {
  const still = !!useReducedMotion()
  const opening = useOpening()
  const [leaving, leave] = useState(false)
  return (
    <Shell>
      <main className="memory cover" data-opening={opening || undefined}>
        <div className="art">
          <Wood />
        </div>
        <motion.section
          {...rise}
          initial={still ? false : rise.initial}
          {...(leaving && !still ? { animate: { opacity: 0, x: -24 }, transition: { duration: 0.32 } } : {})}
        >
          <Mark />
          <h1>Родовід</h1>
          <p>Приватний сімейний архів. Доступ за запрошенням.</p>
          <div>
            <FamilyGate>
              <Onward />
              <div className="doors">
                <Enter
                  leave={() => {
                    leave(true)
                  }}
                />
                <SignOut />
              </div>
            </FamilyGate>
          </div>
        </motion.section>
      </main>
    </Shell>
  )
}

/** Whoever is not signed in is met at the first screen, and the page they asked for is kept in mind. */
function ToCover() {
  const navigate = useNavigate()
  const then = useLocation({ select: (l) => l.pathname })
  useEffect(() => {
    if (then !== '/') void navigate({ to: '/', replace: true, state: { then } })
  }, [navigate, then])
  return null
}
function Onward() {
  const navigate = useNavigate()
  const then = useLocation({ select: (l) => l.state.then })
  useEffect(() => {
    if (then?.startsWith('/ui/')) void navigate({ to: then, replace: true })
  }, [navigate, then])
  return null
}
export function Frame() {
  return (
    <Shell>
      <main className="memory" tabIndex={-1}>
        <FamilyGate away={<ToCover />}>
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
  const { userId, role, person_id } = useMember()
  const who = JSON.stringify([userId, role, person_id])
  useLayoutEffect(() => scene.enter(who), [scene, who])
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
  // Where no portrait waits for the swallow, it is at home in the menu.
  useEffect(() => {
    const soon = setTimeout(() => {
      roost.begin()
    }, 500)
    return () => {
      clearTimeout(soon)
    }
  }, [path])
  useLayoutEffect(() => {
    const main = document.querySelector('main')
    main?.setAttribute('data-menu', '')
    return () => main?.removeAttribute('data-menu')
  }, [])
  const fast = !!useReducedMotion() || path.startsWith('/ui/admin')
  const within = /^\/ui\/(person|house|village|places)(\/|$)/.test(path)
  const active = within ? '/ui/tree' : path
  return (
    <TreeSelection.Provider value={selection}>
      <SceneAccess />
      <RelativeRoom>
        <nav className="rail" aria-label="Основна навігація">
          <Link className="brand" to="/" aria-label="Родовід">
            <NestMark />
            <span>Родовід</span>
          </Link>
          <div className="destinations">
            <Destination to="/ui/tree" label="Дерево" {...{ active, fast }} />
            <AddRelative className="add" />
          </div>
          <div className="utilities">
            {role === 'admin' && <Link to="/ui/admin">Керування</Link>}
            <SignOut />
          </div>
        </nav>
        <Outlet />
      </RelativeRoom>
      <Doubt />
    </TreeSelection.Provider>
  )
}
interface DestinationProps {
  to: '/ui/tree'
  label: string
  active: string
  fast: boolean
}
function Destination({ to, label, active, fast }: DestinationProps) {
  return (
    <Link to={to} data-section={to.split('/').pop()}>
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
