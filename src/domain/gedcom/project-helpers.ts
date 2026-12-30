import type { GedcomNode, GedcomRecord } from './parser.ts'
import type { JsonNode, FamilyRole, FamilyMemberRow, Subject } from './project-types.ts'

export function nodeText(node: GedcomNode): string {
  let text = node.value
  for (const child of node.children) {
    if (child.tag === 'CONT') text += '\n' + nodeText(child)
    if (child.tag === 'CONC') text += nodeText(child)
  }
  return text
}

export function firstChildText(node: GedcomNode, tag: string): string | null {
  const child = node.children.find((item) => item.tag === tag)
  return child ? nodeText(child) : null
}

export function notes(node: GedcomNode): string | null {
  const values = node.children.filter((child) => child.tag === 'NOTE').map(nodeText)
  return values.length ? values.join('\n\n') : null
}

export function subtree(node: GedcomNode): JsonNode {
  return { ...node, children: node.children.map(subtree) }
}

export function importIdentity(record: GedcomRecord, importId: string) {
  if (record.root.xref === null) throw new Error('Missing record identity; validate GEDCOM before projection')
  return { id: record.root.xref, import_id: importId, record_ordinal: record.ordinal }
}

export function subjectFor(tag: string, id: string): Subject {
  return {
    person_id: tag === 'INDI' ? id : null,
    family_id: tag === 'FAM' ? id : null,
  }
}

const ROLE_TAGS: Readonly<Record<string, FamilyRole>> = {
  HUSB: 'husband',
  WIFE: 'wife',
  CHIL: 'child',
}

export function familyMembers(node: GedcomNode, id: string): FamilyMemberRow[] {
  const positions: Record<FamilyRole, number> = { husband: 0, wife: 0, child: 0 }
  const rows: FamilyMemberRow[] = []
  for (const child of node.children) {
    const role = ROLE_TAGS[child.tag]
    if (role === undefined) continue
    rows.push({
      family_id: id,
      person_id: child.value,
      role,
      position: positions[role]++,
      gedcom_subtree: subtree(child),
    })
  }
  return rows
}

export function pathId(root: string, path: number[]): string {
  return root + ':' + path.map(String).join('.')
}
