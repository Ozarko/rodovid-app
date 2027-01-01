import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import { stillTheirs } from './extras'
import { pages } from './graph'
import { livesOf, smallCopy } from './life'
import { useLinks } from './links'
import { useMember } from './member'
import { extrasOf } from './shared-reads'

/** Years and photographs. The tree stands without them, so they load on their own. */
export function useLives() {
  const { userId } = useMember()
  const read = useQuery({
    queryKey: ['lives', userId],
    retry: false,
    queryFn: async ({ client, signal }) => {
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
        client.query(extrasOf(userId)),
      ])
      return livesOf(
        events.filter(({ id }) => !known.hidden.event.has(id)),
        stillTheirs(files, known),
        known.portraits,
      )
    },
  })
  const lives = read.data
  const paths = useMemo(() => [...(lives?.values() ?? [])].flatMap(({ photo }) => (photo ? smallCopy(photo) : [])), [lives])
  return { lives, links: useLinks(paths), isError: read.isError }
}
/** What is known of one person, ready to show. */
export function useLife() {
  const { lives, links } = useLives()
  return (id: string) => {
    const life = lives?.get(id)
    return { years: life?.years, past: life?.past, born: life?.born, photo: links?.get(smallCopy(life?.photo ?? '')) }
  }
}
