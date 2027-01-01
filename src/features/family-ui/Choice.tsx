import { useState } from 'react'
import { unfilled } from './Field'

interface ChoiceProps {
  name: string
  legend: string
  options: { key: string; label: string }[]
  value: string | undefined
  pick: (key: string) => void
}
/** One of several answers. */
export function Choice({ name, legend, options, value, pick }: ChoiceProps) {
  const [empty, leave] = useState(false)
  return (
    <fieldset data-choice={name}>
      <legend>{legend}</legend>
      {options.map(({ key, label }) => (
        <label key={key}>
          <input
            type="radio"
            required
            name={name}
            value={key}
            checked={key === value}
            onInvalid={(event) => {
              unfilled(event)
              leave(true)
            }}
            onChange={() => {
              leave(false)
              pick(key)
            }}
          />
          <span>{label}</span>
        </label>
      ))}
      {empty && <p role="alert">Виберіть одну відповідь.</p>}
    </fieldset>
  )
}
