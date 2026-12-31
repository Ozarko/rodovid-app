interface ChoiceProps {
  name: string
  legend: string
  options: { key: string; label: string }[]
  value: string | undefined
  pick: (key: string) => void
}
/** One of several answers. */
export function Choice({ name, legend, options, value, pick }: ChoiceProps) {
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
            onChange={() => {
              pick(key)
            }}
          />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  )
}
