import { Act } from './Act'
import { Field } from './Field'
import { Picker, useSource } from './Picker'

interface EventPictureProps {
  file: File | undefined
  choose: (file: File | undefined) => void
}
/** A photograph that comes together with a new event. People on it are marked later, on the picture itself. */
export function EventPicture({ file, choose }: EventPictureProps) {
  const { src, failed } = useSource(file)
  return (
    <div className="paper">
      <p>
        Світлина <span>за бажанням</span>
      </p>
      {file && src && (
        <>
          <img src={src} alt="Вибрана світлина" />
          <Field name="picture" most={2000} label="Опис світлини" hint="Хто, де й з якої нагоди. Без опису стоятиме назва події." />
        </>
      )}
      {failed && <p role="alert">Цей файл не вдалося відкрити. Виберіть фото у форматі JPEG або PNG.</p>}
      <div className="actions">
        <Picker choose={choose}>{file ? 'Вибрати інше фото' : 'Додати фото'}</Picker>
        {file && (
          <Act
            sign="cancel"
            onClick={() => {
              choose(undefined)
            }}
          >
            Прибрати фото
          </Act>
        )}
      </div>
    </div>
  )
}
