import { villageOf } from './dwelling.ts'

/** A map of a village or of the whole land. The old and the new picture share one frame. */
export interface LandMap {
  id: string
  title: string
  old_title: string | null
  old_path: string | null
  now_path: string
  width: number
  height: number
  /** What the numbers on the picture stand for, in their order. */
  marks: (string | null)[]
  credit: string
  overview: number | null
}
export interface Point {
  id: string
  village: string
  title: string
  kind: string
  house: number | null
  latitude: number | null
  longitude: number | null
  precision_kind: string
  radius_m: number | null
  years: string
  about: string
  source: string
  proof: string
  links: string[]
  note: string
}
export interface Dweller {
  point_id: string
  person_id: string
  years: string
  doings: string[]
  certainty: string
}
export interface Rows {
  maps: LandMap[]
  villages: { name: string; places: string[]; title: string | null; map_id: string | null }[]
  points: Point[]
  people: Dweller[]
}
/** A point with the people that the records or relatives connect with it. */
export interface Spot extends Point {
  people: Dweller[]
}
export interface Settlement {
  name: string
  title: string | null
  /** The places as the events write them. */
  places: string[]
  map: LandMap | undefined
  /** Points that have a number on the map. A neighbouring village may have its own there. */
  marked: { mark: number; spot: Spot }[]
  /** What is told of the village as a whole. */
  whole: Spot[]
  /** Everything else but houses: some have a point that the picture does not show, some have none. */
  others: Spot[]
  houses: Spot[]
}
export interface Land {
  /** Maps of the whole land, in their order. */
  overview: LandMap[]
  settlements: Map<string, Settlement>
}
const general = new Set(['село', 'місто'])

export function landOf({ maps, villages, points, people }: Rows): Land {
  const spots = new Map(points.map((point) => [point.id, { ...point, people: [] as Dweller[] }]))
  for (const one of people) spots.get(one.point_id)?.people.push(one)
  const named = [...villages].sort((a, b) => a.name.localeCompare(b.name, 'uk'))
  const settlements = named.flatMap(({ map_id, ...village }) => {
    const own = [...spots.values()].filter((spot) => spot.village === village.name)
    // Nothing here may be read by this person, so the village is not offered.
    if (!own.length) return []
    const map = maps.find(({ id }) => id === map_id)
    const marked = (map?.marks ?? []).flatMap((id, i) => {
      const spot = spots.get(id ?? '')
      return spot ? [{ mark: i + 1, spot }] : []
    })
    const left = own.filter(({ id }) => !marked.some(({ spot }) => spot.id === id))
    const settlement: Settlement = {
      ...village,
      map,
      marked,
      whole: left.filter(({ kind }) => general.has(kind)),
      others: left.filter(({ kind, house }) => !general.has(kind) && house === null),
      houses: left.filter(({ house }) => house !== null).sort((a, b) => (a.house ?? 0) - (b.house ?? 0)),
    }
    return [[village.name, settlement] as const]
  })
  const overview = maps.filter((map) => map.overview !== null).sort((a, b) => (a.overview ?? 0) - (b.overview ?? 0))
  return { overview, settlements: new Map(settlements) }
}
/** The village of an event. Events write the whole place, so two villages of one name are never taken for one. */
export const settledAt = ({ settlements }: Land, place: string | null) =>
  [...settlements.values()].find(({ places }) => place !== null && places.includes(place))

/** How the page of a house names this village. */
export const villageName = ({ places }: Settlement) => places.map(villageOf).find((name) => name !== undefined)

const lived = /^жи(в|л)|народ|^хата|виріс/
/** Places here where this person was at home. A burial or a mention in a note is no home. */
export const homesIn = (land: Land, { name }: Settlement, person: string) => {
  const one = land.settlements.get(name)
  const all = one ? [...one.marked.map(({ spot }) => spot), ...one.others, ...one.houses] : []
  return all.filter(
    (spot) =>
      spot.village === name &&
      spot.people.some(({ person_id, doings }) => person_id === person && doings.some((doing) => lived.test(doing))),
  )
}
const proofs: Record<string, string> = {
  document: 'є документ',
  old_map: 'за старою картою',
  family: 'зі слів родини',
  conclusion: 'висновок дослідження',
  article: 'за статтею',
}
const metres = (radius: number) =>
  radius < 1000 ? `${String(radius)} м` : `${String(radius / 1000).replace('.', ',')} км`
/** How far to trust the point, and what it rests on. */
export function trustIn({ precision_kind, radius_m, proof }: Point) {
  const within = radius_m ? `, у межах ${metres(radius_m)}` : ''
  const places: Record<string, string> = {
    exact: 'Місце точне',
    near: `Місце приблизне${within}`,
    told: `Місце показала родина${within}`,
    unknown: 'Місце на карті невідоме',
  }
  const same = precision_kind === 'told' && proof === 'family'
  return [places[precision_kind], !same && proofs[proof]].filter(Boolean).join(', ')
}
const closeness = { exact: 17, near: 15, told: 15 } as Record<string, number>
/** The point on a modern map, opened only when somebody asks for it. */
export function openMap({ latitude, longitude, precision_kind, radius_m }: Point) {
  if (latitude === null || longitude === null) return undefined
  const [lat, lon] = [String(latitude), String(longitude)]
  const zoom = (radius_m ?? 0) > 3000 ? 11 : (closeness[precision_kind] ?? 14)
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=${String(zoom)}/${lat}/${lon}`
}
