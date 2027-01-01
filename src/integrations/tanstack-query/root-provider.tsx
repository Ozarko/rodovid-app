import { QueryClient } from '@tanstack/react-query'

/** The archive changes rarely. What has been read serves for an hour, and every change of one's own reads it anew. */
const hour = 3_600_000

export function getContext() {
  const queryClient = new QueryClient({
    // A timer would keep the build of the pages waiting, and there is nothing to forget there.
    defaultOptions: { queries: { staleTime: hour, gcTime: typeof window === 'undefined' ? Infinity : hour } },
  })

  return {
    queryClient,
  }
}
