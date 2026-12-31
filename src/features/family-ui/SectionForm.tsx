import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Act } from './Act'
import type { Draft, Read } from './draft'
import { Field } from './Field'
import { Ground } from './Ground'
import { useSend, type Parcel, type Sent } from './send'

export interface Removal {
  /** The word on the button and the question before anything happens. */
  word: string
  ask: string
  parcel: (evidence: string) => Parcel
}
interface SectionFormProps {
  label: string
  children: (wrong: string[]) => ReactNode
  /** Reads the fields. Without a parcel nothing has been changed. */
  read: (read: Read) => Draft<(evidence: string) => Parcel>
  close: (sent?: Sent) => void
  /** Facts about someone who has passed away need a ground. */
  proven: boolean
  removal?: Removal | undefined
}
export function wordsOf(form: HTMLFormElement): Read {
  const fields = new FormData(form)
  return (key) => {
    const value = fields.get(key)
    return typeof value === 'string' ? value : ''
  }
}

const alone = 'Змін у полях немає. Щоб додати лише документ, натисніть «Додати фото» біля події.'
/** One section of a page, open for editing: fields, and then save, cancel or remove. */
export function SectionForm({ label, children, read, close, proven, removal }: SectionFormProps) {
  const send = useSend()
  const [wrong, setWrong] = useState<string[]>([])
  const [idle, setIdle] = useState(false)
  const [removing, remove] = useState(false)
  const [file, choose] = useState<File>()
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[name]')?.focus({ preventScroll: true })
  }, [removing])
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus()
  }, [wrong])
  const submit = (form: HTMLFormElement) => {
    const words = wordsOf(form)
    const evidence = words('evidence').trim()
    if (removing && removal) {
      send.mutate(removal.parcel(evidence), { onSuccess: close })
      return
    }
    const { wrong, changes } = read(words)
    setWrong(wrong)
    setIdle(!changes && !wrong.length)
    const paper = proven && file ? { file, description: words('paper').trim() } : undefined
    if (changes && !wrong.length) send.mutate({ ...changes(evidence), paper }, { onSuccess: close })
  }
  return (
    <form
      ref={form}
      className="editor"
      aria-label={label}
      noValidate={false}
      onSubmit={(event) => {
        event.preventDefault()
        submit(event.currentTarget)
      }}
    >
      {removing && removal ? (
        <>
          <p className="ask">{removal.ask}</p>
          <Field key="why" name="evidence" most={2000} label="Чому" hint="Одне речення, щоб адміністратор зрозумів." long required />
        </>
      ) : (
        <>
          {children(wrong)}
          {proven && <Ground file={file} choose={choose} />}
        </>
      )}
      <Buttons {...{ removing, remove, removal, close }} busy={send.isPending} />
      {idle && <p role="status">{file ? alone : 'Ви ще нічого не змінили.'}</p>}
      {send.isPending && <p role="status">Надсилаю…</p>}
      {send.isError && <p role="alert">Не вдалося зберегти. Усе лишилося у формі, спробуйте ще раз.</p>}
    </form>
  )
}
interface ButtonsProps {
  removing: boolean
  remove: (removing: boolean) => void
  removal: Removal | undefined
  close: () => void
  busy: boolean
}
function Buttons({ removing, remove, removal, close, busy }: ButtonsProps) {
  return (
    <>
      <div className="actions">
        <Act sign={removing ? 'remove' : 'save'} type="submit" disabled={busy}>
          {removing ? 'Так, видалити' : 'Зберегти'}
        </Act>
        <Act
          sign="cancel"
          disabled={busy}
          onClick={() => {
            if (removing) remove(false)
            else close()
          }}
        >
          {removing ? 'Ні, лишити' : 'Скасувати'}
        </Act>
        {removal && !removing && (
          <Act
            sign="remove"
            className="danger"
            disabled={busy}
            onClick={() => {
              remove(true)
            }}
          >
            {removal.word}
          </Act>
        )}
      </div>
      <p className="fine">Основний запис лишиться, доки адміністратор не схвалить. Поруч буде видно, що запропоновано.</p>
    </>
  )
}
