import type { Node } from './graph'
import type { Photo } from './extras'
import { dateFrom, dateInWords, dayOf } from './dates.ts'
import { yearOf } from './life.ts'

export interface Happening {
  id: string
  kind: string
  /** The name of an event that is of no other kind. */
  title: string | null
  /** What went on around at that time, in the words of the family. */
  region: string | null
  date_text: string | null
  place: string | null
  notes: string | null
  family_id: string | null
  /** The vows in church, when the couple also signed at the registry on another day. */
  church?: boolean
}
export interface Photograph {
  path: string
  /** When it was taken, or what the paper is called. */
  taken?: string
  /** Unknown for a file that only waits for approval. */
  photo?: Photo
}
export interface Chapter {
  key: string
  name: string
  /** The year as the record gives it, with its doubt: "бл. 1890". */
  year: string | undefined
  date: string | undefined
  place: string | undefined
  notes: string | null
  region: string | null
  family: string | null
  photos: Photograph[]
  order: number
}
export const kinds: Record<string, string> = {
  BIRT: 'Народження',
  CHR: 'Хрещення',
  MARR: 'Шлюб',
  RESI: 'Проживання',
  DEAT: 'Смерть',
  BURI: 'Поховання',
  EVEN: 'Інша подія',
}
export const vows = 'Вінчання'
export const nameOf = ({ kind, title, church }: Pick<Happening, 'kind' | 'title' | 'church'>) =>
  title ?? (church ? vows : kinds[kind]) ?? 'Подія'
type Wedding = Pick<Happening, 'kind' | 'family_id'> & Partial<Pick<Happening, 'title' | 'place'>>
export const inChurch = ({ title, place }: Wedding) => title === vows || /церкв|костел|собор|храм|парафі/i.test(place ?? '')
/** A couple marries once. Two records of it are the vows in church and the signature at the registry. */
export function vowed<T extends Wedding>(events: T[]): (T & { church?: boolean })[] {
  const signed = new Set(events.filter((one) => one.kind === 'MARR' && !inChurch(one)).map(({ family_id }) => family_id))
  return events.map((one) => (one.kind === 'MARR' && signed.has(one.family_id) && inChurch(one) ? { ...one, church: true } : one))
}
/** "Україна, с.Назва" becomes "с. Назва". The country is said only when nothing else is known, or when it is another one. */
export function placeInWords(place: string | null) {
  const text = place?.replace(/\s+/g, ' ').trim()
  return text?.replace(/^Україна[,\s]+(?=\S)/, '').replace(/(^|\s)(с|м|смт)\.(?=\S)/g, '$1$2. ') ?? undefined
}
const first = -1
const last = 1e9
/** Without a date a birth still comes first, and a burial last. */
const natural: Record<string, number> = { BIRT: first, CHR: 0, DEAT: last, BURI: last + 1 }
/** Tells where an event stands among the others. Without a date a baptism follows the birth. */
function ordering(events: Happening[]) {
  const born = dayOf(events.find(({ kind, date_text }) => kind === 'BIRT' && date_text)?.date_text ?? null)
  return ({ date_text, kind }: Happening) =>
    dayOf(date_text) ?? (kind === 'CHR' && born ? born + 0.5 : (natural[kind] ?? last - 1))
}
/** Events that say something, as they followed one another. */
export function inOrder(events: Happening[]) {
  const orderOf = ordering(events)
  return events
    .filter((one) => one.date_text ?? one.place ?? one.notes ?? one.title ?? one.region)
    .sort((a, b) => orderOf(a) - orderOf(b))
}

/** Whoever was born, lived, moved or died there most likely had a home there. A wedding or a burial says nothing of it. */
const moves = new Set(['Новий дім', 'Переїзд', 'Еміграція'])
const atHome = ({ kind, title }: Happening) => ['BIRT', 'RESI', 'DEAT'].includes(kind) || moves.has(title ?? '')
/** The name of a country alone tells of no home, and nobody lives in a church. */
const nowhere = /^(Україна|Польща|США|Росія|Канада|Німеччина|Австрія)$|церкв|парафі|костел|собор|лікарн|цвинтар/i
/** Places where the person probably lived, in the order they came to them. */
export function placesOf(events: Happening[]) {
  const places = new Map<string, Happening[]>()
  for (const event of inOrder(events).filter(atHome)) {
    const place = placeInWords(event.place)
    if (place && !nowhere.test(place)) places.set(place, [...(places.get(place) ?? []), event])
  }
  return [...places].map(([place, events]) => ({ place, events }))
}

