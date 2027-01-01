import { useLives } from './lives'
import { Menu } from './Menu'
import { threadOf } from './stitch'
import { choose, traditions, useTradition, type Tradition } from './tradition'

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
const Skein = ({ cloth }: { cloth: Tradition }) => (
  <span aria-hidden className="skein">
    {[...new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g'].flatMap((id) => threadOf(id, cloth)))].slice(0, 3).map((dye) => (
      <i key={dye} style={{ background: dye }} />
    ))}
  </span>
)
const cloths = (Object.keys(traditions) as Tradition[]).map((key) => ({
  ...{ key, label: `${traditions[key]} вишивка` },
  sign: <Skein cloth={key} />,
}))
export function Controls({ move, home }: { move: (k: number) => void; home: () => void }) {
  const tradition = useTradition()
  const { isError } = useLives()
  return (
    <div className="controls">
      {isError && <small role="status">Роки й фото не завантажилися</small>}
      <Menu label="Традиція вишивки" options={cloths} value={tradition} pick={choose} />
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
