/** Width and height of a picture in its own pixels. */
export interface Size {
  width: number
  height: number
}
/** What the round frame shows: its middle as parts of the picture, and how close it is. At 1 the shorter side fills it. */
export interface Crop {
  x: number
  y: number
  zoom: number
}
/** A place on the frame, counted from its middle in widths of the frame. */
export interface Point {
  x: number
  y: number
}
interface Tagged {
  id: string | null
  x: number | null
  y: number | null
}
const middle: Point = { x: 0, y: 0 }
const within = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

/** The longest side of a portrait that is sent. */
const longest = 800
/** Any closer, and a face falls apart into spots. */
const fewest = 120
export const closest = ({ width, height }: Size) => within(Math.min(width, height) / fewest, 1, 8)

/** Side of the square that is cut out, in pixels of the picture. */
export const sideOf = ({ width, height }: Size, { zoom }: Crop) => Math.min(width, height) / zoom

/** The picture always covers the whole frame. */
export function held(size: Size, crop: Crop): Crop {
  const zoom = within(crop.zoom, 1, closest(size))
  const side = sideOf(size, { ...crop, zoom })
  const inside = (at: number, length: number) => {
    const edge = side / length / 2
    return within(at, edge, 1 - edge)
  }
  return { x: inside(crop.x, size.width), y: inside(crop.y, size.height), zoom }
}
/** Brings the spot of the picture that lies under one place of the frame to another place, closer or farther. */
function carried(size: Size, crop: Crop, zoom: number, [from, to]: [Point, Point]): Crop {
  const near = within(zoom, 1, closest(size))
  const was = sideOf(size, crop)
  const side = sideOf(size, { ...crop, zoom: near })
  return held(size, {
    x: crop.x + (from.x * was - to.x * side) / size.width,
    y: crop.y + (from.y * was - to.y * side) / size.height,
    zoom: near,
  })
}
export const moved = (size: Size, crop: Crop, by: Point) => carried(size, crop, crop.zoom, [middle, by])
/** The spot under the given place stays where it is. */
export const zoomed = (size: Size, crop: Crop, zoom: number, at = middle) => carried(size, crop, zoom, [at, at])

/** Where the fingers are together, and how far apart. One finger or a mouse has no spread. */
function grasp([one = middle, two = one]: Point[]) {
  return { at: { x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 }, spread: Math.hypot(one.x - two.x, one.y - two.y) }
}
/** The picture follows one finger, or two that also spread it. */
export function dragged(size: Size, crop: Crop, before: Point[], after: Point[]) {
  const from = grasp(before)
  const to = grasp(after)
  const wider = from.spread > 0 && to.spread > 0 ? to.spread / from.spread : 1
  return carried(size, crop, crop.zoom * wider, [from.at, to.at])
}
/** Begins at the face someone has pointed out. The more people on the picture, the smaller each face is. */
export function startOf(size: Size, person: string, people: Tagged[] = []): Crop {
  const face = people.find(({ id, x, y }) => id === person && x !== null && y !== null)
  if (!face) return held(size, { x: 0.5, y: 0.42, zoom: 1 })
  return held(size, { x: face.x ?? 0.5, y: face.y ?? 0.42, zoom: Math.min(1 + people.length / 2, 3) })
}
/** Where the whole picture lies around the frame, in hundredths of the frame. */
export function placed(size: Size, crop: Crop) {
  const side = sideOf(size, crop)
  const [across, down] = [size.width / side, size.height / side]
  return {
    width: across * 100,
    height: down * 100,
    left: (0.5 - crop.x * across) * 100,
    top: (0.5 - crop.y * down) * 100,
  }
}
/** Whole pixels to cut out, and the side of the result. It is never larger than what was cut. */
export function cutOf(size: Size, crop: Crop) {
  const safe = held(size, crop)
  const side = Math.max(1, Math.floor(sideOf(size, safe)))
  const start = (at: number, length: number) => within(Math.round(at * length - side / 2), 0, length - side)
  return { x: start(safe.x, size.width), y: start(safe.y, size.height), side, out: Math.min(side, longest) }
}
