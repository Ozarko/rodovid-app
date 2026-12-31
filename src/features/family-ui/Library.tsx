import { useMember } from './member'
import { Admin } from './Manage'

export function Research() {
  const { role } = useMember()
  return (
    <>
      <h1>Дослідження</h1>
      <p>ШІ недоступний. Провайдера не підключено.</p>
      {role === 'admin' && <Admin research />}
    </>
  )
}
export function Access() {
  return <p>Доступ підтверджено · {useMember().role}</p>
}
