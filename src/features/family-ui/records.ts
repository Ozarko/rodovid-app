import { getBrowserClient } from '../auth/browser-client'
import { pages } from './graph'
import type { Node } from './graph'

type Owner = 'person_id' | 'family_id' | 'event_id'
const citationFields =
  'id,page,source_text,notes,event_id,family_id,person_id,source_id,sources(id,title,author,publication,notes)'
const mediaFields = 'id,title,object_path,original_reference,event_id,source_id,family_id,person_id'
export function citations(signal: AbortSignal, owner?: Owner | 'source_id', id?: string) {
  return pages((a, b) => {
    const q = getBrowserClient().from('citations').select(citationFields)
    if (owner && id !== undefined) q.eq(owner, id)
    return q.order('id').range(a, b).abortSignal(signal)
  })
}
export function media(signal: AbortSignal, owner: Owner | 'source_id', id: string) {
  return pages((a, b) =>
    getBrowserClient().from('media_references').select(mediaFields).eq(owner, id).order('id').range(a, b).abortSignal(signal),
  )
}
export function sources(signal: AbortSignal) {
  return pages((a, b) =>
    getBrowserClient().from('sources').select('id,title,author,publication,notes').order('id').range(a, b).abortSignal(signal),
  )
}
function unique<T extends { id: string }>(rows: T[]) {
  return [...new Map(rows.map((r) => [r.id, r])).values()]
}
export async function profile(p: Node, signal: AbortSignal) {
  const db = getBrowserClient()
  const { data, error } = await db.from('people').select('notes').eq('id', p.id).abortSignal(signal).single()
  if (error) throw new Error('Missing person')
  const owners: [Owner, string][] = [['person_id', p.id]]
  p.families.forEach((id) => owners.push(['family_id', id]))
  const events = unique(
    (
      await Promise.all(
        owners.map(([key, id]) =>
          pages((a, b) =>
            db
              .from('events')
              .select('id,kind,date_text,notes,place,family_id')
              .eq(key === 'family_id' ? 'family_id' : 'person_id', id)
              .order('id')
              .range(a, b)
              .abortSignal(signal),
          ),
        ),
      )
    ).flat(),
  )
  events.forEach((e) => owners.push(['event_id', e.id]))
  const refs: Awaited<ReturnType<typeof citations>> = []
  const files: Awaited<ReturnType<typeof media>> = []
  for (const [key, id] of owners) {
    const [c, m] = await Promise.all([citations(signal, key, id), media(signal, key, id)])
    refs.push(...c)
    files.push(...m)
  }
  return { notes: data.notes, events, refs: unique(refs), files: unique(files) }
}
