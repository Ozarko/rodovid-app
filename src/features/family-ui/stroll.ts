import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useReducedMotion } from 'motion/react'
import { useRef, useState, type MouseEvent } from 'react'
import type { Graph, Node } from './graph'
import { useMember } from './member'
import { recordOf } from './record'
import { siblings } from './shared'
import { keepDepth } from './stood'

const circle = (graph: Graph, one: Node) =>
  new Set([one.id, ...one.parents, ...one.partners, ...one.children, ...siblings(graph, one)])
/** Who was on the page that was left last. Their faces travel, all the others come up quietly. */
let left = new Set<string>()
const ease = (t: number) => t * t * (3 - 2 * t)
/** The words fade and the page returns to its top, where the next portrait will stand. */
function leave(story: HTMLElement | null) {
  story?.setAttribute('data-leaving', '')
  const top = window.scrollY
  const span = top > 8 ? 420 : 240
  const begin = performance.now()
  return new Promise<void>((done) => {
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - begin) / span))
      if (top > 8) window.scrollTo({ top: top * (1 - ease(t)), behavior: 'instant' })
      if (t < 1) requestAnimationFrame(step)
      else done()
    }
    requestAnimationFrame(step)
  })
}
/** How much longer the page waits for the next story. A story that comes later would push the relatives down. */
const patience = 400
/** From one person to a relative: whoever is on both pages stays in sight and only changes place. */
export function useStroll(graph: Graph, here: Node) {
  const [met] = useState(left)
  const [next, go] = useState<string>()
  const walking = useRef(false)
  const still = useReducedMotion()
  const { userId } = useMember()
  const cache = useQueryClient()
  const navigate = useNavigate()
  const router = useRouter()
  const ahead = graph.get(next ?? '')
  const stays = ahead && circle(graph, ahead)
  return {
    met,
    stays,
    stroll: (event: MouseEvent<HTMLElement>, id: string) => {
      const person = graph.get(id)
      const aside = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
      if (still || aside || !person) return
      event.preventDefault()
      if (walking.current) return
      walking.current = true
      // If this fails, the page itself asks again and tells about it.
      const read = cache.query(recordOf(userId, graph, person)).catch(() => undefined)
      left = circle(graph, here)
      go(id)
      const top = window.scrollY
      const story = event.currentTarget.closest<HTMLElement>('.story')
      void leave(story)
        .then(() => Promise.race([read, new Promise((done) => setTimeout(done, patience))]))
        // Whoever has chosen another page meanwhile stays there.
        .then(() => {
          if (!story?.isConnected) return
          keepDepth(router.latestLocation.state, top)
          return navigate({ to: '/ui/person/$id', params: { id } })
        })
    },
  }
}
