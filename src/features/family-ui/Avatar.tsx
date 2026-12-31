import { useEffect, useId, useRef, useState } from 'react'
import './avatar.css'
import { Choice, Darkroom, Removal, useDelivery, type Stage } from './AvatarSteps'
import type { Photograph } from './chapters'
import type { Node } from './graph'
import type { Sent } from './send'
import { Hem } from './Hem'

interface PortraitEditorProps {
  person: Node
  photos: Photograph[]
  /** Place of the file the family has chosen, if it has. */
  current: string | null
  close: (sent?: Sent) => void
}
const titles = { choice: 'Виберіть світлину', removal: 'Прибрати портрет?', crop: 'Розмістіть обличчя в колі' }

export function PortraitEditor({ person, photos, current, close }: PortraitEditorProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const title = useId()
  const [stage, setStage] = useState<Stage>('choice')
  const work = useDelivery((sent) => dialog.current?.close(sent))
  const cancel = () => dialog.current?.close()
  const go = (next: Stage) => {
    work.forget()
    setStage(next)
  }
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    heading.current?.focus()
  }, [stage])
  const letter = (path: string | null) =>
    ({ kind: 'portrait', person: person.id, changes: { was: current, path } }) as const
  return (
    <dialog
      ref={dialog}
      className="darkroom"
      aria-labelledby={title}
      onCancel={(event) => {
        if (work.busy) event.preventDefault()
      }}
      onClose={({ currentTarget: { returnValue: sent } }) => {
        close(sent === 'sent' ? sent : undefined)
      }}
    >
      <Hem />
      <div className="sheet">
        <p>{person.display_name}</p>
        <h2 ref={heading} id={title} tabIndex={-1}>
          {typeof stage === 'string' ? titles[stage] : titles.crop}
        </h2>
        {stage === 'choice' && <Choice {...{ photos, go, cancel }} removable={current !== null} />}
        {stage === 'removal' && (
          <Removal
            {...{ work, go }}
            remove={() => {
              work.deliver(() => Promise.resolve({ letter: () => letter(null) }))
            }}
          />
        )}
        {typeof stage !== 'string' && (
          <Darkroom
            {...{ work, go, cancel }}
            from={stage}
            person={person.id}
            pack={(file) => ({ files: [file], letter: (paths) => letter(paths[0] ?? null) })}
          />
        )}
      </div>
    </dialog>
  )
}
