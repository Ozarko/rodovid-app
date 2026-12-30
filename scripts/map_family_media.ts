import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative } from 'node:path'
import process from 'node:process'
import { parseGedcom } from '../src/domain/gedcom/parser.ts'
import { projectGedcom } from '../src/domain/gedcom/project.ts'
import { validateProjection } from '../src/domain/gedcom/project-validation.ts'
import { matchMedia, mediaManifest, parseUrlOutputs } from './map_family_media_helpers.ts'
import type { MediaManifest } from './map_family_media_helpers.ts'

function hash(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

async function hashFile(path: string): Promise<string> {
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(path)) digest.update(chunk as Buffer)
  return digest.digest('hex')
}

function inside(parent: string, target: string): boolean {
  const path = relative(parent, target)
  return path !== '..' && !path.startsWith('../') && !path.startsWith('..\\') && !isAbsolute(path)
}

interface Asset {
  path: string
  sha256: string
  bytes: number
}

async function verifiedAsset(archive: string, asset: Asset, expectedRoot: string): Promise<void> {
  const root = await realpath(join(archive, expectedRoot))
  const path = await realpath(join(archive, asset.path))
  if (!inside(archive, root) || !inside(root, path)) throw new Error('Archive asset escaped root')
  const info = await stat(path)
  if (!info.isFile() || info.size !== asset.bytes || await hashFile(path) !== asset.sha256) {
    throw new Error('Archive asset verification failed')
  }
}

async function verifyManifest(archive: string, manifest: MediaManifest): Promise<number> {
  const verified = new Map<string, string>()
  for (const entry of manifest.entries) {
    await verifiedAsset(archive, { path: entry.original_path, sha256: entry.sha256, bytes: entry.bytes }, 'originals')
    for (const variant of Object.values(entry.variants)) {
      const previous = verified.get(variant.relative_path)
      if (previous !== undefined && previous !== variant.sha256) throw new Error('Conflicting derivative hashes')
      if (previous === undefined) {
        await verifiedAsset(archive, { path: variant.relative_path, sha256: variant.sha256, bytes: variant.bytes }, 'webp')
        verified.set(variant.relative_path, variant.sha256)
      }
    }
  }
  return verified.size
}

async function saveReport(archive: string, data: object): Promise<void> {
  const bytes = Buffer.from(JSON.stringify(data, null, 2) + '\n')
  const filename = join(archive, 'media-map-' + hash(bytes) + '.json')
  try {
    await writeFile(filename, bytes, { flag: 'wx' })
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error
    if (!(await readFile(filename)).equals(bytes)) throw new Error('Mapping report collision')
  }
}

async function main(): Promise<void> {
  const [gedcomFile, manifestFile, urlOutputFile] = process.argv.slice(2)
  if (!gedcomFile || !manifestFile || !urlOutputFile) {
    throw new Error('Usage: node scripts/map_family_media.ts <file.ged> <manifest-v2.json> <url-output.txt>')
  }
  const archive = await realpath(dirname(manifestFile))
  if (inside(await realpath(process.cwd()), archive)) throw new Error('Archive must be outside the repository')
  const manifestBytes = await readFile(manifestFile)
  const manifestHash = hash(manifestBytes)
  if (basename(manifestFile) !== 'manifest-' + manifestHash + '.json') throw new Error('Invalid manifest hash')
  const manifest = mediaManifest.parse(JSON.parse(manifestBytes.toString('utf-8')))
  const verifiedDerivatives = await verifyManifest(archive, manifest)
  const source = await readFile(gedcomFile)
  const bytes = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(source)
  const projection = projectGedcom(parseGedcom(bytes), '00000000-0000-4000-8000-000000000000')
  if (Object.values(validateProjection(projection)).some((value) => value !== 0)) throw new Error('Invalid GEDCOM projection')
  const metadata = await readFile(urlOutputFile)
  const outputs = parseUrlOutputs(new TextDecoder('utf-8', { fatal: true }).decode(metadata))
  const matches = projection.media_references.map((row) => matchMedia(row, outputs, manifest.entries))
  const summary = {
    mediaReferences: matches.length,
    matched: matches.filter((row) => row.status === 'matched').length,
    ambiguous: matches.filter((row) => row.status === 'ambiguous').length,
    unmatched: matches.filter((row) => row.status === 'unmatched').length,
    verifiedOriginals: manifest.entries.length,
    verifiedDerivatives,
    uniqueMatchedAssets: new Set(matches.flatMap((row) => row.status === 'matched' ? [row.archive.sha256] : [])).size,
  }
  await saveReport(archive, {
    version: 1, manifestSha256: manifestHash, gedcomSha256: hash(source),
    metadataSha256: hash(metadata), summary, matches,
  })
  process.stdout.write(JSON.stringify(summary) + '\n')
}

try {
  await main()
} catch {
  // Input paths, filenames and remote URLs may be private; never echo errors.
  process.stderr.write('Media mapping failed; no mapping was published. Check inputs locally.\n')
  process.exitCode = 1
}
