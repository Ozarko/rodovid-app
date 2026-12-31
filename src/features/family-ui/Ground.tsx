import { Act } from './Act'
import { Field } from './Field'
import { Picker, useSource } from './Picker'

const hint = 'Хто розповів, який документ або сайт. За цим перевіряють зміну.'

/** How a fact about someone who has passed away is known. The living are never asked, and their papers are not kept. */
export function Ground({ file, choose }: { file: File | undefined; choose: (file: File | undefined) => void }) {
  const { src, failed } = useSource(file)
  return (
    <>
      <Field key="ground" name="evidence" most={2000} label="Звідки це відомо" hint={hint} long required />
      <div className="paper">
        <p>
          Документ <span>рекомендовано</span>
        </p>
        {!file && <p className="fine">Знімок або скан запису, свідоцтва чи пам’ятника. Без нього теж можна зберегти.</p>}
        {file && src && (
          <>
            <img src={src} alt="Вибраний документ" />
            <Field name="paper" most={2000} label="Що це за документ" hint="Наприклад, «Метричний запис про хрещення»." required />
          </>
        )}
        {failed && <p role="alert">Цей файл не вдалося відкрити. Виберіть знімок у форматі JPEG або PNG.</p>}
        <div className="actions">
          <Picker choose={choose}>{file ? 'Вибрати інший' : 'Додати документ'}</Picker>
          {file && (
            <Act
              sign="cancel"
              onClick={() => {
                choose(undefined)
              }}
            >
              Прибрати документ
            </Act>
          )}
        </div>
      </div>
    </>
  )
}
