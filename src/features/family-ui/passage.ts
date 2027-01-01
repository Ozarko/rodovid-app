import { passing, tying } from './pace'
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
  /** Between the tree and a page the threads do not travel, so the view does not either. */
  passing = false
  constructor(home: Lens) {
    this.begin = home
    this.before = home
  }
  /** Another page was asked for. The first tree gets more time, because all of it has to move. */
  open(now: number, from: { lens: Lens; eye: Eye }, { was, is, seen }: { was: string; is: string; seen: boolean }) {
    // Whoever opens a story by its address has not seen the first tree, so nothing has to fly out of it.
    if (!seen && was === 'canopy' && is !== 'tree') {
      this.arrive(from.eye)
      return
    }
    this.begin = from.lens
    this.before = from.eye
    this.start = now
    this.leaving = now
    this.reshaping = was === 'canopy' || is === 'canopy'
    this.passing = !this.reshaping
    const { into, back } = this.passing ? passing : tying
    this.span = (this.passing ? is === 'tree' : is === 'canopy') ? back : into
  }
  /** The page is simply there, with its threads. */
  private arrive(eye: Eye) {
    this.before = eye
    this.start = -Infinity
    this.leaving = undefined
    this.reshaping = false
    this.passing = false
  }
  /** The first tree makes room for the words under it, or takes it back. Nothing else changes. */
  glide(now: number, from: { lens: Lens; eye: Eye }) {
    if (this.pending() || now - this.start < this.span) return
    this.begin = from.lens
    this.before = from.eye
    this.start = now
    this.span = 1100
    this.reshaping = false
    this.passing = false
  }
  /** The first tree stands until its family is known. Other pages show what they have sooner. */
  waits = (now: number, ready: boolean) =>
    this.leaving !== undefined && !ready && now - this.leaving < (this.reshaping ? 5000 : 900)
  /** The new page is ready, so the threads set off. The first tree is theirs from here on. */
  depart(now: number, from: { lens: Lens; eye: Eye }, canopy: boolean) {
    this.leaving = undefined
    this.begin = this.reshaping && !canopy ? { ...from.lens, ink: 0 } : from.lens
    this.before = from.eye
    // What was spent on drawing the new page counts, so the threads set off as if they had never waited.
    this.start = this.passing ? Math.max(this.start, now - 120) : now
  }
  pending = () => this.leaving !== undefined
  standing = () => this.pending() && this.reshaping
  progress(now: number, instant: boolean) {
    if (this.pending()) return { t: 0, f: 0 }
    const t = instant ? 1 : Math.min(1, Math.max(0, (now - this.start) / this.span))
    return { t, f: t * t * t * (t * (6 * t - 15) + 10) }
  }
  /** While one tree turns into the other the view stands, and only the threads move. */
  lens = (goal: Lens, f: number) => {
    if (this.passing || this.reshaping) return f < 1 ? this.begin : goal
    return between(this.begin, goal, f)
  }
  /** The first tree is behind one of the two pages only. It never slides over the words, it comes up in its place. */
  private lone = (goal: Lens) => this.passing && Math.min(this.begin.ink, goal.ink) < 0.01
  eye = (goal: Lens, far: Eye, f: number) =>
    this.lone(goal) ? (f < 0.5 ? this.before : far) : between(this.before, far, f)
  /** The nest comes last, when its bough is already there, and goes first. The swallow itself is handed over to the family. */
  nest(f: number, canopy: boolean) {
    if (!canopy) return 1 - f * 5
    return this.reshaping ? Math.max(0, f * 16 - 15) : 1
  }
  /** The first tree draws itself only while it stands. In flight its own strands do it. */
  ink(goal: Lens, f: number, landing: boolean) {
    // Whoever draws the tree now goes on with it until the threads set off.
    if (this.standing()) return this.begin.ink
    if (landing) return Math.max(0, this.begin.ink * (1 - f * 2.5))
    if (this.lone(goal)) return Math.max(0, this.begin.ink * (1 - f * 3), goal.ink * (f * 2 - 1))
    return this.begin.ink + (goal.ink - this.begin.ink) * Math.min(1, f * 1.8)
  }
}
