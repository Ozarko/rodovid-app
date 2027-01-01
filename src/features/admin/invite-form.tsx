import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Act } from '../family-ui/Act'
import { Face } from '../family-ui/Face'
import { Finder } from '../family-ui/Finder'
import type { Graph } from '../family-ui/graph'
import { Hem } from '../family-ui/Hem'
import { useLife } from '../family-ui/lives'
import { useSection } from '../family-ui/page'
import { createInvite } from './admin-api'

interface Props {
  graph: Graph
  /** People who already have an account or an invitation that still works. */
  taken: Set<string>
  onChanged: () => void
}

/** An invitation is for one person of the tree: first they are found, then the letter is ready to be handed over. */
export function InviteForm({ graph, taken, onChanged }: Props) {
  const life = useLife()
  const search = useSection()
  const [id, choose] = useState<string>()
  const invite = useMutation({
    mutationFn: async (person: string) => (await createInvite(person)).action_link,
    onSuccess: onChanged,
  })
  const person = graph.get(id ?? '')
  const start = () => {
    invite.reset()
    choose(undefined)
    search.edit()
  }
  if (search.open)
    return (
      <Finder
        graph={graph}
        people={[...graph.values()].filter((one) => !taken.has(one.id) && !life(one.id).past)}
        close={search.close}
        pick={(found) => {
          choose(found)
          search.close()
        }}
      />
    )
  if (!person)
    return (
      <Act ref={search.button} sign="add" type="submit" onClick={start}>
        Запросити людину
      </Act>
    )
  if (invite.data) return <Letter name={person.display_name} link={invite.data} done={() => { choose(undefined); invite.reset() }} />
  return (
    <div className="guest">
      <Face id={person.id} photo={life(person.id).photo} />
      <div>
        <strong>{person.display_name}</strong>
        <p className="fine">Людина зможе переглядати дерево й пропонувати зміни.</p>
        <div className="actions">
          <Act sign="save" type="submit" disabled={invite.isPending} onClick={() => { invite.mutate(person.id) }}>
            {invite.isPending ? 'Готую…' : 'Створити запрошення'}
          </Act>
          <Act sign="edit" disabled={invite.isPending} onClick={start}>Інша людина</Act>
        </div>
        {invite.isError && <p role="alert">Не вдалося створити запрошення. Спробуйте ще раз.</p>}
      </div>
    </div>
  )
}

const letterOf = (name: string, link: string) =>
  `Вітаю! Запрошую тебе до нашого родинного архіву «Родовід». Твоє місце в дереві: ${name}.\n\nВідкрий посилання, вкажи свою пошту й придумай пароль:\n${link}\n\nПосилання лише для тебе й діє одну добу.`

function Letter({ name, link, done }: { name: string; link: string; done: () => void }) {
  const [said, say] = useState('')
  const copy = (text: string, word: string) => () => {
    navigator.clipboard.writeText(text).then(
      () => { say(word) },
      () => { say('Не вдалося скопіювати. Виділіть текст і скопіюйте його самі.') },
    )
  }
  const text = letterOf(name, link)
  return (
    <div className="letter">
      <Hem />
      <p className="fine">Запрошення готове. Передайте його лише цій людині: посилання спрацює один раз.</p>
      <blockquote>{text}</blockquote>
      <div className="actions">
        <Act sign="save" type="submit" onClick={copy(text, 'Запрошення скопійовано.')}>Скопіювати запрошення</Act>
        <Act sign="save" onClick={copy(link, 'Посилання скопійовано.')}>Лише посилання</Act>
        <Act sign="cancel" className="quiet" onClick={done}>Готово</Act>
      </div>
      <p role="status">{said}</p>
    </div>
  )
}
