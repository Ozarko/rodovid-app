import { useEffect, useRef, useState } from 'react'
import { Act } from './Act'
import { Field } from './Field'
import { usePapers } from './living'
import { Picker, useSource } from './Picker'
import { Select } from './Select'

const hint = 'Хто розповів, який документ або сайт. За цим перевіряють зміну.'
const told = 'Документу досить. Тут можна додати, хто про це розповів.'
const unopened = 'Це не схоже на посилання. Скопіюйте адресу сторінки повністю, наприклад https://www.familysearch.org/ark:/…'

interface GroundProps {
  file: File | undefined
  choose: (file: File | undefined) => void
  wrong: string[]
  /** The living are not asked how it is known, and name the kind of their document. */
  living: boolean
}
/** Who told of it. A document speaks for itself, so beside one these words are not asked for. */
function Teller({ papered }: { papered: boolean }) {
  return (
    <Field name="evidence" most={2000} label="Звідки це відомо" hint={papered ? told : hint} long required={!papered} />
  )
}
export const personal = 'Паспорти й подібні особисті документи сюди не додають.'
const words = {
  living: {
    wish: 'за бажанням',
    about: `Свідоцтво, атестат, диплом чи грамота. ${personal}`,
    label: 'Кілька слів про нього',
    example: 'Наприклад, «Диплом про вищу освіту».',
  },
  departed: {
    wish: 'рекомендовано',
    about: 'Посилання на запис, наприклад у FamilySearch, або знімок чи скан. Без нього теж можна зберегти.',
    label: 'Що це за документ',
    example: 'Наприклад, «Метричний запис про хрещення».',
  },
}
/** How a fact is known, and a document beside it. The archive tells which documents of the living it takes. */
export function Ground({ file, choose, wrong, living }: GroundProps) {
  const [online, setOnline] = useState(false)
  const kinds = usePapers()
  if (living && !kinds.length) return null
  return (
    <>
      {!living && <Teller papered={online || !!file} />}
      <Papers {...{ file, choose, wrong, online, setOnline }} kinds={living ? kinds : undefined} />
    </>
  )
}
interface PapersProps extends Omit<GroundProps, 'living'> {
  online: boolean
  setOnline: (online: boolean) => void
  /** Only documents of the living are of a kind from the list. */
  kinds: ReturnType<typeof usePapers> | undefined
}
function Papers({ file, choose, wrong, online, setOnline, kinds }: PapersProps) {
  const { src, failed } = useSource(file)
  const shown = file && src
  const paper = useRef<HTMLDivElement>(null)
  const { wish } = words[kinds ? 'living' : 'departed']
  useEffect(() => {
    if (online) paper.current?.querySelector<HTMLElement>('[name=web]')?.focus()
  }, [online])
  return (
    <div ref={paper} className="paper">
      <p>
        Документ <span>{wish}</span>
      </p>
      {online && <Address wrong={wrong.includes('web')} />}
      {shown && <img src={src} alt="Вибраний документ" />}
      <Named kinds={kinds} asked={online || !!shown} />
      {failed && <p role="alert">Цей файл не вдалося відкрити. Виберіть знімок у форматі JPEG або PNG.</p>}
      <div className="actions">
        <Act
          sign={online ? 'cancel' : 'add'}
          onClick={() => {
            setOnline(!online)
          }}
        >
          {online ? 'Прибрати посилання' : 'Додати посилання'}
        </Act>
        <FileButtons file={file} choose={choose} />
      </div>
    </div>
  )
}
/** What the chosen document is. Before one is chosen, what may be brought here. */
function Named({ kinds, asked }: Pick<PapersProps, 'kinds'> & { asked: boolean }) {
  const { about, label, example } = words[kinds ? 'living' : 'departed']
  if (!asked) return <p className="fine">{about}</p>
  return (
    <>
      {kinds && <Select name="sort" label="Який це документ" options={kinds} hint={personal} />}
      <Field name="paper" most={2000} label={label} hint={example} required />
    </>
  )
}
function Address({ wrong }: { wrong: boolean }) {
  return (
    <Field
      name="web"
      most={2000}
      label="Посилання на документ"
      hint="Адреса сторінки, де видно сам запис."
      wrong={wrong ? unopened : undefined}
      required
    />
  )
}
function FileButtons({ file, choose }: Pick<GroundProps, 'file' | 'choose'>) {
  return (
    <>
      <Picker choose={choose}>{file ? 'Вибрати інший файл' : 'Додати файл'}</Picker>
      {file && (
        <Act
          sign="cancel"
          onClick={() => {
            choose(undefined)
          }}
        >
          Прибрати файл
        </Act>
      )}
    </>
  )
}
