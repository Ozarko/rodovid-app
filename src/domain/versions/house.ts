import type { Rows } from './cards.ts'

/** A full stop inside a date does not end a sentence. */
const godparents = /Хрещені:[^\n]*?\.(?=\s|$)/
const toTheEnd = /Хрещені:[^\n]*/
/**
 * The archive keeps godparents with the baptism, while the research writes them among the words about a person.
 * Both versions are put in the order of the archive before they are compared, so the move is not taken for a loss.
 * `long` are those whose sentence about godparents is explained further in the same line, `stay` those left as they are.
 */
export function inOrder(rows: Rows, long: ReadonlySet<string>, stay: ReadonlySet<string>): Rows {
  const events = rows.events.map((event) => ({ ...event }))
  const people = rows.people.map((person) => {
    const told = stay.has(person.id) ? undefined : (long.has(person.id) ? toTheEnd : godparents).exec(person.notes ?? '')?.[0]
    if (!person.notes || !told) return person
    const baptism = events.find(({ person_id, kind }) => person_id === person.id && kind === 'CHR')
    if (baptism) baptism.notes = baptism.notes ? `${baptism.notes}\n${told}` : told
    else events.push(alone(person.id, told))
    const rest = person.notes.replace(` ${told}`, '').replace(told, '').replace(/ *\n */g, '\n').trim()
    return { ...person, notes: rest === '' ? null : rest }
  })
  return { ...rows, people, events }
}
const alone = (person: string, notes: string): Rows['events'][number] => ({
  ...{ id: `${person}:baptism`, kind: 'CHR', person_id: person, family_id: null, date_text: null, place: null, notes },
  gedcom_subtree: { level: 1, tag: 'CHR', xref: null, value: '', lineNumber: 0, children: [] },
})
