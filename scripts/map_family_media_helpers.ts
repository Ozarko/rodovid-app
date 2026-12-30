import { z } from 'zod'
import { basename } from 'node:path'

const sha256 = z.string().regex(/^[a-f0-9]{64}$/)
const derivative = z.object({
  sha256,
  relative_path: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
  quality: z.number().int().positive(),
})
const archiveEntry = z.object({
  relative_path: z.string().min(1),
  original_path: z.string().min(1),
  sha256,
  bytes: z.number().int().positive(),
  variants: z.object({ preview: derivative, full: derivative }),
})
export const mediaManifest = z.object({ version: z.literal(2), entries: z.array(archiveEntry) })
export type ArchiveEntry = z.infer<typeof archiveEntry>
export type MediaManifest = z.infer<typeof mediaManifest>

interface MediaReference {
  id: string
  original_reference: string | null
}

type MappingMethod = 'explicit-url-output' | 'exact-path' | 'exact-filename'
interface Match {
  mediaId: string
  status: 'matched'
  method: MappingMethod
  archive: ArchiveEntry
}
interface Unresolved {
  mediaId: string
  status: 'ambiguous' | 'unmatched'
  reason: string
}
export type MediaMatch = Match | Unresolved
export type UrlOutputs = ReadonlyMap<string, ReadonlySet<string>>

function pathKey(path: string): string {
  return path.replaceAll('\\', '/').replace(/^\.\//, '').normalize('NFC').toLowerCase()
}

export function parseUrlOutputs(text: string): UrlOutputs {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length % 2 !== 0) throw new Error('Invalid URL-output metadata length')
  const outputs = new Map<string, Set<string>>()
  for (let index = 0; index < lines.length; index += 2) {
    const url = /^url\s*=\s*"(https?:\/\/[^"]+)"$/.exec(lines[index] ?? '')?.[1]
    const output = /^output\s*=\s*"([^"]+)"$/.exec(lines[index + 1] ?? '')?.[1]
    if (url === undefined || output === undefined) throw new Error('Invalid URL-output metadata pair')
    const paths = outputs.get(url) ?? new Set<string>()
    paths.add(pathKey(output))
    outputs.set(url, paths)
  }
  return outputs
}

function result(reference: MediaReference, matches: ArchiveEntry[], method: MappingMethod): MediaMatch {
  const first = matches[0]
  if (first === undefined) return { mediaId: reference.id, status: 'unmatched', reason: 'no-exact-archive-match' }
  if (matches.length !== 1) return { mediaId: reference.id, status: 'ambiguous', reason: 'multiple-exact-archive-matches' }
  return { mediaId: reference.id, status: 'matched', method, archive: first }
}

function exactArchivePaths(entries: ArchiveEntry[], paths: ReadonlySet<string>): ArchiveEntry[] {
  return entries.filter((entry) => paths.has(pathKey(entry.relative_path)))
}

function matchUrl(reference: MediaReference, value: string, outputs: UrlOutputs, entries: ArchiveEntry[]): MediaMatch {
  const paths = outputs.get(value)
  if (paths === undefined) return { mediaId: reference.id, status: 'unmatched', reason: 'no-explicit-url-output' }
  if (paths.size !== 1) return { mediaId: reference.id, status: 'ambiguous', reason: 'conflicting-url-output-pairs' }
  return result(reference, exactArchivePaths(entries, paths), 'explicit-url-output')
}

export function matchMedia(reference: MediaReference, outputs: UrlOutputs, entries: ArchiveEntry[]): MediaMatch {
  const value = reference.original_reference
  if (!value) return { mediaId: reference.id, status: 'unmatched', reason: 'empty-reference' }
  if (/^https?:\/\//i.test(value)) return matchUrl(reference, value, outputs, entries)
  const path = pathKey(value)
  const exact = exactArchivePaths(entries, new Set([path]))
  if (exact.length) return result(reference, exact, 'exact-path')
  // Only consider the literal filename, never substrings or person names.
  const filename = basename(path)
  const matches = entries.filter((entry) => basename(pathKey(entry.relative_path)) === filename)
  return result(reference, matches, 'exact-filename')
}
