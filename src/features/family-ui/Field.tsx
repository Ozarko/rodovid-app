import { useId } from 'react'

interface FieldProps {
  name: string
  label: string
  value?: string | null | undefined
  long?: boolean
  /** What is wrong with the words in the field. It takes the place of the hint. */
  wrong?: string | undefined
  hint?: string
  required?: boolean
  /** The database refuses anything longer. */
  most?: number
}
export function Field({ label, value, long = false, wrong, hint, ...field }: FieldProps) {
  const id = useId()
  const help = wrong ?? hint
  const { most, ...named } = { most: long ? 8000 : 300, ...field }
  const shared = {
    ...{ ...named, maxLength: most, defaultValue: value ?? '' },
    ...(wrong && { 'aria-invalid': true }),
    ...(help && { 'aria-describedby': id }),
  }
  return (
    <label className="field">
      <span>{label}</span>
      {long ? <textarea rows={3} {...shared} /> : <input {...shared} />}
      {help && (
        <small id={id} data-wrong={wrong && true}>
          {help}
        </small>
      )}
    </label>
  )
}
