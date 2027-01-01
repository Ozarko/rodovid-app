import { getBrowserClient } from '../auth/browser-client'
import { pages } from './graph'

/** Someone on a picture: a person of the tree by id, or only a name when they are not in it. */
export interface Tag {
  id: string | null
  name: string | null
  /** The middle of the face, as parts of the width and the height. Unknown for someone who is only named. */
  x: number | null
  y: number | null
}
/** One picture of the archive and what people told about it. */
export interface Photo {
  id: string
  path: string
  kind: 'photo' | 'document'
  /** Grows with every approved change. A proposal says which one its author has seen. */
  revision: number
  /** The name the import gave the file. A picture the family told about has a description instead. */
  title: string | null
  description: string | null
  date_text: string | null
  events: string[]
  people: Tag[]
}
export interface Hidden {
  person: Set<string>
  event: Set<string>
  photo: Set<string>
  address: Set<string>
}
export interface Extras {
  hidden: Hidden
  /** Pictures the family sees, by the place of their file. */
  photos: Map<string, Photo>
  portraits: Map<string, string>
  /** The name of an event that is of no other kind, and what the AI tells of the region at that time. */
  details: Map<string, { title: string | null; region: string | null }>
}
const absent = new Set(['PGRST202', 'PGRST205', '42P01', '42883'])
/** The database does not know this table or function yet. */
export const isAbsent = (code: string | undefined) => !!code && absent.has(code)
/** The archive stays readable where the migration with these tables has not been applied yet. */
export async function ifThere<T, F = never>(rows: Promise<T[]>, otherwise?: () => Promise<F[]>): Promise<(T | F)[]> {
  try {
    return await rows
  } catch (error) {
    const { code } = ((error as Error).cause ?? {}) as { code?: string }
    if (isAbsent(code)) return otherwise ? otherwise() : []
    throw error
  }
}
/** What went on in these places. The places are written just as the events write them, commas and all. */
export function stories(places: (string | null)[], signal: AbortSignal) {
  const named = [...new Set(places.filter((place) => place !== null))]
  if (!named.length) return Promise.resolve([])
  const all = `{${named.map((place) => `"${place.replace(/["\\]/g, '\\$&')}"`).join(',')}}`
  return ifThere(
    pages((a, b) =>
      getBrowserClient()
        .from('place_stories')
        .select('places,from_year,to_year,scope,story,source_name,source_url')
        .overlaps('places', all)
        .order('id')
        .range(a, b)
        .abortSignal(signal),
    ),
  )
}
/** What an administrator agreed to put away. */
export async function hiddenRecords(signal: AbortSignal): Promise<Hidden> {
  const rows = await ifThere(
    pages((a, b) =>
      getBrowserClient()
        .from('hidden_records')
        .select('record_kind,record_id')
        .order('record_id')
        .range(a, b)
        .abortSignal(signal),
    ),
  )
  const away = (kind: string) =>
    new Set(rows.filter(({ record_kind }) => record_kind === kind).map(({ record_id }) => record_id))
  return { person: away('person'), event: away('event'), photo: away('photo'), address: away('address') }
}
async function described(signal: AbortSignal): Promise<Photo[]> {
  const rows = await pages((a, b) =>
    getBrowserClient()
      .from('photos')
      .select(
        'id,path,kind,revision,description,date_text,photo_people(person_id,name,x,y),photo_events(event_id)',
      )
      .order('id')
      .range(a, b)
      .abortSignal(signal),
  )
  return rows.map(({ photo_people, photo_events, kind, ...photo }) => ({
    ...photo,
    title: null,
    kind: kind === 'document' ? 'document' : 'photo',
    people: photo_people.map(({ person_id, ...tag }) => ({ id: person_id, ...tag })),
    events: photo_events.map(({ event_id }) => event_id),
  }))
}
/** The same pictures as the import left them: one row for every person and event. */
async function imported(signal: AbortSignal): Promise<Photo[]> {
  const rows = await pages((a, b) =>
    getBrowserClient()
      .from('media_references')
      .select('id,title,object_path,person_id,event_id')
      .not('object_path', 'is', null)
      .order('id')
      .range(a, b)
      .abortSignal(signal),
  )
  const photos = new Map<string, Photo>()
  for (const { title, object_path: path, person_id, event_id } of rows) {
    if (!path) continue
    const photo: Photo = photos.get(path) ?? {
      ...{ kind: path.startsWith('documents/') ? 'document' : 'photo', revision: 0 },
      ...{ id: path, path, title, description: null, date_text: null },
      ...{ events: [], people: [] },
    }
    if (event_id && !photo.events.includes(event_id)) photo.events.push(event_id)
    if (person_id && !photo.people.some(({ id }) => id === person_id))
      photo.people.push({ id: person_id, name: null, x: null, y: null })
    photos.set(path, photo)
  }
  return [...photos.values()]
}
/** What relatives added to the imported tree: descriptions of photographs, chosen portraits and what is put away. */
export async function extras(signal: AbortSignal): Promise<Extras> {
  const [hidden, photos, portraits, details] = await Promise.all([
    hiddenRecords(signal),
    ifThere(described(signal), () => imported(signal)),
    ifThere(
      pages((a, b) =>
        getBrowserClient()
          .from('portraits')
          .select('person_id,path')
          .order('person_id')
          .range(a, b)
          .abortSignal(signal),
      ),
    ),
    ifThere(
      pages((a, b) =>
        getBrowserClient()
          .from('event_details')
          .select('event_id,title,region')
          .order('event_id')
          .range(a, b)
          .abortSignal(signal),
      ),
    ),
  ])
  return {
    hidden,
    photos: new Map(photos.filter(({ id }) => !hidden.photo.has(id)).map((photo) => [photo.path, photo])),
    portraits: new Map(portraits.map(({ person_id, path }) => [person_id, path])),
    details: new Map(details.map(({ event_id, ...told }) => [event_id, told])),
  }
}
interface File {
  person_id: string | null
  object_path: string | null
}
/** Files of the import that still show their person. */
export const stillTheirs = <T extends File>(files: T[], { photos }: Extras) =>
  files.filter(({ object_path, person_id }) => photos.get(object_path ?? '')?.people.some(({ id }) => id === person_id))
/** The photographs of one person: those they are named on, and those of their events. */
export const albumOf = (person: string, events: Set<string>, { photos }: Extras) =>
  [...photos.values()].filter(
    ({ people, events: shown }) => people.some(({ id }) => id === person) || shown.some((id) => events.has(id)),
  )
/** A picture as the author of a proposal sees it. The database refuses the proposal if it has changed since. */
export const seen = ({ revision, kind, description, date_text, events, people }: Photo) => ({
  ...{ revision, kind, description, date_text, events: [...events].sort() },
  people: people.flatMap(({ id }) => id ?? []).sort(),
  names: people.flatMap(({ name }) => name ?? []).sort(),
})
