/** Where a reader stood in the tree: the chosen person, and the camera measured from them. */
export interface Place<Camera> {
  id: string
  camera: Camera
}
/**
 * Remembers the places of one reader until the page is reloaded.
 * Every entry of the browser history has its own, so Back opens the tree just as it was left there.
 */
export function atlas<Camera>() {
  let reader: string | undefined
  let last: Place<Camera> | undefined
  const visits = new Map<string, Place<Camera>>()
  const open = (who: string) => {
    if (reader === who) return
    reader = who
    last = undefined
    visits.clear()
  }
  return {
    keep(who: string, visit: string, place: Place<Camera>) {
      open(who)
      last = place
      visits.set(visit, place)
    },
    last(who: string) {
      open(who)
      return last
    },
    /** The place of this very entry. A new one continues from the last place, if it is about the same person. */
    find(who: string, visit: string, chosen: string | null | undefined) {
      open(who)
      return visits.get(visit) ?? (last?.id === chosen ? last : undefined)
    },
  }
}
