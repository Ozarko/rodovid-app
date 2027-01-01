import { useCallback, useContext, useEffect, useRef, useState, type RefObject } from 'react'
import type { Photograph } from './chapters'
import type { Tag } from './extras'
import { smallCopy } from './life'
import { said, useLinks } from './links'
import { PageContext, useSection } from './page'
import { PhotoForm } from './PhotoForm'
import { Caption, Sight } from './Sight'
import { EditButton, Outcome } from './Waiting'

/** Arrows turn to the next photograph. A click beside it puts it back. An open form keeps both for itself. */
function useHands(dialog: RefObject<HTMLDialogElement | null>, step: (by: number) => void, busy: boolean) {
  useEffect(() => {
    if (busy) return
    const el = dialog.current
    const stop = new AbortController()
    const { signal } = stop
    const press = ({ key }: KeyboardEvent) => {
      if (key === 'ArrowLeft') step(-1)
      if (key === 'ArrowRight') step(1)
    }
    const leave = ({ target }: MouseEvent) => {
      if (target === el) el?.close()
    }
    el?.addEventListener('keydown', press, { signal })
    el?.addEventListener('click', leave, { signal })
    return () => {
      stop.abort()
    }
  }, [dialog, step, busy])
}
/** Names can be shown only where somebody has pointed at the faces. */
function Names({ people, named, show }: { people: Tag[]; named: boolean; show: (named: boolean) => void }) {
  if (people.every(({ x }) => x === null)) return null
  return (
    <button
      aria-pressed={named}
      onClick={() => {
        show(!named)
      }}
    >
      {named ? 'Сховати імена' : 'Хто де'}
    </button>
  )
}
interface CloserProps {
  name: string
  photos: Photograph[]
  at: number
  go: (at: number | undefined) => void
  previews: Map<string, string> | undefined
}
/** The picture as large as the screen allows, and what is told about it. */
function View({ name, photos, at, step, src, section, close }: ViewProps) {
  // Only the page of a person can be edited, not a list of proposals.
  const page = useContext(PageContext)
  const [named, showNames] = useState(false)
  const shown = photos[at]
  if (!shown) return null
  const { photo, path } = shown
  const people = photo?.people ?? []
  return (
    <>
      <Sight key={path} src={src} alt={said(name, shown)} people={named ? people : []} />
      <Caption shown={shown} close={close} />
      <div className="turns">
        {photos.length > 1 && <Turns at={at} of={photos.length} step={step} />}
        <Names people={people} named={named} show={showNames} />
        {page && photo && (
          <EditButton section={{ ...section, sent: undefined }} what={photo.kind === 'document' ? 'документ' : 'світлину'}>
            Редагувати
          </EditButton>
        )}
        <button onClick={close}>Закрити</button>
      </div>
      <Outcome section={section} />
    </>
  )
}
interface ViewProps {
  name: string
  photos: Photograph[]
  at: number
  step: (by: number) => void
  src: string | undefined
  section: ReturnType<typeof useSection>
  close: () => void
}
export function Closer({ name, photos, at, go, previews }: CloserProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const section = useSection()
  const shown = photos[at]
  const full = useLinks(shown ? [shown.path] : [])
  const step = useCallback(
    (by: number) => {
      go((at + by + photos.length) % photos.length)
    },
    [at, go, photos.length],
  )
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useHands(dialog, step, section.open)
  if (!shown) return null
  const src = full?.get(shown.path) ?? previews?.get(smallCopy(shown.path))
  return (
    <dialog
      ref={dialog}
      className="closer"
      data-editing={section.open || undefined}
      aria-label={said(name, shown)}
      onCancel={(event) => {
        if (!section.open) return
        event.preventDefault()
        section.close()
      }}
      onClose={() => {
        go(undefined)
      }}
    >
      {section.open && shown.photo ? (
        <PhotoForm key={shown.photo.id} photo={shown.photo} src={src} close={section.close} />
      ) : (
        <View {...{ name, photos, at, step, src, section }} close={() => dialog.current?.close()} />
      )}
    </dialog>
  )
}
function Turns({ at, of, step }: { at: number; of: number; step: (by: number) => void }) {
  return (
    <>
      <button
        onClick={() => {
          step(-1)
        }}
      >
        Попередня
      </button>
      <span>{`${String(at + 1)} з ${String(of)}`}</span>
      <button
        onClick={() => {
          step(1)
        }}
      >
        Наступна
      </button>
    </>
  )
}
