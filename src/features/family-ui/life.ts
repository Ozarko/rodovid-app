export interface Life {
  /** Years as written in the records, never guessed. */
  years?: string
  /** The records tell of a death or a burial, or of a birth nobody lives that long after. */
  past?: boolean
  /** The latest year of birth the record allows. */
  born?: number
  /** Path of the photograph in the private archive. */
  photo?: string
}
interface LifeEvent {
  person_id: string | null
  kind: string
  date_text: string | null
}
interface Photo {
  id: string
  person_id: string | null
  title: string | null
  object_path: string | null
  gedcom_subtree?: unknown
}
const about: Record<string, string> = {
  ABT: 'бл. ',
  CAL: 'бл. ',
  EST: 'бл. ',
  BEF: 'до ',
  TO: 'до ',
  AFT: 'після ',
  FROM: 'після ',
}

/** The year of a GEDCOM date. Doubt stays visible: "ABT 1890" is "бл. 1890". */
export function yearOf(date: string | null) {
  // Drops the calendar escape, such as @#DJULIAN@.
  const text = (date ?? '').replace(/@#[^@]*@/g, ' ').toUpperCase()
  const [first, second] = text.match(/\b\d{3,4}\b/g) ?? []
  if (!first) return undefined
  // A stretch of years is no doubt between two of them.
  if (second && second !== first) return first + (/^\s*FROM/.test(text) ? '–' : '/') + second
  return (about[/^\s*([A-Z]+)/.exec(text)?.[1] ?? ''] ?? '') + first
}
/** The latest year a date allows. "After 1910" allows any, so it tells nothing. */
function latestYear(date: string | null) {
  const text = (date ?? '').replace(/@#[^@]*@/g, ' ').toUpperCase()
  const last = text.match(/\b\d{4}\b/g)?.at(-1)
  return last && !/^\s*(AFT|FROM)\b/.test(text) ? Number(last) : undefined
}
/** Nobody lives to these years. The archive itself counts the same, see has_passed in the database. */
const longest = 110
/** Every generation adds at least so many years. */
const generation = 15
/**
 * Whether somebody must have passed away: the records tell of it, or they or a descendant were born too long ago.
 * Of whom nothing is known, that one counts as living.
 */
export function hasPassed(
  id: string,
  childrenOf: (id: string) => Iterable<string>,
  lifeOf: (id: string) => { past?: boolean | undefined; born?: number | undefined } | undefined,
  today = new Date(),
) {
  if (lifeOf(id)?.past) return true
  const seen = new Set([id])
  let line = [id]
  for (let limit = today.getFullYear() - longest; line.length; limit += generation) {
    if (line.some((one) => (lifeOf(one)?.born ?? Infinity) <= limit)) return true
    line = line.flatMap((one) => [...childrenOf(one)]).filter((one) => !seen.has(one) && seen.add(one))
  }
  return false
}
export function yearsOf(birth: string | null, death: string | null) {
  const born = yearOf(birth)
  const died = yearOf(death)
  if (born && died) return `${born} – ${died}`
  if (born) return `нар. ${born}`
  return died && `пом. ${died}`
}
const image = /\.(webp|jpe?g|png|gif)$/i
const paper = /метри|свідоцт|документ|довідк|акт\b|запис|сповід|ревіз|перепис|паспорт|скан/i
const portrait = /портрет|фото|portrait|photo/i
/** How sure the family is that a picture shows this person: a cut out face, then a personal photograph. */
function marked({ gedcom_subtree }: Photo) {
  const { children } = (gedcom_subtree ?? {}) as { children?: { tag?: string; value?: string }[] }
  const has = (tag: string) => !!children?.some((line) => line.tag === tag && line.value === 'Y')
  if (has('_PRIM_CUTOUT')) return has('_CUTOUT') ? 3 : 2
  return has('_PERSONALPHOTO') ? 1 : 0
}
/** The small copy of a stored picture, light enough for a tree full of faces. */
export const smallCopy = (path: string) => path.replace(/\/full\.(webp|jpg)$/, '/preview.$1')
/** A portrait first, any other picture next. Scanned papers never stand in for a face. */
export function photoOf(files: Photo[]) {
  const pictures = files.filter(
    ({ object_path: path, title }) =>
      image.test(path ?? '') && !path?.startsWith('documents/') && !paper.test(title ?? ''),
  )
  const [sure] = files
    .filter((file) => image.test(file.object_path ?? '') && marked(file))
    .sort((a, b) => marked(b) - marked(a))
  const best = sure ?? pictures.find((file) => portrait.test(file.title ?? '')) ?? pictures[0]
  return best?.object_path ?? undefined
}
function grouped<T extends { person_id: string | null }>(rows: T[]) {
  const groups = new Map<string, T[]>()
  for (const row of rows) if (row.person_id) groups.set(row.person_id, [...(groups.get(row.person_id) ?? []), row])
  return groups
}
const isPast = (events: LifeEvent[], born = Infinity, today: Date) =>
  born <= today.getFullYear() - longest || events.some(({ kind }) => kind !== 'BIRT')
/** Leaves out what is not known. */
const known = (life: { [key in keyof Life]: Life[key] | undefined | false }) =>
  Object.fromEntries(Object.entries(life).filter(([, value]) => value)) as Life
export function livesOf(events: LifeEvent[], files: Photo[], portraits = new Map<string, string>(), today = new Date()) {
  const dates = grouped(events)
  const photos = grouped(files)
  const lives = new Map<string, Life>()
  for (const id of new Set([...dates.keys(), ...photos.keys(), ...portraits.keys()])) {
    const dated = (kind: string) =>
      dates.get(id)?.find((event) => event.kind === kind && event.date_text)?.date_text ?? null
    const years = yearsOf(dated('BIRT'), dated('DEAT'))
    // A portrait the family has chosen goes before any guess.
    const photo = portraits.get(id) ?? photoOf(photos.get(id) ?? [])
    const born = latestYear(dated('BIRT'))
    const past = isPast(dates.get(id) ?? [], born, today)
    lives.set(id, known({ years, born, photo, past }))
  }
  return lives
}
