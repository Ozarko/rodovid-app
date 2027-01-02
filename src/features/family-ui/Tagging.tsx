import { useId, useRef, useState } from 'react'
import { Act } from './Act'
import type { Tag } from './extras'
import { kinHint, type Graph, type Node } from './graph'
import { useLife } from './lives'
import { usePage } from './page'
import { called, found } from './search'

export const same = (a: Tag, b: Tag) => (a.id ? a.id === b.id : !b.id && a.name === b.name)
const round = (part: number) => Math.round(Math.min(1, Math.max(0, part)) * 1e4) / 1e4
interface Spot {
  x: number
  y: number
}
/** People who are not on the picture yet. */
function others(graph: Graph, term: string, people: Tag[]) {
  if (term.trim().length < 2) return []
  return found(
    graph,
    [...graph.values()].filter(({ id }) => !people.some((tag) => tag.id === id)),
    term,
  ).slice(0, 6)
}
interface PickProps {
  paper: boolean
  people: Tag[]
  pick: (who: Pick<Tag, 'id' | 'name'>) => void
  spot: Spot | undefined
  input: React.RefObject<HTMLInputElement | null>
}
interface FoundProps {
  matches: Node[]
  typed: string
  choose: (who: Pick<Tag, 'id' | 'name'>) => void
}
function Found({ matches, typed, choose }: FoundProps) {
  const { graph } = usePage()
  const life = useLife()
  return (
    <ul>
      {matches.map((one) => (
        <li key={one.id}>
          <button
            type="button"
            onClick={() => {
              choose({ id: one.id, name: null })
            }}
          >
            {called(graph, one)}
            <small>{life(one.id).years ?? kinHint(graph, one)}</small>
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={() => {
            choose({ id: null, name: typed })
          }}
        >
          Записати «{typed}»
          <small>людини немає в дереві</small>
        </button>
      </li>
    </ul>
  )
}
/** Finds someone in the tree. Whoever is not there can still be written down by name. */
function Who({ paper, people, pick, spot, input }: PickProps) {
  const { graph } = usePage()
  const [term, search] = useState('')
  const id = useId()
  const typed = term.replace(/\s+/g, ' ').trim()
  const matches = others(graph, term, people)
  const choose = (who: Pick<Tag, 'id' | 'name'>) => {
    pick(who)
    search('')
  }
  return (
    <div className="pickwho">
      <label className="field" htmlFor={id}>
        <span>{spot ? 'Хто це?' : paper ? 'Кого згадано в документі' : 'Хто ще на фото'}</span>
        <input
          ref={input}
          id={id}
          value={term}
          maxLength={300}
          autoComplete="off"
          placeholder="Почніть писати ім’я"
          onChange={({ target }) => {
            search(target.value)
          }}
          onKeyDown={(event) => {
            // Enter here chooses a person and never sends the form.
            if (event.key !== 'Enter') return
            event.preventDefault()
            const [first] = matches
            if (first) choose({ id: first.id, name: null })
          }}
        />
      </label>
      {typed.length > 1 && <Found {...{ matches, typed, choose }} />}
    </div>
  )
}
interface TaggingProps {
  src: string | undefined
  /** On a written page people are named, but have no faces. */
  paper: boolean
  people: Tag[]
  set: (people: Tag[]) => void
}
/** A tap on a face asks who it is. A name from the list can also be put on its face later. */
export function Tagging({ src, paper, people, set }: TaggingProps) {
  const { graph } = usePage()
  const [spot, mark] = useState<Spot>()
  const [aim, setAim] = useState<Tag>()
  const input = useRef<HTMLInputElement>(null)
  const nameOf = ({ id, name }: Tag) => name ?? graph.get(id ?? '')?.display_name ?? 'людина не в дереві'
  const place = (at: Spot) => {
    if (aim) {
      set(people.map((tag) => (same(tag, aim) ? { ...tag, ...at } : tag)))
      setAim(undefined)
      return
    }
    mark(at)
    input.current?.focus({ preventScroll: true })
  }
  return (
    <div className="tagging">
      {/* The list below does the same for those who do not use a pointer. */}
      <button
        type="button"
        className="canvas"
        tabIndex={-1}
        aria-label={paper ? 'Позначити місце в документі' : 'Позначити обличчя'}
        onClick={({ currentTarget, clientX, clientY }) => {
          const box = currentTarget.getBoundingClientRect()
          place({ x: round((clientX - box.left) / box.width), y: round((clientY - box.top) / box.height) })
        }}
      >
        <img src={src} alt="" draggable={false} />
        {people.map((tag) => tag.x !== null && tag.y !== null && <Dot key={nameOf(tag)} at={tag as Spot} name={nameOf(tag)} />)}
        {spot && <Dot at={spot} name="?" />}
      </button>
      <p className="fine" role="status">
        {aim
          ? `Торкніться місця: ${nameOf(aim)}`
          : paper
            ? 'Торкніться рядка, щоб показати, де згадано людину.'
            : 'Торкніться обличчя на фото, щоб позначити людину.'}
      </p>
      <Named {...{ paper, people, set, nameOf, aim, setAim }} />
      <Who
        {...{ paper, people, spot, input }}
        pick={(who) => {
          const fresh = { ...who, x: spot?.x ?? null, y: spot?.y ?? null }
          set([...people.filter((tag) => !same(tag, fresh)), fresh])
          mark(undefined)
        }}
      />
    </div>
  )
}
const Dot = ({ at: { x, y }, name }: { at: Spot; name: string }) => (
  <span className="facemark" style={{ left: `${String(x * 100)}%`, top: `${String(y * 100)}%` }}>
    <span>{name}</span>
  </span>
)
interface NamedProps extends Pick<TaggingProps, 'paper' | 'people' | 'set'> {
  nameOf: (tag: Tag) => string
  aim: Tag | undefined
  setAim: (tag: Tag | undefined) => void
}
function Named({ paper, people, set, nameOf, aim, setAim }: NamedProps) {
  if (!people.length) return null
  const show = paper ? 'Показати рядок' : 'Показати на фото'
  return (
    <ul className="named" aria-label={paper ? 'Люди в документі' : 'Люди на фото'}>
      {people.map((tag) => (
        <li key={tag.id ?? tag.name}>
          <span>{nameOf(tag)}</span>
          <Act
            sign="picture"
            className="quiet"
            aria-pressed={aim && same(aim, tag)}
            aria-label={`${show}: ${nameOf(tag)}`}
            onClick={() => {
              setAim(aim && same(aim, tag) ? undefined : tag)
            }}
          >
            {tag.x === null ? show : 'Пересунути'}
          </Act>
          <Act
            sign="cancel"
            className="quiet"
            aria-label={`Прибрати позначку: ${nameOf(tag)}`}
            onClick={() => {
              setAim(undefined)
              set(people.filter((one) => !same(one, tag)))
            }}
          >
            Прибрати
          </Act>
        </li>
      ))}
    </ul>
  )
}
