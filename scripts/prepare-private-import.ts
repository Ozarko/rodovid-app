import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import process from 'node:process'
import { parseGedcom } from '../src/domain/gedcom/parser.ts'
import { projectGedcom } from '../src/domain/gedcom/project.ts'
import type { Projection } from '../src/domain/gedcom/project-types.ts'
import { validateGedcom } from '../src/domain/gedcom/validate.ts'
import { validateProjection } from '../src/domain/gedcom/project-validation.ts'

const TABLES = ['gedcom_records', 'people', 'families', 'family_members', 'sources', 'events', 'citations', 'media_references'] as const

function jsonSql(value: object): string {
  const payload = JSON.stringify(value)
  let tag = '$rodovid_data$'
  while (payload.includes(tag)) tag = tag.replace('$rodovid_', '$rodovid_x')
  return tag + payload + tag + '::jsonb'
}

function projectionSql(rows: Projection): string {
  return TABLES.map((table) =>
    'insert into public.' + table + ' select * from jsonb_populate_recordset(null::public.' + table + ', ' + jsonSql(rows[table]) + ');',
  ).join('\n')
}

function guardSql(rows: Projection): string {
  const emptyChecks = ['genealogy_imports', ...TABLES].map((table) =>
    'if exists(select 1 from public.' + table + ') then raise exception \'Target table not empty: ' + table + '\'; end if;',
  )
  const countChecks = TABLES.map((table) =>
    'if (select count(*) from public.' + table + ') <> ' + String(rows[table].length) +
    ' then raise exception \'Unexpected import count: ' + table + '\'; end if;',
  )
  return 'do $verify$ begin ' + countChecks.join('\n') + ' end $verify$;\n' +
    '-- Empty-table assertions are generated separately before inserts.\n' +
    '-- Counts include all normalized rows; the file remains private.\n' +
    '-- Expected empty table list: ' + String(emptyChecks.length)
}

function buildSql(rows: Projection, metadata: { id: string; source_name: string; sha256: string }): string {
  const allTables = ['genealogy_imports', ...TABLES]
  const locks = 'lock table ' + allTables.map((table) => 'public.' + table).join(', ') + ' in share row exclusive mode;'
  const checks = allTables.map((table) =>
    'if exists(select 1 from public.' + table + ') then raise exception \'Target table not empty: ' + table + '\'; end if;',
  )
  const source = 'insert into public.genealogy_imports(id, source_name, sha256) select id, source_name, sha256 from jsonb_to_record(' +
    jsonSql(metadata) + ') as import(id uuid, source_name text, sha256 text);'
  return ['-- PRIVATE: contains personal data. Never commit or publish.', 'begin;', locks,
    'do $empty$ begin\n' + checks.join('\n') + '\nend $empty$;', source,
    projectionSql(rows), guardSql(rows), 'commit;', ''].join('\n')
}

async function readValidated(path: string, importId: string) {
  const bytes = await readFile(path)
  const records = parseGedcom(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes))
  const v = validateGedcom(records)
  if (!Buffer.from(records.map((record) => record.rawText).join(''), 'utf-8').equals(bytes) ||
    v.duplicateXrefs || v.missingRequiredXrefs || v.pointerIssues.length || v.membershipIssues.length) {
    throw new Error('GEDCOM validation failed. Run gedcom:validate for aggregate diagnostics.')
  }
  const rows = projectGedcom(records, importId)
  if (Object.values(validateProjection(rows)).some((count) => count !== 0)) throw new Error('Projection validation failed')
  return { rows, sha256: createHash('sha256').update(bytes).digest('hex') }
}

async function main() {
  const input = process.argv[2]
  if (!input) throw new Error('Usage: node scripts/prepare-private-import.ts <file.ged>')
  const id = randomUUID()
  const { rows, sha256 } = await readValidated(input, id)
  const directory = resolve('private')
  await mkdir(directory, { recursive: true })
  const sql = buildSql(rows, { id, source_name: basename(input), sha256 })
  const filename = resolve(directory, 'initial-import.sql')
  await writeFile(filename, sql, { encoding: 'utf-8', flag: 'wx' })
  process.stdout.write(JSON.stringify({ output: filename, bytes: Buffer.byteLength(sql), rows: TABLES.map((table) => [table, rows[table].length]) }) + '\n')
}

await main()
