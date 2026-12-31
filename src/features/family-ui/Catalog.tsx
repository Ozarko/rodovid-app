import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import {
  Toast,
  Shell,
  Field,
  Button,
  Tabs,
  Section,
  Select,
  Crumbs,
  Dialog,
  Badge,
  Status,
  Empty,
  Loading,
  Timeline,
  rise,
} from '#/design-system/kit'

import { person } from './family'
export function Catalog() {
  const [still, set] = useState(false)
  const system = useReducedMotion()

  const [count, run] = useState(0)
  const [width, resize] = useState('390')
  return (
    <Shell reduce={still}>
      <main className="page">
        <Crumbs>Каталог</Crumbs>
        <h1>Дизайн-система</h1>
        <Samples />
        <Section title="Рух і ширина">
          <Button
            aria-pressed={still || Boolean(system)}
            disabled={Boolean(system)}
            onClick={() => {
              set(!still)
            }}
          >
            Зменшити рух
          </Button>
          <Button
            onClick={() => {
              run(count + 1)
            }}
          >
            Повторити
          </Button>
          <Select label="Ширина" items={['320', '390', '820']} value={width} choose={resize} />
          <motion.div key={count} {...rise} style={{ maxWidth: Number(width) }}>
            <span>{person(1).name}</span>
            <Timeline items={[[1997, 'Народження']]} />
          </motion.div>
        </Section>
      </main>
    </Shell>
  )
}

function Samples() {
  const [tab, choose] = useState('Родина')
  const [count, run] = useState(0)
  return (
    <>
      {' '}
      <Section title="Колір і ритм">
        <div className="row">
          {['forest', 'paper', 'sage', 'copper'].map((x) => (
            <div key={x}>
              <div style={{ background: 'var(--' + x + ')', width: 100, height: 70, border: '1px solid' }} />
              {x}
            </div>
          ))}
        </div>
        {[4, 8, 16, 24, 40].map((n) => (
          <div key={n} style={{ borderLeft: String(n) + 'px solid var(--sage)' }}>
            {' '}
            {n} px
          </div>
        ))}
      </Section>
      <Section title="Georgia · Заголовок">
        <p>Arial · Розповідь родини. Ґанок, єдність, їжак.</p>
        <small>Джерело · 1896</small>
      </Section>
      <Section title="Керування">
        <div className="row">
          <Button
            className="primary"
            onClick={() => {
              run(count + 1)
            }}
          >
            Зберегти
          </Button>
          <Button disabled>Недоступно</Button>
          <Dialog title="Діалог">Підтвердження дії</Dialog>
          <Dialog sheet title="Панель">
            Деталі особи
          </Dialog>
        </div>
        {count > 0 && <Toast key={count}>Збережено · {count}</Toast>}
        <Field label="Ім’я" placeholder="Соломія" />
        <Tabs items={['Родина', 'Джерела']} value={tab} choose={choose} label="Подання" />
        <Badge>{tab === 'Родина' ? 'Батьки' : 'Метрика'}</Badge>
      </Section>
      <Section title="Стани">
        <Loading />
        <Empty />
        <Status error>Запис недоступний</Status>
      </Section>
    </>
  )
}

