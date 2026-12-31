import type { Network } from './layout'
export type { Network }
export interface View {
  path: string
  authorized: boolean
  network?: Network | undefined
  anchor?: Element | undefined
  evidence: boolean
}
/** Adds several listeners that all stop with one signal. */
export function listen(target: EventTarget, handlers: Record<string, (event: never) => void>, signal: AbortSignal) {
  for (const [name, handler] of Object.entries(handlers))
    target.addEventListener(name, handler as (event: Event) => void, { passive: name !== 'webglcontextlost', signal })
}
export function destination({ path, authorized, evidence }: View) {
  if (!authorized || !path.startsWith('/ui')) return 'canopy'
  if (evidence) return 'evidence'
  if (path.startsWith('/ui/person/')) return 'person'
  switch (path) {
    case '/ui/tree':
      return 'tree'
    case '/ui/archive':
      return 'archive'
    case '/ui/research':
      return 'research'
    default:
      return 'desk'
  }
}
export function controller() {
  let state: View = { path: '/', authorized: false, evidence: false }
  let publish: ((view: View) => void) | undefined
  let before = destination(state)
  /** Who is inside, and how many times someone has come in. */
  let owner: string | undefined
  let visit = 0
  function update(change: Partial<View>) {
    const was = destination(state)
    state = { ...state, ...change }
    if (destination(state) !== was) before = was
    publish?.(state)
  }
  function leave() {
    owner = undefined
    update({ authorized: false, network: undefined, anchor: undefined, evidence: false })
  }
  return {
    connect(fn: (view: View) => void) {
      publish = fn
      publish(state)
      return () => {
        publish = undefined
      }
    },
    /** Whether the family tree grows out of the first one. From any other page it is already near. */
    growing() {
      const now = destination(state)
      return now === 'canopy' || (now === 'tree' && before === 'canopy')
    },
    route(path: string) {
      const route = path.startsWith('/ui/person/') ? '/ui/person/' : path
      update({ path: route, evidence: false })
    },
    enter(who = '') {
      if (owner !== undefined && owner !== who) leave()
      owner = who
      const mine = ++visit
      update({ authorized: true })
      return () => {
        // The same person may come back in the same breath. Then nobody left, and the swallow keeps flying.
        queueMicrotask(() => {
          if (visit === mine) leave()
        })
      }
    },
    bind(network: Network, anchor: Element) {
      if (!state.authorized) return
      update({ network, anchor })
      return () => {
        if (state.anchor === anchor) update({ network: undefined, anchor: undefined })
      }
    },
    evidence(open: boolean) {
      if (state.authorized) update({ evidence: open })
    },
  }
}
/** The family tells of its own changes. Only the rest of the page has to be watched. */
const outside = ({ target }: MutationRecord) => !(target instanceof Element && target.closest('.explore'))
/** Tells when the page around the threads has changed its size or its parts. */
export function watchPage(settle: () => void) {
  const size = new ResizeObserver(settle)
  size.observe(document.body)
  const change = new MutationObserver((seen) => {
    if (seen.some(outside)) settle()
  })
  change.observe(document.body, { childList: true, subtree: true })
  return {
    disconnect() {
      size.disconnect()
      change.disconnect()
    },
  }
}
/** The scroll in whole screen dots. Between the dots thin threads blur and shimmer. */
export const level = () => Math.round(scrollY * devicePixelRatio) / devicePixelRatio
/** Page threads move in the very frame in which the page does. One frame later they would trail behind the words. */
export const keepUp = (drawn: { value: number }, draw: () => void, refresh: () => void) => ({
  scroll: () => {
    if (drawn.value !== level()) refresh()
  },
  glide: () => {
    if (drawn.value !== level()) draw()
  },
})
/** A page that opens in mid-flight already fills its frame. While it does, the work is left for the next one. */
export function afterPaint(settle: () => void, crowded: () => boolean) {
  let frame = 0
  let task: ReturnType<typeof setTimeout> | undefined
  return (run: () => void) => {
    if (!crowded()) {
      run()
      return
    }
    cancelAnimationFrame(frame)
    clearTimeout(task)
    frame = requestAnimationFrame(() => {
      task = setTimeout(settle)
    })
  }
}
