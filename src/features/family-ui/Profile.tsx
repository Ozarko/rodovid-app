import { useContext, useLayoutEffect, useMemo } from 'react'
import { useParams } from '@tanstack/react-router'
import { PortraitEditor } from './Avatar'
import { chronicle, standing } from './chapters'
import { Addresses } from './Addresses'
import { Answers } from './Answers'
import { Chronicle } from './Chronicle'
import { Contacts } from './Contacts'
import { useGraph } from './data'
import { aboutFrom, editable } from './draft'
import { Companion } from './Courier'
import { LifeTold, Memories, Research } from './FamilyLore'
import { FamilyTold } from './FamilyTold'
import { Field } from './Field'
import type { Graph, Node } from './graph'
import { Kin } from './Kin'
import { Linked } from './Linked'
import { loreIn } from './lore'
import { useLife } from './lives'
import { TreeSelection } from './member'
import { Notice } from './Notice'
import { PageContext, usePage, useSection } from './page'
import { Unread } from '../outage/Failed'
import { Awaited } from '../outage/Outage'
import { useRecord } from './record'
import { Return } from './Return'
import { SectionForm } from './SectionForm'
import type { Sent } from './send'
import { Smooth } from './Smooth'
import { toldIn } from './told'
import { useDepth } from './stood'
import './story.css'
import { Portrait } from './Tree'
import { EditButton, Waiting } from './Waiting'

export function Profile() {
  const { id } = useParams({ from: '/ui/person/$id' })
  const graph = useGraph()
  const life = useLife()
  const select = useContext(TreeSelection)?.[1]
  useLayoutEffect(() => {
    if (graph.data?.has(id)) select?.(id)
  }, [graph.data, id, select])
  if (!graph.data) return <Awaited failed={graph.isError}>Завантаження…</Awaited>
  const person = graph.data.get(id)
  if (!person) return <Notice title="Такої людини немає">Можливо, її сторінку прибрали або посилання неповне.</Notice>
  return <Story key={id} graph={graph.data} person={person} years={life(id).years} />
}
/** The name and the words about a person. The same form takes the whole person away. */
function AboutForm({ close }: { close: (sent?: Sent) => void }) {
  const { person, record } = usePage()
  const { id, display_name: name, children } = person
  const lost = children.size ? ' Діти лишаться в дереві, але вже без цієї гілки.' : ''
  return (
    <SectionForm
      label="Про людину"
      close={close}
      bare={(evidence) => ({ letter: () => ({ kind: 'edit', person: id, changes: { evidence, person: {} } }) })}
      proven={record.passed}
      read={(read) => {
        const { changes, ...rest } = aboutFrom({ name, notes: record.notes }, read)
        const parcel = (evidence: string) => ({
          letter: () => ({ kind: 'edit' as const, person: id, changes: { evidence, ...changes } }),
        })
        return { ...rest, ...(changes && { changes: parcel }) }
      }}
      removal={{
        word: 'Видалити людину',
        ask: `Видалити з дерева людину «${name}»?${lost} Адміністратор зможе її повернути.`,
        parcel: (evidence) => ({ letter: () => ({ kind: 'removal', person: id, changes: { evidence } }) }),
      }}
    >
      {() => (
        <>
          <Field name="name" label="Ім’я та прізвище" value={name} required />
          <Field name="notes" label="Про людину" value={editable(record.notes)} long />
        </>
      )}
    </SectionForm>
  )
}
type Section = ReturnType<typeof useSection>
/** A note in three parts gives each to its own place on the page. Any other is shown as it is written. */
function useNotes() {
  const { notes } = usePage().record
  return useMemo(() => {
    const { proof, text } = standing(notes)
    const lore = loreIn(text)
    return { proof, lore, told: lore ? undefined : toldIn(text) }
  }, [notes])
}
function Voices() {
  const { graph } = usePage()
  const { lore, told } = useNotes()
  if (lore) return <Memories memories={lore.memories} graph={graph} />
  return told && <FamilyTold tales={told.tales} talks={told.talks} />
}
/** What is said of a life comes first, and how it was found out comes last. */
function Rest() {
  const { lore } = useNotes()
  return (
    <>
      <Addresses />
      <Voices />
      <Chronicle />
      {lore && <Research research={lore.research} />}
    </>
  )
}
function About({ section }: { section: Section }) {
  const { person } = usePage()
  const { proof, lore, told } = useNotes()
  const unsure = person.tie && !/^ймовірно/i.test(proof)
  if (section.open) return <AboutForm close={section.close} />
  return (
    <>
      {(proof || unsure) && (
        <div className="foreword">
          <p className="proof">{[proof, unsure && 'Зв’язок із родиною ймовірний'].filter(Boolean).join('. ')}</p>
        </div>
      )}
      {lore && <LifeTold life={lore.life} />}
      {told?.text && (
        <div className="foreword">
          <p>
            <Linked text={told.text} />
          </p>
        </div>
      )}
      <Waiting
        of={({ proposal, person_id }) =>
          person_id === person.id &&
          (proposal.kind === 'removal' || (proposal.kind === 'edit' && proposal.changes.person !== undefined))
        }
      />
    </>
  )
}
function Likeness({ section }: { section: Section }) {
  const { person, record } = usePage()
  const photos = useMemo(() => {
    const { chapters, undated } = chronicle([], record.files, () => false)
    return [...chapters.flatMap((chapter) => chapter.photos), ...undated]
  }, [record.files])
  return (
    <>
      <Waiting of={({ proposal, person_id }) => proposal.kind === 'portrait' && person_id === person.id} />
      {section.open && (
        <PortraitEditor person={person} photos={photos} current={record.portrait} close={section.close} />
      )}
    </>
  )
}
/** The portrait and the name. They stay in place while the rest of the record is still on its way. */
function Identity({ person, years, ready }: { person: Node; years: string | undefined; ready: boolean }) {
  const about = useSection()
  const portrait = useSection()
  return (
    <header className="identity">
      <div className="likeness">
        <div className="shot">
          <Portrait person={person} />
          <Companion id={person.id} />
          {ready && (
            <EditButton section={portrait} what={person.display_name} sign="camera">
              Змінити портрет
            </EditButton>
          )}
        </div>
        {ready && <Likeness section={portrait} />}
      </div>
      <div>
        <div className="headline">
          <h1>{person.display_name}</h1>
          {ready && !about.open && (
            <EditButton section={about} what="ім’я та опис">
              Редагувати
            </EditButton>
          )}
        </div>
        <p>{years}</p>
        {ready && <Contacts />}
        {ready && <About section={about} />}
      </div>
    </header>
  )
}
function Story({ graph, person, years }: { graph: Graph; person: Node; years: string | undefined }) {
  const { data: record, isError } = useRecord(graph, person)
  const page = useMemo(() => record && { graph, person, record }, [graph, person, record])
  useDepth(!!page)
  return (
    <article className="story" data-frame data-ready={!!page || isError || undefined}>
      <Smooth />
      <Return />
      <PageContext value={page ?? null}>
        <Identity person={person} years={years} ready={!!page} />
        <Answers person={person.id} />
        <Kin graph={graph} person={person} />
        {!page && <Unread failed={isError} />}
        {page && <Rest />}
      </PageContext>
    </article>
  )
}
