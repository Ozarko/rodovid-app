import { useEffect, useState } from 'react'
import { Act } from './Act'
import type { Happening } from './chapters'
import { photoFrom } from './draft'
import { usePage } from './page'
import { PhotoFields, tiedOf, type Shown } from './PhotoForm'
import { inWords } from './proposal'
import { SectionForm } from './SectionForm'
import type { Sent } from './send'

/** The folder of a new file is the id of the picture. */
const idOf = (path: string) => path.split('/').at(-2) ?? ''

/** Shows a file of this device. A picture the browser cannot draw is refused at once, not after the form is filled. */
function useSource(file: File | undefined) {
  const [src, show] = useState<string>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (!file) return
    const link = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      show(link)
      fail(false)
    }
    image.onerror = () => {
      show(undefined)
      fail(true)
    }
    image.src = link
    return () => {
      image.onload = image.onerror = null
      URL.revokeObjectURL(link)
    }
  }, [file])
  return { src, failed }
}
function Picker({ again, choose }: { again: boolean; choose: (file: File | undefined) => void }) {
  return (
    <label className="pick">
      {again ? 'Вибрати інше фото' : 'Вибрати фото'}
      <input
        type="file"
        accept="image/*"
        onChange={({ target }) => {
          choose(target.files?.[0])
          target.value = ''
        }}
      />
    </label>
  )
}
/** One new picture of one event. The next one starts from the beginning, so none stays without words. */
export function NewPhoto({ event, close }: { event: Happening; close: (sent?: Sent) => void }) {
  const { person } = usePage()
  const [file, choose] = useState<File>()
  const [shown, set] = useState<Shown>({
    ...{ kind: 'photo', events: [event.id] },
    people: event.family_id ? [] : [{ id: person.id, name: null, x: null, y: null }],
  })
  const { src, failed } = useSource(file)
  const pick = <Picker again={!!file} choose={choose} />
  if (!file || !src)
    return (
      <div className="editor">
        {failed && <p role="alert">Цей файл не вдалося відкрити. Виберіть фото у форматі JPEG або PNG.</p>}
        <div className="actions">
          {pick}
          <Act
            sign="cancel"
            onClick={() => {
              close()
            }}
          >
            Скасувати
          </Act>
        </div>
      </div>
    )
  return (
    <SectionForm
      label="Нова світлина"
      proven={false}
      close={close}
      read={(read) => {
        const { wrong, changes: to } = photoFrom(read, tiedOf(shown))
        const parcel = () => ({
          files: [file],
          letter: ([path = '']: string[]) => ({
            ...{ kind: 'photo' as const, person: person.id },
            changes: { id: idOf(path), path, was: null, ...(to && { to }) },
          }),
        })
        return { wrong, changes: parcel }
      }}
    >
      {(wrong) => (
        <>
          <PhotoFields {...{ src, shown, set, wrong }} taken={inWords(event.date_text)} />
          {pick}
        </>
      )}
    </SectionForm>
  )
}
