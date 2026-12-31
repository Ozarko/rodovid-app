import { between, type Eye, type Lens } from './lens'

/** The way from one page to the next: when it began, where from, and how far along it is. */
export class Passage {
  begin: Lens
  before: Eye
  start = -Infinity
  span = 720
  /** Set while the new page is still loading: until then the threads stay where they are. */
  leaving: number | undefined
  /** The first tree is turning into something else, or something is turning into it. */
  reshaping = false
  constructor(home: Lens) {
    this.begin = home
    this.before = home
  }
  /** Another page was asked for. The first tree gets more time, because all of it has to move. */
  open(now: number, from: { lens: Lens; eye: Eye }, { was, is }: { was: string; is: string }) {
    this.begin = from.lens
    this.before = from.eye
    this.start = now
    this.leaving = now
    this.reshaping = was === 'canopy' || is === 'canopy'
    this.span = was === 'canopy' ? 2100 : 1100
  }
  /** The first tree makes room for the words under it, or takes it back. Nothing else changes. */
  glide(now: number, from: { lens: Lens; eye: Eye }) {
    if (this.pending() || now - this.start < this.span) return
    this.begin = from.lens
    this.before = from.eye
    this.start = now
    this.span = 1100
    this.reshaping = false
  }
  /** The first tree stands until its family is known. Other pages show what they have sooner. */
  waits = (now: number, ready: boolean) =>
    this.leaving !== undefined && !ready && now - this.leaving < (this.reshaping ? 5000 : 900)
  /** The new page is ready, so the threads set off. The first tree is theirs from here on. */
  depart(now: number, from: { lens: Lens; eye: Eye }, canopy: boolean) {
    this.leaving = undefined
    this.begin = this.reshaping && !canopy ? { ...from.lens, ink: 0 } : from.lens
    this.before = from.eye
    this.start = now
  }
  pending = () => this.leaving !== undefined
  standing = () => this.pending() && this.reshaping
  progress(now: number, instant: boolean) {
    if (this.standing()) return { t: 0, f: 0 }
    const t = instant ? 1 : Math.min(1, Math.max(0, (now - this.start) / this.span))
    return { t, f: t * t * t * (t * (6 * t - 15) + 10) }
  }
  /** While one tree turns into the other the view almost stands, and only the threads move. */
  lens = (goal: Lens, f: number) => between(this.begin, goal, this.reshaping && f < 1 ? f * 0.1 : f)
  /** The nest comes last and goes first. The swallow itself is handed over to the family. */
  nest(f: number, canopy: boolean) {
    if (!canopy) return 1 - f * 5
    return this.reshaping ? Math.max(0, f * 2.5 - 1.5) : 1
  }
  /** The first tree draws itself only while it stands. In flight its own strands do it. */
  ink(goal: Lens, f: number, landing: boolean) {
    if (this.standing()) return 1
    if (landing) return Math.max(0, this.begin.ink * (1 - f * 2.5))
    return this.begin.ink + (goal.ink - this.begin.ink) * Math.min(1, f * 1.8)
  }
}
