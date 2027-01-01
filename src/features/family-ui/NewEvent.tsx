import { useEffect, useRef, useState } from 'react'
import { founded } from './chapters'
import { Happened } from './Happened'
import { EventForm } from './Moment'
import { occasions, other, type Occasion } from './occasions'
import { Overlay } from './Overlay'
import { usePage } from './page'
import { partnerIn } from './record'
import type { Sent } from './send'

/** What was chosen, and the form that waits behind the list while another event is being looked for. */
function useChoice() {
  const [chosen, choose] = useState<Occasion>()
  const [open, show] = useState(true)
  const form = useRef<HTMLDivElement>(null)
  /** The family's own name outlives a look at the other events. */
  const name = useRef('')
  // The list gives its place back to the form, which then begins at its first field.
  useEffect(() => {
    if (open) return
    form.current?.closest('.sheet')?.scrollTo(0, 0)
    form.current?.querySelector<HTMLElement>('[name]')?.focus({ preventScroll: true })
  }, [chosen, open])
  return {
    ...{ chosen, open, show, form },
    pick: (one: Occasion) => {
      if (one.own) name.current = one.title ?? name.current
      choose(one.own ? other(name.current) : one)
      show(false)
    },
    note: ({ target }: { target: EventTarget }) => {
      if (target instanceof HTMLInputElement && target.name === 'title') name.current = target.value
    },
  }
}
/** First what happened, then when, where and how it is known. Another choice keeps what is already written. */
export function NewEvent({ close }: { close: (sent?: Sent) => void }) {
  const { graph, person, record } = usePage()
  const { chosen, open, show, form, pick, note } = useChoice()
  const weddings = founded(person).map((family_id) => ({ family_id, partner: partnerIn(graph, person, family_id) }))
  return (
    <Overlay title="Нова подія" slim close={close}>
      {(leave) => (
        <>
          <Happened
            parts={occasions(record.events, weddings)}
            all={occasions([], weddings)}
            {...{ value: chosen, pick, open, show, leave }}
          />
          <div ref={form} hidden={open} onInput={note}>
            {chosen && (
              <EventForm event={chosen} name={chosen.label} hint="Усе, що відомо або що розповідали в родині." close={close} />
            )}
          </div>
        </>
      )}
    </Overlay>
  )
}
