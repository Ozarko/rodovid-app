/**
 * Brings a field and the remark under it into the strip that a phone leaves above its keyboard.
 * The keyboard covers the page without making it any shorter, and it may open a moment later.
 */
export function inSight(part: HTMLElement) {
  const view = window.visualViewport
  const page = document.documentElement
  const place = () => {
    const { top, height } = part.getBoundingClientRect()
    const seen = { top: view?.offsetTop ?? 0, height: view?.height ?? innerHeight }
    const by = top + height / 2 - seen.top - seen.height / 2
    // At the very end of the page there is nowhere to scroll, so the keyboard gets room of its own.
    const room = page.scrollHeight - innerHeight - scrollY
    if (seen.height < innerHeight && by > room) page.style.paddingBottom = `${String(Math.ceil(by - room))}px`
    scrollBy({ top: by, behavior: 'instant' })
  }
  place()
  view?.addEventListener('resize', place)
  part.addEventListener(
    'focusout',
    () => {
      view?.removeEventListener('resize', place)
      page.style.removeProperty('padding-bottom')
    },
    { once: true },
  )
}
