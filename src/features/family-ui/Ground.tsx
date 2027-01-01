import { useEffect, useRef, useState } from 'react'
import { Act } from './Act'
import { Field } from './Field'
import { Picker, useSource } from './Picker'

const hint = 'Хто розповів, який документ або сайт. За цим перевіряють зміну.'
const told = 'Документу досить. Тут можна додати, хто про це розповів.'
const unopened = 'Це не схоже на посилання. Скопіюйте адресу сторінки повністю, наприклад https://www.familysearch.org/ark:/…'

interface GroundProps {
  file: File | undefined
  choose: (file: File | undefined) => void
  wrong: string[]
}
/** Who told of it. A document speaks for itself, so beside one these words are not asked for. */
function Teller({ papered }: { papered: boolean }) {
  return (
    <Field name="evidence" most={2000} label="Звідки це відомо" hint={papered ? told : hint} long required={!papered} />
  )
}
/** How a fact about someone who has passed away is known. The living are never asked, and their papers are not kept. */
export function Ground({ file, choose, wrong }: GroundProps) {
  const { src, failed } = useSource(file)
  const [online, setOnline] = useState(false)
  const shown = file && src
  const paper = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (online) paper.current?.querySelector<HTMLElement>('[name=web]')?.focus()
  }, [online])
  return (
    <>
      <Teller papered={online || !!file} />
      <div ref={paper} className="paper">
        <p>
          Документ <span>рекомендовано</span>
        </p>
        {online && <Address wrong={wrong.includes('web')} />}
        {shown && <img src={src} alt="Вибраний документ" />}
        {online || shown ? (
          <Field name="paper" most={2000} label="Що це за документ" hint="Наприклад, «Метричний запис про хрещення»." required />
        ) : (
          <p className="fine">
            Посилання на запис, наприклад у FamilySearch, або знімок чи скан. Без нього теж можна зберегти.
          </p>
        )}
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
