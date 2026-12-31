import { Act } from './Act'
import { Finder } from './Finder'
import { kinHint, type Graph, type Node } from './graph'
import { otherParents, placeOf } from './houses'
import { useLife } from './lives'
import { useSection } from './page'

const places = {
  husband: { label: 'Батько', find: 'Обрати батька' },
  wife: { label: 'Мати', find: 'Обрати матір' },
}
interface RelativeParentsProps {
  graph: Graph
  person: Node
  other: Node | undefined
  pick: (id: string | undefined) => void
}
/** The parents of a new child. One is known from the start, and the other may stay empty. */
export function RelativeParents({ graph, person, other, pick }: RelativeParentsProps) {
  const own = placeOf(person) ?? 'husband'
  return (
    <fieldset data-parents>
      <legend>Батьки дитини</legend>
      {(['husband', 'wife'] as const).map((place) =>
        place === own ? (
          <div key={place} role="group" aria-label={places[place].label}>
            <span>{places[place].label}</span>
            <strong>{person.display_name}</strong>
          </div>
        ) : (
          // Another person in the middle of the tree brings another set of answers.
          <Other key={place + person.id} {...{ graph, person, other, pick }} words={places[place]} />
        ),
      )}
    </fieldset>
  )
}
function Other({ graph, person, other, pick, words }: RelativeParentsProps & { words: { label: string; find: string } }) {
  const { open, button, edit, close } = useSection()
  const life = useLife()
  const people = open ? otherParents(graph, person) : []
  return (
    <div role="group" aria-label={words.label}>
      <span>{words.label}</span>
      {other && (
        <>
          <strong>{other.display_name}</strong>
          <small>{[life(other.id).years, kinHint(graph, other)].filter(Boolean).join('. ')}</small>
        </>
      )}
      {open ? (
        <Finder
          graph={graph}
          people={people}
          near={people.filter(({ id }) => person.partners.has(id) && id !== other?.id)}
          close={close}
          pick={(id) => {
            pick(id)
            close()
          }}
        />
      ) : (
        <div className="turns">
          <Act ref={button} sign={other ? 'edit' : 'add'} className="quiet" onClick={edit}>
            {other ? 'Змінити' : words.find}
          </Act>
          {other && (
            <Act
              sign="cancel"
              className="quiet"
              onClick={() => {
                pick(undefined)
                button.current?.focus()
              }}
            >
              Прибрати
            </Act>
          )}
        </div>
      )}
      {!other && !open && <small>Можна лишити порожнім.</small>}
    </div>
  )
}
