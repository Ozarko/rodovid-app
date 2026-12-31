import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { extras, stillTheirs } from './extras'
import { pages } from './graph'
import { livesOf, smallCopy } from './life'
import { useMember } from './member'

const minute = 60_000

/** Years and photographs. The tree stands without them, so they load on their own. */
export function useLives() {
  const { userId } = useMember()
  return useQuery({
    queryKey: ['lives', userId],
    retry: false,
    // Photo links are private and live for an hour, so they are renewed earlier.
    staleTime: 45 * minute,
    refetchInterval: 45 * minute,
    queryFn: async ({ signal }) => {
      const db = getBrowserClient()
      const [events, files, known] = await Promise.all([
        pages((a, b) =>
          db
            .from('events')
            .select('id,person_id,kind,date_text')
            .in('kind', ['BIRT', 'DEAT', 'BURI'])
            .not('person_id', 'is', null)
            .order('id')
            .range(a, b)
            .abortSignal(signal),
        ),
        pages((a, b) =>
          db
            .from('media_references')
            .select('id,person_id,title,object_path,gedcom_subtree')
            .not('person_id', 'is', null)
            .not('object_path', 'is', null)
            .order('id')
            .range(a, b)
            .abortSignal(signal),
        ),
        extras(signal),
      ])
      const lives = livesOf(
        events.filter(({ id }) => !known.hidden.event.has(id)),
        stillTheirs(files, known),
        known.portraits,
      )
      return { lives, links: await sign([...lives.values()].flatMap(({ photo }) => (photo ? smallCopy(photo) : []))) }
    },
  })
}
/** Links to private files, valid for an hour. */
export async function sign(paths: string[]) {
  if (!paths.length) return new Map<string, string>()
  const { data } = await getBrowserClient().storage.from('family-archive').createSignedUrls(paths, 3600)
  // A missing file leaves its person with the stitched sign.
  return new Map(
    (data ?? []).flatMap(({ path, signedUrl, error }) =>
      path && signedUrl && !error ? [[path, signedUrl] as const] : [],
    ),
  )
}
/** What is known of one person, ready to show. */
export function useLife() {
  const { data } = useLives()
  return (id: string) => {
    const life = data?.lives.get(id)
    return { years: life?.years, past: life?.past, photo: data?.links.get(smallCopy(life?.photo ?? '')) }
  }
}
