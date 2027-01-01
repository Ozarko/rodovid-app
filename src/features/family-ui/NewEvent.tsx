import { useState } from 'react'
import { Act } from './Act'
import { founded } from './chapters'
import { Happened } from './Happened'
import { EventForm } from './Moment'
import { occasions, type Occasion } from './occasions'
import { Overlay } from './Overlay'
import { usePage } from './page'
import { partnerIn } from './record'
import type { Sent } from './send'

/** First what happened, then when, where and how it is known. Another choice keeps what is already written. */
export function NewEvent({ close }: { close: (sent?: Sent) => void }) {
  const { graph, person, record } = usePage()
  const [chosen, choose] = useState<Occasion>()
  const weddings = founded(person).map((family_id) => ({ family_id, partner: partnerIn(graph, person, family_id) }))
  return (
    <Overlay title="Нова подія" slim close={close}>
      {(leave) => (
        <>
          <Happened parts={occasions(record.events, weddings)} value={chosen} pick={choose} />
          {chosen ? (
            <EventForm event={chosen} name={chosen.label} hint={chosen.hint} close={close} />
          ) : (
            <div className="actions">
              <Act sign="cancel" onClick={leave}>
                Скасувати
              </Act>
            </div>
          )}
        </>
      )}
    </Overlay>
  )
}
