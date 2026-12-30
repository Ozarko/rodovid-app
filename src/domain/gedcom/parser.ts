export interface GedcomNode {
  level: number
  tag: string
  xref: string | null
  value: string
  lineNumber: number
  children: GedcomNode[]
}

export interface GedcomRecord {
  ordinal: number
  rawText: string
  root: GedcomNode
}

const LINE_PATTERN = /^(\d+) (?:(@[^@\s]+@) )?([A-Za-z0-9_]+)(?: (.*))?$/

function readLine(raw: string, lineNumber: number): GedcomNode {
  const line = raw.replace(/(?:\r\n|\r|\n)$/, '').replace(/^\uFEFF/, '')
  const match = LINE_PATTERN.exec(line)
  if (!match) throw new Error(`Malformed GEDCOM line ${String(lineNumber)}`)
  const level = Number(match[1])
  const tag = match[3]
  if (!Number.isSafeInteger(level) || level < 0 || tag === undefined) {
    throw new Error(`Invalid GEDCOM node at line ${String(lineNumber)}`)
  }
  return {
    level,
    tag,
    xref: match[2] ?? null,
    value: match[4] ?? '',
    lineNumber,
    children: [],
  }
}

function attachNode(node: GedcomNode, stack: GedcomNode[]) {
  const parent = stack[node.level - 1]
  if (!parent || node.level > stack.length) {
    throw new Error(`Invalid GEDCOM nesting at line ${String(node.lineNumber)}`)
  }
  parent.children.push(node)
  stack.length = node.level
  stack.push(node)
}

function verifyEnvelope(records: GedcomRecord[]) {
  if (records[0]?.root.tag !== 'HEAD' || records.at(-1)?.root.tag !== 'TRLR') {
    throw new Error('GEDCOM must begin with HEAD and end with TRLR')
  }
}

export function parseGedcom(text: string): GedcomRecord[] {
  const lines = text.match(/[^\r\n]*(?:\r\n|\r|\n|$)/g) ?? []
  const records: GedcomRecord[] = []
  const stack: GedcomNode[] = []
  for (const [index, raw] of lines.entries()) {
    if (!raw) continue
    const node = readLine(raw, index + 1)
    if (node.level === 0) {
      records.push({ ordinal: records.length, rawText: '', root: node })
      stack.length = 0
      stack.push(node)
    } else {
      attachNode(node, stack)
    }
    const record = records.at(-1)
    if (!record) throw new Error('GEDCOM begins with a nested node')
    record.rawText += raw
  }
  verifyEnvelope(records)
  return records
}

export function nodesWithTag(node: GedcomNode, tag: string): GedcomNode[] {
  return node.children.filter((child) => child.tag === tag)
}
