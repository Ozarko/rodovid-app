import { useState } from 'react'
import { useLives } from './lives'
import { Menu } from './Menu'
import { reaches, type Reach } from './reach'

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
const signs: Record<Reach, string> = {
  line: 'M9 2.5v13',
  clan: 'M9 2.5v13M9 9.5L4 5M9 9.5L14 5',
  all: 'M9 2.5v13M9 9.5L4 5M9 9.5L14 5M9 13l-6-2.5M9 13l6-2.5',
}
const options = (Object.keys(reaches) as Reach[]).map((key) => ({ key, label: reaches[key], sign: <Sign d={signs[key]} /> }))
interface ControlsProps {
  reach: Reach
  widen: (next: Reach) => Promise<boolean>
  move: (k: number) => void
  home: () => void
}
export function Controls({ reach, widen, move, home }: ControlsProps) {
  // The list answers at once. The family follows as soon as it is laid out.
  const [asked, ask] = useState<Reach>()
  const { isError } = useLives()
  return (
    <div className="controls">
      {isError && <small role="status">Роки й фото не завантажилися</small>}
      <Menu
        label="Кого показує дерево"
        options={options}
        value={asked ?? reach}
        pick={(next) => {
          ask(next)
          void widen(next).then((wanted) => {
            if (!wanted) ask(undefined)
          })
        }}
      />
      <button onClick={home}>Оглянути все</button>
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
