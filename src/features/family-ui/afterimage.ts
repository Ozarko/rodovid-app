import { useRouter } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import { hero, together } from './pace'

const story = '/ui/person/'
/** Whose portrait goes on to the next page. It is not left behind. */
const subject = (path: string) => (path.startsWith(story) ? decodeURIComponent(path.slice(story.length)) : '')
/** The name and the rest of the page fade out faster than the next ones come up. */
const fading = { duration: 180, easing: 'cubic-bezier(0.3, 0, 1, 1)' }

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
/** Copies what is in sight before the page changes. */
function take(next: string, now: string) {
  const page = document.querySelector<HTMLElement>('main > .explore, main > .story')
  const copy = page && (page.matches('.story') ? chapters(page) : tree(page))
  if (!copy) return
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
/** The portrait of a story flies back to its place in the tree. Its size there depends on the camera. */
function comeBack(portrait: HTMLElement, person: string) {
  const from = portrait.getBoundingClientRect()
  let tries = 0
  let next = 0
  const go = () => {
    const face = document.querySelector<HTMLElement>(`main [data-person="${CSS.escape(person)}"][aria-current] .face`)
    // The tree may come a moment later than its address, and the camera takes its place one frame after that.
    if (!face?.closest<HTMLElement>('.people')?.style.transform) {
      if (tries++ < 10) next = requestAnimationFrame(go)
      return
    }
    const to = face.getBoundingClientRect()
    const zoom = to.width / face.offsetWidth
    const dx = (from.left + from.width / 2 - to.left - to.width / 2) / zoom
    const dy = (from.top + from.height / 2 - to.top - to.height / 2) / zoom
    portrait.style.visibility = 'hidden'
    face.animate(
      [
        { opacity: 1, translate: `${String(dx)}px ${String(dy)}px`, scale: from.width / to.width },
        { opacity: 1, translate: '0px 0px', scale: 1 },
      ],
      { duration: hero * 1000, easing: `cubic-bezier(${together.join(', ')})` },
    )
  }
  next = requestAnimationFrame(go)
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
    if (!image) return
    const { layer, portrait, person } = image
    // Into a story the portrait is carried by the page itself.
    if (portrait && path.startsWith(story)) portrait.style.visibility = 'hidden'
    document.body.append(layer)
    const stay = portrait && path === '/ui/tree' ? comeBack(portrait, person) : undefined
    const end = () => {
      stay?.()
      layer.remove()
    }
    layer.animate([{ opacity: 1 }, { opacity: 0 }], { ...fading, fill: 'forwards' }).onfinish = end
    return end
  }, [path])
}
