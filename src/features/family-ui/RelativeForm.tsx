import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Choice } from './Choice'
import { relativeFrom, tellsOfPast, type Draft, type Read } from './draft'
import { Field } from './Field'
import { kinHint, type Graph, type Node } from './graph'
import { alike, type Tie } from './houses'
import { useLife } from './lives'
import { unread } from './page'
import { SectionForm, wordsOf } from './SectionForm'
import type { Parcel, Sent } from './send'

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
  tie: Tie
  close: (sent?: Sent) => void
}
export function RelativeForm({ graph, person, tie, close }: RelativeFormProps) {
  const [family, join] = useState<string>()
  const [passed, pass] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  // The key belongs to this person and this tie, so an old answer never passes for a new one.
  const options = tie.into.map((one) => ({ ...one, key: [person.id, tie.link, one.id].join(' ') }))
  const into = options.length > 1 ? options.find(({ key }) => key === family) : options[0]
  // On a phone the form stands under the small tree, so the page moves down to it.
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (matchMedia('(max-width: 900px)').matches)
      panel.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
  }, [tie.label])
  const read = (words: Read): Draft<(evidence: string) => Parcel> => {
    if (!into) return { wrong: ['tie'] }
    const { wrong, changes } = relativeFrom({ link: tie.link, sex: tie.sex, family_id: into.id }, words)
    if (!changes) return { wrong }
    const parcel = (evidence: string) => ({
      letter: () => ({ kind: 'relative' as const, person: person.id, changes: { evidence, ...changes } }),
    })
    return { wrong, changes: parcel }
  }
  return (
    <div ref={panel} className="about-new">
      <h3>{tie.label}</h3>
      <SectionForm label="Новий родич" read={read} close={close} proven={passed}>
        {(wrong) => (
          <>
            {options.length > 1 && (
              <Choice name="family" legend={asks[tie.link]} options={options} value={into?.key} pick={join} />
            )}
            <About graph={graph} wrong={wrong} pass={pass} />
          </>
        )}
      </SectionForm>
    </div>
  )
}
interface AboutProps {
  graph: Graph
  wrong: string[]
  /** Told at once whether the new person has passed away: then the form asks for a ground. */
  pass: (passed: boolean) => void
}
function About({ graph, wrong, pass }: AboutProps) {
  const [name, say] = useState('')
  const help = (key: string) => (wrong.includes(key) ? unread : undefined)
  return (
    <div
      onInput={({ currentTarget }) => {
        const form = currentTarget.closest('form')
        if (form) pass(tellsOfPast(relativeFrom({ link: 'child' }, wordsOf(form)).changes?.events))
      }}
    >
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
    </div>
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