const shot = /(?:IMG|PXL)_((?:19|20)\d\d)(\d\d)(\d\d)/
/** Phones and cameras put the day into the name of a picture. People write it in words. */
function shotOf(title: string | null) {
  const [, year, month] = shot.exec(title ?? '') ?? []
  const date = dateFrom(year && month ? `${month}.${year}` : (title ?? ''))
  const taken = dateInWords(date ?? null)
  return date && taken ? { taken, year: yearOf(date), order: dayOf(date) ?? 0 } : undefined
}
/** What people told counts more than the name of the file. */
function dayTold({ title, description, date_text }: Photo) {
  if (!date_text) return description === null ? shotOf(title) : undefined
  const taken = dateInWords(date_text)
  return taken ? { taken, year: yearOf(date_text), order: dayOf(date_text) ?? 0 } : undefined
}
/** The date a form starts with, while nobody has written one down. */
export const takenOf = (photo: Photo) => dateInWords(photo.date_text) ?? photo.date_text ?? dayTold(photo)?.taken ?? ''
/** Scans of records stand by their events, dated photographs in their time, and the rest waits at the end. */
function albums(files: Photo[], known: Set<string>) {
  const dated = new Map<string, Chapter>()
  const scans = new Map<string, Photograph[]>()
  const undated: Photograph[] = []
  const papers: Photograph[] = []
  for (const photo of files) {
    const { path, title, events, description } = photo
    const day = dayTold(photo)
    const told = { path, photo }
    const own = events.filter((id) => known.has(id))
    for (const id of own) scans.set(id, [...(scans.get(id) ?? []), told])
    if (own.length) continue
    const name = description ?? title
    if (photo.kind === 'document') papers.push({ ...told, ...(name && { taken: name }) })
    else if (!day) undated.push(told)
    else {
      const album = dated.get(day.taken) ?? {
        ...{ key: `album ${day.taken}`, name: 'Світлини', year: day.year, date: day.taken, order: day.order },
        ...{ place: undefined, notes: null, region: null, family: null, photos: [] },
      }
      album.photos.push({ ...told, taken: day.taken })
      dated.set(day.taken, album)
    }
  }
  return { dated: [...dated.values()], scans, undated, papers }
}
/** A life in order: events, and between them the photographs taken at that time. */
export function chronicle(events: Happening[], files: Photo[], proven: (id: string) => boolean) {
  const { dated, scans, undated, papers } = albums(files, new Set(events.map(({ id }) => id)))
  const orderOf = ordering(events)
  const told = events
    // An empty record says nothing to a reader.
    .filter((event) => event.date_text ?? event.place ?? event.notes ?? event.title ?? event.region ?? (scans.has(event.id) || proven(event.id)))
    .map((event): Chapter => {
      const words = dateInWords(event.date_text)
      return {
        key: event.id,
        name: nameOf(event),
        year: yearOf(event.date_text),
        // A bare year is already said by the large numerals.
        date: words && /\p{L}{3,}.*\s\d{3,4}/u.test(words) && !/^близько \d/.test(words) ? words : undefined,
        place: placeInWords(event.place),
        notes: event.notes,
        region: event.region,
        family: event.family_id,
        photos: scans.get(event.id) ?? [],
        order: orderOf(event),
      }
    })
  return { chapters: [...told, ...dated].sort((a, b) => a.order - b.order), undated, papers }
}
/** Families this person founded. The family they were born into has events of its own, such as their parents' marriage. */
export const founded = (person: Node) => [...person.founded.keys()]
const status = /^СТАТУС:\s*([^.\n]+)(?:\.[^\S\n]*|$)/m
/** How well the record is proven stands on a line of its own, at the beginning of the notes or further in them. */
export function standing(notes: string | null) {
  const [, proof = ''] = status.exec(notes ?? '') ?? []
  const calm = proof.toLowerCase()
  return {
    proof: calm && calm.charAt(0).toUpperCase() + calm.slice(1),
    text: (notes ?? '').replace(status, '').trim(),
  }
}
