import { homeFor, narrow, reach, type Lens } from './lens'
import { home } from './takeoff'
import { weave } from './weave'

const key = 'rodovid-opening'
function seen() {
  try {
    return localStorage.getItem(key) !== null
  } catch {
    return false
  }
}
/** The first screen begins with the tree alone. The words come once the swallow sits in its nest. */
export class Opening {
  told = false
  /** The whole show is for the first visit. Later the same happens much quicker. */
  readonly brisk = seen()
  constructor(readonly canvas: HTMLCanvasElement) {}
  pace = (clock: number) => (this.brisk && clock < home && narrow(this.canvas.clientWidth) ? 2.4 : 1)
  watch(clock: number) {
    if (this.told || clock < home) return
    this.tell()
    try {
      localStorage.setItem(key, 'seen')
    } catch {
      // Without a storage the show is simply long again.
    }
  }
  /** The first screen may open long after the swallow came home. Then it hears of it at once. */
  again = (reframe: () => void) => () => {
    reframe()
    if (this.told) this.tell()
  }
  tell() {
    this.told = true
    this.canvas.dispatchEvent(new Event('settled'))
  }
}
/** Height from the top of the page that belongs to the tree. */
function roomFor(w: number, h: number) {
  if (!narrow(w)) return h
  const cover = document.querySelector('.memory.cover')
  if (cover?.hasAttribute('data-opening')) return h
  const art = cover?.querySelector('.art')?.getBoundingClientRect()
  return art ? art.bottom + scrollY : h - 260
}
/** Places the first tree, and lets its roots fade where the words begin. */
export function framed(host: HTMLElement, w: number, h: number) {
  const room = roomFor(w, h)
  host.style.setProperty('--room', `${String(room < h ? room : room + 80)}px`)
  return homeFor(w, h, room)
}
export function strandsFor(home: Lens, w: number, h: number) {
  // On a phone the roots end where the tallest screen does.
  return weave(reach(home, w, h), narrow(w) ? Math.min(1250, Math.max(700, h / home.scale - 700)) : 0)
}
