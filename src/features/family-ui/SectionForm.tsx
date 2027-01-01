import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Failed, Sending } from '../outage/Failed'
import { Act } from './Act'
import type { Draft, Read } from './draft'
import { Field } from './Field'
import { Ground } from './Ground'
import { useMember } from './member'
import { inSight } from './keyboard'
import { useSend, type Paper, type Parcel, type Sent } from './send'
import { forsake, useEscape, useUnsaved, write } from './unsaved'
import { webFrom } from './web'

export interface Removal {
  /** The word on the button and the question before anything happens. */
  word: string
  ask: string
  parcel: (evidence: string) => Parcel
}
interface SectionFormProps {
  label: string
  children: (wrong: string[]) => ReactNode
  /** What comes last, after the ground. */
  after?: ReactNode
  /** Reads the fields. Without a parcel nothing has been changed. */
  read: (read: Read) => Draft<(evidence: string) => Parcel>
  /** The record just as it is. With it a proof alone can be sent. */
  bare?: ((evidence: string) => Parcel) | undefined
  close: (sent?: Sent) => void
  /** Facts about someone who has passed away need a ground. */
  proven: boolean
  /** A form of a picture is not asked for a document beside it. */
  paperless?: boolean
  removal?: Removal | undefined
}
export function wordsOf(form: HTMLFormElement): Read {
  const fields = new FormData(form)
  return (key) => {
    const value = fields.get(key)
    return typeof value === 'string' ? value : ''
  }
}

const alone = 'Змін у полях немає. Щоб додати лише документ, відкрийте олівцем подію, яку він підтверджує.'
/** The document beside a change. An address nobody can open is told of like any other field. */
function paperFrom(words: Read, chosen: File | undefined, proven: boolean): { wrong: string[]; paper?: Paper } {
  // The living name the kind of their document. Where it is not asked for, no document is taken.
  const kind = words('sort')
  const file = proven || kind ? chosen : undefined
  const said = words('web')
  const url = said.trim() ? webFrom(said) : undefined
  if (said.trim() && !url) return { wrong: ['web'] }
  return { wrong: [], ...((file ?? url) && { paper: { file, url, description: words('paper').trim(), ...(kind && { kind }) } }) }
}
/** A document speaks for itself, so nobody has to tell the same twice. */
const groundOf = (told: string, paper: Paper | undefined) => told || (paper?.description ?? '')
/** The form begins at its first field, and comes back to the one that nobody can read. */
function useAttention(removing: boolean, wrong: string[]) {
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[name]')?.focus({ preventScroll: true })
  }, [removing])
  useEffect(() => {
    const first = form.current?.querySelector<HTMLElement>('[aria-invalid]')
    first?.focus({ preventScroll: true })
    if (first) inSight(first.closest<HTMLElement>('.field') ?? first)
  }, [wrong])
  return form
}
/** One step back: from the question about removal to the fields, and from the fields to the page. */
function useRetreat(form: RefObject<HTMLFormElement | null>, { removing, remove, close, busy }: Omit<ButtonsProps, 'removal'>) {
  useUnsaved(form)
  useEscape(form, () => {
    if (busy) return
    if (removing) remove(false)
    else
      void forsake(form.current).then((yes) => {
        if (yes) close()
      })
  })
}
/** One section of a page, open for editing: fields, and then save, cancel or remove. */
export function SectionForm({ label, children, after, read, bare, close, proven, paperless, removal }: SectionFormProps) {
  const send = useSend()
  const [wrong, setWrong] = useState<string[]>([])
  const [idle, setIdle] = useState<string>()
  const [removing, remove] = useState(false)
  const [file, choose] = useState<File>()
  const form = useAttention(removing, wrong)
  useRetreat(form, { removing, remove, close, busy: send.isPending })
  const submit = (form: HTMLFormElement) => {
    const words = wordsOf(form)
    const evidence = words('evidence').trim()
    if (removing && removal) {
      send.mutate(removal.parcel(evidence), { onSuccess: close })
      return
    }
    const { wrong: unread, changes: changed } = read(words)
    const { wrong: unopened, paper } = paperFrom(words, file, proven)
    const wrong = [...unread, ...unopened]
    const changes = changed ?? (paper && bare)
    setWrong(wrong)
    setIdle(undefined)
    if (wrong.length) return
    if (!changes) setIdle(paper ? alone : 'Ви ще нічого не змінили.')
    else send.mutate({ ...changes(groundOf(evidence, paper)), paper }, { onSuccess: close })
  }
  return (
    <form
      ref={form}
      className="editor"
      aria-label={label}
      onInput={write}
      onSubmit={(event) => {
        event.preventDefault()
        submit(event.currentTarget)
      }}
    >
      {removing && removal ? (
        <>
          <p className="ask">{removal.ask}</p>
          <Field key="why" name="evidence" most={2000} label="Чому" hint="Досить одного речення." long required />
        </>
      ) : (
        <>
          {children(wrong)}
          {!paperless && <Ground living={!proven} {...{ file, choose, wrong }} />}
          {after}
        </>
      )}
      <div className="foot">
        <Buttons {...{ removing, remove, removal, close }} busy={send.isPending} />
        {idle && <p role="status">{idle}</p>}
        {send.isPending && <Sending />}
        {send.isError && <Failed kept>Не вдалося зберегти. Усе лишилося у формі, спробуйте ще раз.</Failed>}
      </div>
      <Afterwards />
    </form>
  )
}
/** What happens once the form is sent. */
const Afterwards = () => (
  <p className="fine">
    {useMember().role === 'admin'
      ? 'Зміна стане поруч із записом. Там її можна одразу схвалити.'
      : 'Зміна стане поруч із записом і чекатиме, доки її схвалить адміністратор.'}
  </p>
)
interface ButtonsProps {
  removing: boolean
  remove: (removing: boolean) => void
  removal: Removal | undefined
  close: () => void
  busy: boolean
}
function Buttons({ removing, remove, removal, close, busy }: ButtonsProps) {
  return (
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
  )
}
