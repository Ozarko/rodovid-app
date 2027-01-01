import { Link, useLocation } from '@tanstack/react-router'
import type { ZoomTransform } from 'd3'
import { startTransition, useCallback, useContext, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { Sign } from './Act'
import { TreeSelection, useMember } from './member'
import { atlas } from './places'

const places = atlas<ZoomTransform>()
/** While a story is open, nobody moves in the tree. */
const still = () => () => undefined

/** Who is chosen in the tree, and the place where the reader left it. */
export function usePlace(selection: [string | null, (id: string) => void], fresh: boolean) {
  const [id, set] = selection
  const { userId } = useMember()
  const visit = useLocation({ select: ({ state }) => state.__TSR_key ?? '' })
  const [entry] = useState(visit)
  const [place] = useState(() => places.find(userId, entry, fresh ? undefined : id))
  const [back, forget] = useState(place?.id)
  useLayoutEffect(() => {
    if (back) set(back)
  }, [back, set])
  const pick = useCallback(
    (id: string) => {
      // The new family is laid out in pieces, so the finger is answered and the swallow keeps moving.
      startTransition(() => {
        forget(undefined)
        set(id)
      })
    },
    [set],
  )
  return {
    chosen: back ?? id,
    pick,
    standAt: (id: string) => ({
      start: place?.id === id ? place.camera : undefined,
      leave: (camera: ZoomTransform) => {
        places.keep(userId, entry, { id, camera })
      },
    }),
  }
}
/** The way from a story to the place in the tree where it was opened. Without one, a story shows its person there. */
export function Return({ otherwise = 'Показати в дереві' }: { otherwise?: string }) {
  const { userId } = useMember()
  const select = useContext(TreeSelection)?.[1]
  // The tree leaves only when this page is already drawn, so its place is read again right after that.
  const place = useSyncExternalStore(still, () => places.last(userId), () => undefined)
  return (
    <Link
      className="return"
      to="/ui/tree"
      onClick={() => {
        if (place) select?.(place.id)
      }}
    >
      <Sign sign="back" />
      {place ? 'Назад до дерева' : otherwise}
    </Link>
  )
}
