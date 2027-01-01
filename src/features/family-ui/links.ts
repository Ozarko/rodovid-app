import { useQuery } from '@tanstack/react-query'
import { getBrowserClient } from '../auth/browser-client'
import type { Photograph } from './chapters'
import { hour, keep, linkTo, spare } from './keeping'
import { useMember } from './member'

interface Signed {
  links: Map<string, string>
  /** When the first of them stops working. */
  until: number
}
/** Links to private files, valid for an hour. Only those that are not kept yet are asked for. */
async function sign(reader: string, paths: string[]): Promise<Signed> {
  const now = Date.now()
  const links = new Map<string, string>()
  let until = now + hour
  for (const path of paths) {
    const known = linkTo(path, now)
    if (!known) continue
    links.set(path, known.link)
    until = Math.min(until, known.until)
  }
  const missing = paths.filter((path) => !links.has(path))
  if (!missing.length) return { links, until }
  const { data, error } = await getBrowserClient().storage.from('family-archive').createSignedUrls(missing, hour / 1000)
  // Otherwise nothing would be asked again until the hour is over.
  if (error) throw new Error('Links not signed', { cause: error })
  // A missing file leaves its person with the stitched sign.
  const fresh = new Map(
    data.flatMap(({ path, signedUrl, error }) => (path && signedUrl && !error ? [[path, signedUrl] as const] : [])),
  )
  keep(reader, fresh, now + hour, now)
  return { links: new Map([...links, ...fresh]), until }
}
/** Private links to the given files. They are renewed before they expire. */
export function useLinks(paths: string[]) {
  const { userId } = useMember()
  return useQuery({
    queryKey: ['photos', userId, paths],
    enabled: paths.length > 0,
    retry: false,
    staleTime: ({ state: { data, dataUpdatedAt } }) => (data ? Math.max(0, data.until - spare - dataUpdatedAt) : 0),
    refetchInterval: ({ state: { data } }) => (data ? Math.max(60_000, data.until - spare - Date.now()) : false),
    queryFn: () => sign(userId, paths),
  }).data?.links
}
export const said = (name: string, { photo, taken }: Photograph) =>
  photo?.description ?? [photo?.kind === 'document' ? 'Документ' : 'Світлина', name, taken].filter(Boolean).join(', ')
