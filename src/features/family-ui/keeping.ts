/** Private links to files, kept while the tab is open. The same link again means the browser does not load the picture again. */
const shelf = 'rodovid-links'
const minute = 60_000
/** A link lives for an hour, and is renewed a little earlier. */
export const hour = 60 * minute
export const spare = 10 * minute

/** The link to a file, and when it stops working. */
type Kept = Record<string, [link: string, until: number]>

let owner: string | undefined
let kept: Kept = {}

const room = () => (typeof sessionStorage === 'undefined' ? undefined : sessionStorage)

function put() {
  try {
    if (owner) room()?.setItem(shelf, JSON.stringify({ owner, kept }))
    else room()?.removeItem(shelf)
  } catch {
    // No room, or storage is forbidden. Then the links live only as long as the page.
  }
}
function remembered(): { owner?: string; kept?: Kept } {
  try {
    return JSON.parse(room()?.getItem(shelf) ?? '{}') as { owner?: string; kept?: Kept }
  } catch {
    return {}
  }
}
/** Links belong to one reader. For anybody else, and when nobody is signed in, they are thrown away. */
export function keepFor(session: { user: { id: string } } | null) {
  const reader = session?.user.id
  if (reader && reader === owner) return
  const before = reader ? remembered() : {}
  owner = reader
  kept = before.owner === reader ? (before.kept ?? {}) : {}
  put()
}
/** A link that will work long enough to be worth showing. */
export function linkTo(path: string, now: number) {
  const [link, until] = kept[path] ?? ['', 0]
  return until - now > spare ? { link, until } : undefined
}
/** Links asked for by someone who has left meanwhile are not kept for whoever came after. */
export function keep(reader: string, links: Map<string, string>, until: number, now: number) {
  if (reader !== owner) return
  const lasting = Object.entries(kept).filter(([, [, end]]) => end - now > spare)
  kept = { ...Object.fromEntries(lasting), ...Object.fromEntries([...links].map(([path, link]) => [path, [link, until]])) }
  put()
}
