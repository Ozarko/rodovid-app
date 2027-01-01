/** Compares two versions of the research with the site: node scripts/versions.ts older.ged newer.ged out-folder [site.json [order.json]] */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { parseGedcom } from '../src/domain/gedcom/parser.ts'
import { projectGedcom } from '../src/domain/gedcom/project.ts'
import { validateGedcom } from '../src/domain/gedcom/validate.ts'
import { withRest } from '../src/domain/versions/also.ts'
import { cardsOf, type Cards, type Rows } from '../src/domain/versions/cards.ts'
import { inOrder } from '../src/domain/versions/house.ts'
import { changesIn, type Change } from '../src/domain/versions/judge.ts'
import { flawsIn, livingIn, newFlaws } from '../src/domain/versions/soundness.ts'

const [older, newer, out, site, order] = process.argv.slice(2)
if (!older || !newer || !out) throw new Error('Usage: node scripts/versions.ts older.ged newer.ged out-folder [site.json [order.json]]')
interface Order {
  long: string[]
  stay: string[]
}
const { long, stay } = order ? (JSON.parse(readFileSync(order, 'utf8')) as Order) : { long: [], stay: [] }
function read(file: string) {
  const records = parseGedcom(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  const { duplicateXrefs, pointerIssues, membershipIssues } = validateGedcom(records)
  const flaws = { duplicateXrefs, pointerIssues, membershipIssues }
  const rows = inOrder(projectGedcom(records, '00000000-0000-4000-8000-000000000000'), new Set(long), new Set(stay))
  return { cards: withRest(cardsOf(rows), records), flaws }
}
const tally = (words: string[]) =>
  Object.fromEntries([...new Set(words)].sort().map((word) => [word, words.filter((one) => one === word).length]))
const was = read(older)
const now = read(newer)
const there: Cards = site ? cardsOf(JSON.parse(readFileSync(site, 'utf8')) as Rows) : was.cards
const all = flawsIn(now.cards)
const flaws = newFlaws(was.cards, now.cards)
const changes = changesIn({ was: was.cards, site: there, now: now.cards, flaws })
const living = livingIn(now.cards, new Date().getFullYear())
mkdirSync(out, { recursive: true })
const save = (name: string, what: unknown) => {
  writeFileSync(join(out, name), JSON.stringify(what, null, 1))
}
save('changes.json', changes)
save('flaws.json', { new: flaws, all })
save('living.json', [...living])
const counts = (key: (change: Change) => string) => tally(changes.map(key))
process.stdout.write(
  [
    ['file', now.flaws],
    ['verdicts', counts(({ verdict }) => verdict)],
    ['acts', counts(({ act, about }) => `${about} ${act}`)],
    ['reasons', tally(changes.flatMap(({ reasons }) => reasons))],
    ['new flaws', tally(flaws.map(({ code }) => code))],
    ['all flaws', tally(all.map(({ code }) => code))],
    ['living', [living.size, changes.filter(({ card }) => living.has(card)).length]],
  ].map((line) => JSON.stringify(line)).join('\n') + '\n',
)
