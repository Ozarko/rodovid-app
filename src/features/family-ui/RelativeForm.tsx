import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { relativeFrom, type Draft, type Read } from './draft'
import { Field } from './Field'
import { kinHint, type Graph, type Node } from './graph'
import { alike, tiesOf, type Tie } from './houses'
import { useLife } from './lives'
import { unread } from './page'
import { SectionForm } from './SectionForm'
import type { Parcel, Sent } from './send'

interface ChoiceProps {
  name: string
  legend: string
  options: { key: string; label: string }[]
  value: string | undefined
  pick: (key: string) => void
}
function Choice({ name, legend, options, value, pick }: ChoiceProps) {
  return (
    <fieldset data-choice={name}>
      <legend>{legend}</legend>
      {options.map(({ key, label }) => (
        <label key={key}>
          <input
            type="radio"
            required
            name={name}
            value={key}
            checked={key === value}
            onChange={() => {
              pick(key)
            }}
          />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  )
}
/** What has to be asked when the new person may join more than one family. */
const asks: Record<Tie['link'], string> = {
  father: 'Хто другий з батьків?',
  mother: 'Хто другий з батьків?',
  spouse: 'Чи є спільні діти?',
  child: 'Хто батьки дитини?',
  sibling: 'Хто спільні батьки?',
}
interface RelativeFormProps {
  graph: Graph
  person: Node
  /** The chosen tie, by its word. It stays when another person is chosen, if they can have such a relative too. */
  label: string | undefined
  choose: (label: string) => void
  close: (sent?: Sent) => void
}
/** The chosen tie, and the family that the new person joins through it. */
function useTie(graph: Graph, person: Node, label: string | undefined) {
  const [family, join] = useState<string>()
  const ties = tiesOf(graph, person)
  const tie = ties.find((one) => one.label === label)
  // The key belongs to this person and this tie, so an old answer never passes for a new one.
  const options = (tie?.into ?? []).map((one) => ({ ...one, key: [person.id, tie?.link, one.id].join(' ') }))
  const into = options.length > 1 ? options.find(({ key }) => key === family) : options[0]
  return { ties, tie, options, into, join }
}
export function RelativeForm({ graph, person, label, choose, close }: RelativeFormProps) {
  const { ties, tie, options, into, join } = useTie(graph, person, label)
  const read = (words: Read): Draft<(evidence: string) => Parcel> => {
    if (!tie || !into) return { wrong: ['tie'] }
    const { wrong, changes } = relativeFrom({ link: tie.link, sex: tie.sex, family_id: into.id }, words)
    if (!changes) return { wrong }
    return {
      wrong,
      changes: (evidence) => ({
        letter: () => ({ kind: 'relative', person: person.id, changes: { evidence, ...changes } }),
      }),
    }
  }
  return (
    <SectionForm label="Новий родич" read={read} close={close} proven={label !== undefined}>
      {(wrong) => (
        <>
          <Choice
            name="tie"
            legend="Ким доводиться нова людина?"
            options={ties.map((one) => ({ key: one.label, label: one.label }))}
            value={tie?.label}
            pick={choose}
          />
          {tie && options.length > 1 && (
            <Choice name="family" legend={asks[tie.link]} options={options} value={into?.key} pick={join} />
          )}
          {label !== undefined && <About graph={graph} wrong={wrong} />}
        </>
      )}
    </SectionForm>
  )
}
function About({ graph, wrong }: { graph: Graph; wrong: string[] }) {
  const [name, say] = useState('')
  const help = (key: string) => (wrong.includes(key) ? unread : undefined)
  return (
    <>
      <div
        onInput={({ target }) => {
          if (target instanceof HTMLInputElement) say(target.value)
        }}
      >
        <Field
          name="name"
          label="Прізвище та ім’я"
          wrong={wrong.includes('name') ? 'Напишіть, як звати людину.' : undefined}
          required
        />
      </div>
      <Alike graph={graph} name={name} />
      <fieldset data-event>
        <legend>Народження</legend>
        <Field
          name="born"
          label="Коли"
          hint="Можна приблизно: 1950, 22.08.1950 або близько 1890."
          wrong={help('born')}
        />
        <Field name="birthplace" label="Де" />
      </fieldset>
      <fieldset data-event>
        <legend>Смерть</legend>
        <Field name="died" label="Коли" hint="Якщо людина жива, лишіть порожнім." wrong={help('died')} />
        <Field name="deathplace" label="Де" />
      </fieldset>
    </>
  )
}
/** The same person is easily added twice. The links open aside, so the form is not lost. */
function Alike({ graph, name }: { graph: Graph; name: string }) {
  const life = useLife()
  const people = alike(graph, name)
  return (
    <div role="status" className="alike">
      {people.length > 0 && (
        <>
          <p>
            <strong>Схожі люди вже є в дереві.</strong> Подивіться, чи це не та сама людина. Сторінка відкриється в
            новій вкладці.
          </p>
          <ul>
            {people.map((one) => (
              <li key={one.id}>
                <Link to="/ui/person/$id" params={{ id: one.id }} target="_blank">
                  {one.display_name}
                </Link>
                <small>{[life(one.id).years, kinHint(graph, one)].filter(Boolean).join('. ')}</small>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
