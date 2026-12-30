import type { GedcomNode } from './parser.ts'
import type { CitationRow, EventRow, MediaRow, Projection, Subject } from './project-types.ts'
import { firstChildText, nodeText, notes, pathId, subjectFor, subtree } from './project-helpers.ts'

const PERSON_EVENTS = new Set([
  'BIRT', 'CHR', 'DEAT', 'BURI', 'CREM', 'ADOP', 'BAPM', 'BARM', 'BASM',
  'BLES', 'CHRA', 'CONF', 'FCOM', 'ORDN', 'NATU', 'EMIG', 'IMMI',
  'CENS', 'PROB', 'WILL', 'GRAD', 'RETI', 'EVEN', 'CAST', 'DSCR',
  'EDUC', 'IDNO', 'NATI', 'NCHI', 'NMR', 'OCCU', 'PROP', 'RELI',
  'RESI', 'SSN', 'TITL',
])
const FAMILY_EVENTS = new Set([
  'ANUL', 'CENS', 'DIV', 'DIVF', 'ENGA', 'MARR', 'MARB', 'MARC', 'MARL', 'MARS',
  'EVEN', 'RESI', 'NCHI',
])
const POINTER = /^@[^@\s]+@$/

interface DetailContext {
  rootId: string
  subject: Subject
  sourceOwner: string | null
  eventId: string | null
}

function eventRow(node: GedcomNode, ctx: DetailContext, id: string): EventRow {
  return {
    id,
    ...ctx.subject,
    kind: node.tag,
    date_text: firstChildText(node, 'DATE'),
    place: firstChildText(node, 'PLAC'),
    notes: notes(node),
    gedcom_subtree: subtree(node),
  }
}

function citationRow(node: GedcomNode, ctx: DetailContext, id: string): CitationRow {
  const sourceId = POINTER.test(node.value) ? node.value : null
  return {
    id,
    person_id: ctx.eventId === null ? ctx.subject.person_id : null,
    family_id: ctx.eventId === null ? ctx.subject.family_id : null,
    event_id: ctx.eventId,
    source_id: sourceId,
    source_text: sourceId === null ? nodeText(node) : null,
    page: firstChildText(node, 'PAGE'),
    notes: notes(node),
    gedcom_subtree: subtree(node),
  }
}

function mediaRow(node: GedcomNode, ctx: DetailContext, id: string): MediaRow {
  const file = node.children.find((child) => child.tag === 'FILE')
  return {
    id,
    person_id: ctx.eventId === null ? ctx.subject.person_id : null,
    family_id: ctx.eventId === null ? ctx.subject.family_id : null,
    event_id: ctx.eventId,
    source_id: ctx.sourceOwner,
    original_reference: file ? nodeText(file) : node.value || null,
    object_path: null,
    title: firstChildText(node, 'TITL') ?? (file ? firstChildText(file, 'TITL') : null),
    gedcom_subtree: subtree(node),
  }
}

function walk(node: GedcomNode, path: number[], ctx: DetailContext, rows: Projection) {
  const id = pathId(ctx.rootId, path)
  if (node.tag === 'SOUR' && ctx.sourceOwner === null) {
    rows.citations.push(citationRow(node, ctx, id))
  }
  if (node.tag === 'OBJE') rows.media_references.push(mediaRow(node, ctx, id))
  for (const [index, child] of node.children.entries()) walk(child, [...path, index], ctx, rows)
}

export function collectDetails(root: GedcomNode, id: string, rows: Projection) {
  const ctx: DetailContext = {
    rootId: id,
    subject: subjectFor(root.tag, id),
    sourceOwner: root.tag === 'SOUR' ? id : null,
    eventId: null,
  }
  const eventTags = root.tag === 'INDI' ? PERSON_EVENTS : root.tag === 'FAM' ? FAMILY_EVENTS : new Set<string>()
  for (const [index, child] of root.children.entries()) {
    if (eventTags.has(child.tag)) {
      const eventId = pathId(id, [index])
      rows.events.push(eventRow(child, ctx, eventId))
      walk(child, [index], { ...ctx, eventId }, rows)
    } else {
      walk(child, [index], ctx, rows)
    }
  }
}
