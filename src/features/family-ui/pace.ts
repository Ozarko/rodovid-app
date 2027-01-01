/** Milliseconds the view needs to reach another person. Threads and faces take exactly as long, so the tree moves as one. */
export function flightTime(dx: number, dy: number) {
  return 800 + Math.min(500, Math.hypot(dx, dy) * 0.3)
}
/** The curve of the threads, for everything that has to stay beside them. */
export const together = [0.65, 0, 0.35, 1] as const
/**
 * The way between the tree and a page, as parts of the whole: the old threads are drawn into the portrait, it flies,
 * and new ones grow out of it. Every part begins before the last one ends, so nothing ever stands still.
 */
export const passing = { into: 1100, back: 980, out: 0.48, fall: 0.32, from: 0.1, till: 0.56, in: 0.28, bud: 0.5 }
/** The first tree is untied and the family is tied from its threads: leaves fall first and new ones come last. */
export const tying = { into: 2000, back: 1700, out: 0.45, fall: 0.3, in: 0.6, bud: 0.72 }
/** A portrait and the ring around it leave first, so they arrive before the last thread does. */
export const hero = 0.715
