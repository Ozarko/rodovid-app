import type { layout } from './layout'
export type Network = ReturnType<typeof layout>
export interface View {
  path: string
  authorized: boolean
  network?: Network | undefined
  anchor?: Element | undefined
  evidence: boolean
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
    case '/ui/account':
      return 'account'
    default:
      return 'desk'
  }
}
export function controller() {
  let state: View = { path: '/', authorized: false, evidence: false }
  let publish: ((view: View) => void) | undefined
  function update(change: Partial<View>) {
    state = { ...state, ...change }
    publish?.(state)
  }
  return {
    connect(fn: (view: View) => void) {
      publish = fn
      publish(state)
      return () => {
        publish = undefined
      }
    },
    route(path: string) {
      const route = path.startsWith('/ui/person/') ? '/ui/person/' : path
      update({ path: route, evidence: false })
    },
    enter() {
      update({ authorized: true })
      return () => {
        update({ authorized: false, network: undefined, anchor: undefined, evidence: false })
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
