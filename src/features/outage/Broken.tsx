import { Link, type ErrorComponentProps } from '@tanstack/react-router'
import { useEffect } from 'react'
import { Shell } from '#/design-system/kit'
import { Empty, Gone, Outage, Reload } from './Outage'
import { useWatch } from './return'
import { troubleOf } from './trouble'
import { words } from './words'

/** A part of the page did not come because there was no network. Only a fresh page asks for it again. */
function Interrupted() {
  const { outage } = useWatch()
  useEffect(() => {
    if (!outage) location.reload()
  }, [outage])
  return <Outage />
}
/** An error in the site itself, or a part of it that is no longer on the server. */
export function Broken({ error }: ErrorComponentProps) {
  const { missed } = useWatch()
  if (missed) return <Interrupted />
  const stale = troubleOf({ thrown: error, online: true }) === 'stale'
  return (
    <Empty title={stale ? words.stale.title : 'Сторінка не відкрилася'}>
      <p role="alert">
        {stale ? words.stale.text : 'Це помилка сайту, а не ваша. Записи цілі. Якщо повториться, напишіть тому, хто веде архів.'}
      </p>
      <Reload />
      {!stale && (
        <Link className="pill" to="/ui/tree">
          До дерева
        </Link>
      )}
    </Empty>
  )
}
/** The same where there is no page around it. */
export function BrokenSite(props: ErrorComponentProps) {
  return (
    <Shell>
      <main className="memory">
        <Broken {...props} />
      </main>
    </Shell>
  )
}
export function GoneSite() {
  return (
    <Shell>
      <main className="memory">
        <Gone />
      </main>
    </Shell>
  )
}
