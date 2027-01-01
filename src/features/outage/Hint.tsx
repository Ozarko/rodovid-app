import { useQueryClient } from '@tanstack/react-query'
import { useWatch } from './return'
import type { Trouble } from './trouble'
import { addressed, hintOf } from './words'

/** Who is reading, when it is known. Without the archive it often is not. */
function useReader() {
  const known = useQueryClient().getQueriesData<{ role: string } | null>({ queryKey: ['family-membership'] })
  return known.map(([, member]) => member?.role).find((role) => role !== undefined)
}
/** What the administrator can do about it. A relative who is known as one is not troubled with it. */
export function Hint({ trouble }: { trouble: Trouble }) {
  const role = useReader()
  const hint = hintOf(trouble, useWatch().reason)
  if (!hint || (role && role !== 'admin')) return null
  return (
    <small className="outage-hint">
      {addressed(hint, role === 'admin')}{' '}
      <a href={hint.href} target="_blank" rel="noreferrer">
        {hint.label}
      </a>
    </small>
  )
}
