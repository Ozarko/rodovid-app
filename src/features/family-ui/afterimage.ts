import { useRouter } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import { passing, together } from './pace'

const story = '/ui/person/'
/** Whose portrait goes on to the next page. It is not left behind. */
const subject = (path: string) => (path.startsWith(story) ? decodeURIComponent(path.slice(story.length)) : '')
/** The name and the rest of the page fade out faster than the next ones come up. */
const fading = { duration: 180, easing: 'cubic-bezier(0.3, 0, 1, 1)' }

/** Milliseconds that a new page usually takes to be drawn. The threads are already on their way by then. */
const drawing = 70

const visible = ({ top, bottom, left, right }: DOMRect) =>
  bottom > 64 && right > 0 && top < window.innerHeight && left < window.innerWidth
const seen = (from: ParentNode, name: string) =>
  [...from.querySelectorAll<HTMLElement>(name)].filter((el) => visible(el.getBoundingClientRect()))
/** The same element without anything in it. */
function shell(el: HTMLElement, { left, top }: { left: number; top: number }, inside: Node[]) {
  const copy = el.cloneNode(false) as HTMLElement
  Object.assign(copy.style, { left: `${String(left)}px`, top: `${String(top)}px` })
  copy.append(...inside)
  return copy
}
const whole = (el: HTMLElement) => el.cloneNode(true) as HTMLElement

/** The people in sight and the tools around them. */
function tree(page: HTMLElement) {
  const field = page.querySelector<HTMLElement>('.field')
  const people = field?.querySelector<HTMLElement>('.people')
  if (!field || !people) return
  // The room around a person is wider than what is seen of them, so nobody at the edge is lost.
  const spots = seen(people, ':scope > .spot').map(whole)
  const stage = shell(field, field.getBoundingClientRect(), [shell(people, { left: 0, top: 0 }, spots)])
  return shell(page, { left: 0, top: 0 }, [stage, ...seen(page, '.era, .tools, .controls').map(whole)])
}
/** The chapters in sight, each where it stands on the screen. */
function chapters(page: HTMLElement) {
  const parts = seen(page, ':scope > *').map((part) => {
    const { left, top, width } = part.getBoundingClientRect()
    const copy = whole(part)
    Object.assign(copy.style, { left: `${String(left)}px`, top: `${String(top)}px`, width: `${String(width)}px` })
    return copy
  })
  return shell(page, { left: 0, top: 0 }, parts)
}
/** A page may be left before it is all there. Its copy keeps every element as it is seen at this moment. */
function still<T>(page: HTMLElement, copy: () => T) {
  const moving = page.getAnimations({ subtree: true }).flatMap(({ effect }) => {
    const own = effect instanceof KeyframeEffect && !effect.pseudoElement
    return own && effect.target instanceof HTMLElement ? [effect.target] : []
  })
  const poses = [...new Set(moving)].map((el) => {
    const { opacity, translate, scale } = getComputedStyle(el)
    const { style } = el
    return { el, now: { opacity, translate, scale }, own: { opacity: style.opacity, translate: style.translate, scale: style.scale } }
  })
  for (const { el, now } of poses) Object.assign(el.style, now)
  const image = copy()
  for (const { el, own } of poses) Object.assign(el.style, own)
  return image
}
/** Copies what is in sight before the page changes. */
function take(next: string, now: string) {
  const page = document.querySelector<HTMLElement>('main > .explore, main > .story')
  const copy = page && still(page, () => (page.matches('.story') ? chapters(page) : tree(page)))
  if (!copy) return
  for (const face of copy.querySelectorAll<HTMLElement>('[data-flying]')) delete face.dataset.flying
  // The swallow flies on by itself, wherever the way leads.
  for (const bird of copy.querySelectorAll('.companion, .courier')) bird.remove()
  const layer = document.createElement('div')
  layer.className = 'folio afterimage'
  layer.inert = true
  layer.setAttribute('aria-hidden', 'true')
  const main = document.createElement('div')
  main.className = 'memory'
  main.append(copy)
  layer.append(main)
  const own = page.matches('.story') ? now : next
  const portrait = page.matches('.story') ? '.identity .face' : `[data-person="${CSS.escape(subject(own))}"] .face`
  return { layer, portrait: subject(own) && copy.querySelector<HTMLElement>(portrait), person: subject(own) }
}
/** The same portrait on the new page, once it stands in its place. */
function landing(person: string, path: string) {
  if (path !== '/ui/tree') return document.querySelector<HTMLElement>('main .identity .face')
  const face = document.querySelector<HTMLElement>(`main [data-person="${CSS.escape(person)}"][aria-current] .face`)
  // The tree may come a moment later than its address, and the camera takes its place one frame after that.
  return face?.closest<HTMLElement>('.people')?.style.transform ? face : null
}
/** The portrait flies to its place on the next page, and the ring of thread keeps to it. */
function fly(portrait: HTMLElement, person: string, path: string) {
  const from = portrait.getBoundingClientRect()
  const [whole, began] = [path === '/ui/tree' ? passing.back : passing.into, performance.now()]
  let tries = 0
  let next = 0
  const go = () => {
    const face = landing(person, path)
    if (!face) {
      if (tries++ < 10) next = requestAnimationFrame(go)
      return
    }
    const to = face.getBoundingClientRect()
    const zoom = to.width / face.offsetWidth
    const dx = (from.left + from.width / 2 - to.left - to.width / 2) / zoom
    const dy = (from.top + from.height / 2 - to.top - to.height / 2) / zoom
    portrait.style.visibility = 'hidden'
    face.dataset.flying = ''
    const flight = face.animate(
      [
        // The outline is not seen. It keeps the flight in step with the page: on its own the browser runs a frame ahead of the ring.
        { outlineOffset: '0px', opacity: 1, translate: `${String(dx)}px ${String(dy)}px`, scale: from.width / to.width },
        { outlineOffset: '1px', opacity: 1, translate: '0px 0px', scale: 1 },
      ],
      {
        delay: Math.max(0, whole * passing.from - drawing - (performance.now() - began)),
        duration: whole * (passing.till - passing.from),
        easing: `cubic-bezier(${together.join(', ')})`,
        fill: 'backwards',
      },
    )
    flight.onfinish = flight.oncancel = () => {
      delete face.dataset.flying
    }
  }
  go()
  return () => {
    cancelAnimationFrame(next)
  }
}
/** A page does not end like a cut: its words fade where they stood while the threads leave for the next one. */
export function useAfterimage(path: string) {
  const router = useRouter()
  const still = useReducedMotion()
  const kept = useRef<ReturnType<typeof take>>(undefined)
  useEffect(
    () =>
      router.subscribe('onBeforeLoad', ({ fromLocation, toLocation, pathChanged }) => {
        const [now, next] = [fromLocation?.pathname ?? '', toLocation.pathname]
        // From person to person the page lets its words go by itself.
        const same = now.startsWith(story) && next.startsWith(story)
        kept.current = still || !pathChanged || same ? undefined : take(next, now)
      }),
    [router, still],
  )
  useLayoutEffect(() => {
    const image = kept.current
    kept.current = undefined
    // The words of the new page wait for the portrait, but only when there is one on its way.
    document.body.toggleAttribute('data-passing', !!image)
    if (!image) return
    const { layer, portrait, person } = image
    document.body.append(layer)
    const stay = portrait ? fly(portrait, person, path) : undefined
    const end = () => {
      layer.remove()
    }
    layer.animate([{ opacity: 1 }, { opacity: 0 }], { ...fading, fill: 'forwards' }).onfinish = end
    return () => {
      stay?.()
      end()
    }
  }, [path])
}
