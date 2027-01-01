/** The swallow is in its nest from this moment of the scene clock on. */
export const home = 5.9
/** Milliseconds the swallow needs to leap and leave the crown. The page changes in its flight, so it never waits in the air. */
const airborne = 520

/** The swallow leaves first, and only then the view follows it into the crown. */
export class Takeoff {
  /** When the wings began to beat. */
  since: number | undefined
  go: (() => void) | undefined
  /** Someone wants to enter. A swallow that is still on its way home hurries up. */
  ask(go: () => void) {
    this.go = go
  }
  pace = () => (this.go && this.since === undefined ? 2 : 1)
  watch(clock: number, now: number) {
    if (!this.go) return
    if (this.since === undefined && clock >= home) this.since = now
    if (this.since === undefined || now - this.since < airborne) return
    const go = this.go
    this.go = undefined
    go()
  }
  leave(now: number) {
    this.since ??= now
  }
  land() {
    this.since = undefined
    this.go = undefined
  }
  seconds = (now: number) => (this.since === undefined ? undefined : Math.max(0, now - this.since) / 1000)
}
/** How the swallow leaves the nest: it crouches, leaps and climbs, then circles until its people are there. */
export function rising(seconds: number) {
  const crouch = Math.min(1, seconds / 0.16)
  const t = Math.max(0, seconds - 0.16)
  const near = (tau: number) => 1 - Math.exp(-t / tau)
  const beats = 4.2 * t + 1.6 * near(0.5)
  return {
    x: -165 * near(1) * near(0.25) + 7 * near(1.5) * Math.sin(1.7 * t),
    y: -5 + 4 * crouch - 135 * near(0.62) + 6 * near(1.5) * Math.sin(2.3 * t),
    tilt: 16 - 9 * crouch + 26 * near(0.08) * Math.exp(-t / 0.8),
    lift: t ? 0.2 + (0.72 - 0.2 * near(1)) * Math.cos(2 * Math.PI * beats) : 0.92 * crouch,
  }
}
