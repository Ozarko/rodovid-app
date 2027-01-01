import { useMember } from './member'
import { ResearchPanel } from '../research/research-panel'

export function Research() {
  const { role } = useMember()
  return (
    <>
      <h1>Дослідження</h1>
      <p>ШІ недоступний. Провайдера не підключено.</p>
      {role === 'admin' && <ResearchPanel />}
    </>
  )
}
export function Access() {
  return <p>Доступ підтверджено · {useMember().role}</p>
}
