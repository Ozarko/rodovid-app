import { useQuery } from '@tanstack/react-query'
import type { Photograph } from './chapters'
import { sign } from './lives'
import { useMember } from './member'

const hour = 3_600_000
/** Private links to the given files. They are renewed before they expire. */
export function useLinks(paths: string[]) {
  const { userId } = useMember()
  return useQuery({
    queryKey: ['photos', userId, paths],
    enabled: paths.length > 0,
    staleTime: 0.75 * hour,
    retry: false,
    queryFn: () => sign(paths),
  }).data
}
export const said = (name: string, { photo, taken }: Photograph) =>
  photo?.description ?? [photo?.kind === 'document' ? 'Документ' : 'Світлина', name, taken].filter(Boolean).join(', ')
