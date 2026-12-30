import { z } from 'zod'
import { requireInvitationOnly } from '../../integrations/supabase/auth-settings'
import { getBrowserClient } from '../auth/browser-client'
import type { LiveProjection } from '../../domain/gedcom/update-plan'
import { planGedcomUpdate } from '../../domain/gedcom/update-plan'
import { emptyProjection, projectCandidate, reconstructBaseline, summarySchema, countReviewRows } from './research-model'
import type { Preview } from './research-model'

const PAGE_SIZE = 500
interface Page<T> { data: T[] | null; error: unknown }
export async function collectPages<T>(fetchPage: (start: number, end: number) => PromiseLike<Page<T>>): Promise<T[]> {
  const result: T[] = []
  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await fetchPage(start, start + PAGE_SIZE - 1)
    if (error || data === null) throw new Error('Unable to load research data')
    result.push(...data)
    if (data.length < PAGE_SIZE) return result
  }
}

async function loadLive(): Promise<LiveProjection> {
  const client = getBrowserClient()
  const [people, families, family_members, sources, events, citations, media_references] = await Promise.all([
    collectPages((start, end) => client.from('people').select('*').order('id').range(start, end)),
    collectPages((start, end) => client.from('families').select('*').order('id').range(start, end)),
    collectPages((start, end) => client.from('family_members').select('*')
      .order('family_id').order('person_id').order('role').range(start, end)),
    collectPages((start, end) => client.from('sources').select('*').order('id').range(start, end)),
    collectPages((start, end) => client.from('events').select('*').order('id').range(start, end)),
    collectPages((start, end) => client.from('citations').select('*').order('id').range(start, end)),
    collectPages((start, end) => client.from('media_references').select('*').order('id').range(start, end)),
  ])
  return { people, families, family_members, sources, events, citations, media_references }
}

async function latestImport() {
  const { data, error } = await getBrowserClient().from('genealogy_imports').select('id')
    .order('imported_at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle()
  if (error) throw new Error('Unable to load baseline')
  return data?.id ?? null
}

async function loadBase(id: string | null) {
  if (id === null) return emptyProjection()
  const { data, error } = await getBrowserClient().from('research_updates').select('candidate_projection')
    .eq('status', 'applied').eq('applied_import_id', id).single()
  if (error) throw new Error('Accepted baseline unavailable')
  return reconstructBaseline(data.candidate_projection, id)
}

async function fingerprint(bytes: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function previewFile(file: File): Promise<Preview> {
  if (file.size > 16 * 1024 * 1024 || file.size === 0) throw new Error('Invalid file size')
  const bytes = await file.arrayBuffer()
  const candidate = projectCandidate(bytes, file.name, crypto.randomUUID(), await fingerprint(bytes))
  const baseImportId = await latestImport()
  const [base, live] = await Promise.all([loadBase(baseImportId), loadLive()])
  if (await latestImport() !== baseImportId) throw new Error('Baseline changed')
  const plan = planGedcomUpdate(base, live, candidate.projection)
  plan.issues.push(...candidate.issues)
  return { ...candidate, baseImportId, plan }
}

export async function stagePreview(preview: Preview) {
  await requireInvitationOnly()
  if (await latestImport() !== preview.baseImportId) throw new Error('Baseline changed')
  const { error } = await getBrowserClient().rpc('stage_research_update', {
    p_source_name: preview.sourceName,
    p_sha256: preview.sha256,
    p_base_import_id: preview.baseImportId,
    p_candidate_projection: z.json().parse(preview.projection),
    p_diff_summary: z.json().parse({ counts: preview.plan.counts, issues: preview.plan.issues }),
    p_proposals: z.json().parse(preview.plan.tables),
  })
  if (error) throw new Error('Unable to stage release')
}

const releaseSchema = z.object({
  id: z.uuid(), source_name: z.string(), status: z.enum(['draft','review','approved','rejected','applied']),
  revision: z.number().int().positive(), created_at: z.string(), diff_summary: summarySchema,
})
export type Release = z.infer<typeof releaseSchema>
export async function listReleases() {
  const result = await collectPages((start, end) => getBrowserClient().from('research_updates')
    .select('id, source_name, status, revision, created_at, diff_summary')
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range(start, end))
  return z.array(releaseSchema).parse(result)
}

export async function checkRelease(release: Release) {
  const { data, error } = await getBrowserClient().from('research_updates').select('proposals')
    .eq('id', release.id).eq('revision', release.revision).single()
  if (error) throw new Error('Release changed')
  return countReviewRows(data.proposals)
}

export type ReleaseAction = 'submit' | 'approved' | 'rejected' | 'apply'
export async function changeRelease(release: Release, action: ReleaseAction) {
  if (action === 'apply') await requireInvitationOnly()
  const client = getBrowserClient()
  const args = { p_update_id: release.id, p_expected_revision: release.revision }
  const response = action === 'submit' ? await client.rpc('submit_research_update', args)
    : action === 'apply' ? await client.rpc('apply_research_update', args)
      : await client.rpc('review_research_update', { ...args, p_decision: action })
  if (response.error) throw new Error('Unable to change release')
}


