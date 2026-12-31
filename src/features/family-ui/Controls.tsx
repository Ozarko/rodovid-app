import { useLives } from './lives'
import { choose, isTradition, traditions, useTradition } from './tradition'

const Sign = ({ d }: { d: string }) => (
  <svg
    aria-hidden
    width="18"
    height="18"
    viewBox="0 0 18 18"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
  >
    <path d={d} />
  </svg>
)
export function Controls({ move, home }: { move: (k: number) => void; home: () => void }) {
  const tradition = useTradition()
  const { isError } = useLives()
  return (
    <div className="controls">
      {isError && <small role="status">Роки й фото не завантажилися</small>}
      <select
        aria-label="Традиція вишивки"
        value={tradition}
        onChange={(event) => {
          if (isTradition(event.target.value)) choose(event.target.value)
        }}
      >
        {Object.entries(traditions).map(([key, name]) => (
          <option key={key} value={key}>
            {name} вишивка
          </option>
        ))}
      </select>
      <button onClick={home}>Усе дерево</button>
      <button
        aria-label="Зменшити"
        onClick={() => {
          move(0.67)
        }}
      >
        <Sign d="M3 9h12" />
      </button>
      <button
        aria-label="Збільшити"
        onClick={() => {
          move(1.5)
        }}
      >
        <Sign d="M3 9h12M9 3v12" />
      </button>
    </div>
  )
}
