import type { GedcomNode, GedcomRecord } from './parser.ts'
import { nodesWithTag } from './parser.ts'

interface PointerIssue {
  kind: 'missing' | 'wrong-type'
  tag: string
  lineNumber: number
}

interface MembershipIssue {
  kind: 'missing-family-backlink' | 'missing-person-backlink' | 'duplicate-membership'
  lineNumber: number
}

export interface ValidationResult {
  duplicateXrefs: number
  missingRequiredXrefs: number
  pointerIssues: PointerIssue[]
  membershipIssues: MembershipIssue[]
  counts: Record<string, number>
}

const POINTER_PATTERN = /^@[^@\s]+@$/
const POINTER_TYPES: Readonly<Record<string, string>> = {
  FAMC: 'FAM',
  FAMS: 'FAM',
  HUSB: 'INDI',
  WIFE: 'INDI',
  CHIL: 'INDI',
  ASSO: 'INDI',
  SOUR: 'SOUR',
  SUBM: 'SUBM',
  SUBN: 'SUBN',
  NOTE: 'NOTE',
  OBJE: 'OBJE',
  REPO: 'REPO',
  ALIA: 'INDI',
  ANCI: 'SUBM',
  DESI: 'SUBM',
}

function* allNodes(node: GedcomNode): Generator<GedcomNode> {
  yield node
  for (const child of node.children) yield* allNodes(child)
}

function validatePointer(node: GedcomNode, index: Map<string, GedcomNode>): PointerIssue | null {
  if (!POINTER_PATTERN.test(node.value)) return null
  const target = index.get(node.value)
  const expected = POINTER_TYPES[node.tag]
  if (!target) return { kind: 'missing', tag: node.tag, lineNumber: node.lineNumber }
  if (expected !== undefined && target.tag !== expected) {
    return { kind: 'wrong-type', tag: node.tag, lineNumber: node.lineNumber }
  }
  return null
}

function familyMemberships(family: GedcomNode, index: Map<string, GedcomNode>): MembershipIssue[] {
  if (!family.xref) return []
  const issues: MembershipIssue[] = []
  const seen = new Set<string>()
  for (const member of family.children.filter((node) => ['HUSB', 'WIFE', 'CHIL'].includes(node.tag))) {
    const key = `${member.tag}:${member.value}`
    if (seen.has(key)) issues.push({ kind: 'duplicate-membership', lineNumber: member.lineNumber })
    seen.add(key)
    const person = index.get(member.value)
    if (person?.tag !== 'INDI') continue
    const backlink = member.tag === 'CHIL' ? 'FAMC' : 'FAMS'
    if (!nodesWithTag(person, backlink).some((node) => node.value === family.xref)) {
      issues.push({ kind: 'missing-person-backlink', lineNumber: member.lineNumber })
    }
  }
  return issues
}

function personMemberships(person: GedcomNode, index: Map<string, GedcomNode>): MembershipIssue[] {
  if (!person.xref) return []
  const issues: MembershipIssue[] = []
  const seen = new Set<string>()
  for (const link of person.children.filter((node) => ['FAMS', 'FAMC'].includes(node.tag))) {
    const key = `${link.tag}:${link.value}`
    if (seen.has(key)) issues.push({ kind: 'duplicate-membership', lineNumber: link.lineNumber })
    seen.add(key)
    const family = index.get(link.value)
    if (family?.tag !== 'FAM') continue
    const roles = link.tag === 'FAMC' ? ['CHIL'] : ['HUSB', 'WIFE']
    if (!family.children.some((node) => roles.includes(node.tag) && node.value === person.xref)) {
      issues.push({ kind: 'missing-family-backlink', lineNumber: link.lineNumber })
    }
  }
  return issues
}

function buildIndex(records: GedcomRecord[]) {
  const index = new Map<string, GedcomNode>()
  const counts: Record<string, number> = {}
  let duplicateXrefs = 0
  let missingRequiredXrefs = 0
  for (const { root } of records) {
    counts[root.tag] = (counts[root.tag] ?? 0) + 1
    if (!root.xref) {
      if (['INDI', 'FAM', 'SOUR'].includes(root.tag)) missingRequiredXrefs++
      continue
    }
    if (index.has(root.xref)) duplicateXrefs++
    else index.set(root.xref, root)
  }
  return { index, counts, duplicateXrefs, missingRequiredXrefs }
}

export function validateGedcom(records: GedcomRecord[]): ValidationResult {
  const { index, counts, duplicateXrefs, missingRequiredXrefs } = buildIndex(records)
  const pointerIssues: PointerIssue[] = []
  const membershipIssues: MembershipIssue[] = []
  for (const { root } of records) {
    for (const node of allNodes(root)) {
      const issue = validatePointer(node, index)
      if (issue) pointerIssues.push(issue)
    }
    if (root.tag === 'FAM') membershipIssues.push(...familyMemberships(root, index))
    if (root.tag === 'INDI') membershipIssues.push(...personMemberships(root, index))
  }
  return { counts, duplicateXrefs, missingRequiredXrefs, pointerIssues, membershipIssues }
}
