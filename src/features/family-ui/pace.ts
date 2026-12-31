/** Milliseconds the view needs to reach another person. Threads and faces take exactly as long, so the tree moves as one. */
export function flightTime(dx: number, dy: number) {
  return 800 + Math.min(500, Math.hypot(dx, dy) * 0.3)
}
/** The curve of the threads, for everything that has to stay beside them. */
export const together = [0.65, 0, 0.35, 1] as const
/** A portrait and the ring around it leave first, so they arrive before the last thread does. */
export const hero = 0.715
