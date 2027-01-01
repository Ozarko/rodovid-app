import { useId, useState } from 'react'
import './contacts.css'

interface SelectProps {
  name: string
  label: string
  options: { key: string; label: string }[]
  value?: string | undefined
  hint?: string | undefined
  pick?: (key: string) => void
}
/** One answer out of several, in one line of a form. */
export function Select({ name, label, options, value = '', hint, pick }: SelectProps) {
  const id = useId()
  const [empty, leave] = useState(false)
  const help = empty ? 'Виберіть зі списку, без цього не зберегти.' : hint
  return (
    <label className="field">
      <span>{label}</span>
      <select
        {...{ name, defaultValue: value }}
        required
        aria-invalid={empty || undefined}
        aria-describedby={help && id}
        onInvalid={(event) => {
          event.preventDefault()
          leave(true)
          const form = event.currentTarget.form
          if (form?.querySelector(':is(input, textarea, select):invalid') === event.currentTarget) event.currentTarget.focus()
        }}
        onChange={({ target }) => {
          leave(false)
          pick?.(target.value)
        }}
      >
        <option value="" disabled>
          Виберіть…
        </option>
        {options.map((one) => (
          <option key={one.key} value={one.key}>
            {one.label}
          </option>
        ))}
      </select>
      {help && (
        <small id={id} data-wrong={empty || undefined}>
          {help}
        </small>
      )}
    </label>
  )
}
