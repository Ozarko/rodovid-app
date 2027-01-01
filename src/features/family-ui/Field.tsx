import { useId, useState, type InvalidEvent } from 'react'
import { inSight } from './keyboard'

interface FieldProps {
  name: string
  label: string
  value?: string | null | undefined
  long?: boolean
  /** What is wrong with the words in the field. It takes the place of the hint. */
  wrong?: string | undefined
  hint?: string | undefined
  required?: boolean
  type?: 'email'
  /** The database refuses anything longer. */
  most?: number
}
type Input = HTMLInputElement | HTMLTextAreaElement
/** The page itself says what is missing, and puts the cursor into the first such field. */
export function unfilled(event: InvalidEvent<Input>) {
  event.preventDefault()
  const first = event.currentTarget.form?.querySelector<Input>('input:invalid, textarea:invalid')
  if (first !== event.currentTarget) return
  first.focus({ preventScroll: true })
  // The remark appears under the field a moment later.
  requestAnimationFrame(() => {
    inSight(first.closest<HTMLElement>('.field') ?? first)
  })
}
/** Whether the field was left empty when the form was sent. Writing into it takes the remark away. */
function useEmpty() {
  const [empty, leave] = useState(false)
  const watch = {
    onInvalid: (event: InvalidEvent<Input>) => {
      unfilled(event)
      leave(true)
    },
    onInput: () => {
      leave(false)
    },
  }
  return [empty ? 'Заповніть це поле, без нього не зберегти.' : undefined, watch] as const
}
const textOf = (value: string | null | undefined) => value ?? ''
/** The screen says beforehand what cannot stay empty. A reader of the screen learns it from the field itself. */
const Caption = ({ label, required }: { label: string; required: boolean | undefined }) => (
  <span>
    {label}
    {required && <span aria-hidden>, обов’язково</span>}
  </span>
)
export function Field({ label, value, long = false, wrong, hint, ...field }: FieldProps) {
  const id = useId()
  const [missing, watch] = useEmpty()
  const amiss = wrong ?? missing
  const help = amiss ?? hint
  const { most, ...named } = { most: long ? 8000 : 300, ...field }
  const shared = {
    ...{ ...named, maxLength: most, defaultValue: textOf(value) },
    ...(amiss && { 'aria-invalid': true }),
    ...(help && { 'aria-describedby': id }),
    ...watch,
  }
  return (
    <label className="field">
      <Caption label={label} required={field.required} />
      {long ? <textarea rows={3} {...shared} /> : <input {...shared} />}
      {help && (
        <small id={id} data-wrong={amiss && true}>
          {help}
        </small>
      )}
    </label>
  )
}
