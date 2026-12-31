import { useEffect, useRef, useId, useState } from 'react'
import type { ReactNode, ComponentProps } from 'react'
import { motion, MotionConfig } from 'motion/react'
import { Link } from '@tanstack/react-router'
import './paper.css'
interface Kids {
  children: ReactNode
}
export const turn = { duration: 0.56, ease: [0.22, 0.8, 0.24, 1] as const }
export const rise = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: turn }
export function Shell({ children, dark = false, reduce = false }: Kids & { dark?: boolean; reduce?: boolean }) {
  return (
    <MotionConfig reducedMotion={reduce ? 'always' : 'user'}>
      <div className={'folio ' + (dark ? 'night' : '')} data-still={reduce}>
        {children}
      </div>
    </MotionConfig>
  )
}
export function Button(props: ComponentProps<'button'>) {
  return <button type="button" {...props} />
}
export function Field({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  const id = useId()
  return (
    <label htmlFor={id}>
      {label}
      <input id={id} {...props} />
    </label>
  )
}
interface Choice {
  items: string[]
  value: string
  choose: (v: string) => void
  label: string
}
export function Select({ items, value, choose, label }: Choice) {
  const id = useId()
  return (
    <label htmlFor={id}>
      {label}
      <select
        id={id}
        value={value}
        onChange={(e) => {
          choose(e.target.value)
        }}
      >
        {items.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
}
export function Tabs({ items, value, choose, label }: Choice) {
  return (
    <div className="row tabs" role="group" aria-label={label}>
      {items.map((x) => (
        <Button
          key={x}
          aria-pressed={value === x}
          onClick={() => {
            choose(x)
          }}
        >
          {x}
        </Button>
      ))}
    </div>
  )
}
export function Section({ title, children }: Kids & { title: string }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  )
}
export function Badge({ children }: Kids) {
  return <span className="tag">{children}</span>
}
export function Status({ children, error = false }: Kids & { error?: boolean }) {
  return (
    <p className="notice" role={error ? 'alert' : 'status'}>
      {children}
    </p>
  )
}
export function Empty() {
  return <Status>Збігів немає. Спробуйте інше ім’я або місце.</Status>
}
export function Loading() {
  return (
    <Status>
      <progress aria-label="Завантаження" /> Готуємо записи…
    </Status>
  )
}
export function Crumbs({ children }: Kids) {
  return (
    <nav aria-label="Навігаційний шлях">
      <Link to="/ui">Родовід</Link> / {children}
    </nav>
  )
}
export function Dialog({ title, children, sheet = false }: Kids & { title: string; sheet?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, set] = useState(false)
  return (
    <>
      <Button
        onClick={() => {
          ref.current?.showModal()
          set(true)
        }}
      >
        {title}
      </Button>
      <dialog
        className={sheet ? 'sheet' : ''}
        aria-label={title}
        ref={ref}
        onClose={() => {
          set(false)
        }}
      >
        {open && (
          <motion.div {...rise}>
            <Button onClick={() => ref.current?.close()}>Закрити</Button>
            <h2>{title}</h2>
            {children}
          </motion.div>
        )}
      </dialog>
    </>
  )
}
export function Timeline({ items }: { items: [number, string][] }) {
  return (
    <ol>
      {items.map(([year, text]) => (
        <motion.li key={year} initial={{ opacity: 0.45 }} whileInView={{ opacity: 1 }} transition={turn}>
          <strong>{year}</strong> {text}
        </motion.li>
      ))}
    </ol>
  )
}

export function Toast({ children }: Kids) {
  const [visible, set] = useState(true)
  useEffect(() => {
    const id = setTimeout(() => {
      set(false)
    }, 4500)
    return () => {
      clearTimeout(id)
    }
  }, [])
  return visible ? (
    <motion.div {...rise} className="toast" role="status">
      {children}
      <Button
        aria-label="Приховати"
        onClick={() => {
          set(false)
        }}
      >
        ×
      </Button>
    </motion.div>
  ) : null
}
