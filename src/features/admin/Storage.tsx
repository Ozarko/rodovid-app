import { count } from '../family-ui/books'
import { onDay } from '../family-ui/Request'
import { inNumbers, isTight, limits, sizeOf, spaceInWords, spacesOf, usagePage, type Overview, type Space } from './limits'
import { useOverview } from './members'
import './admin.css'

/** A thread as long as the room that is taken. */
function Room({ space }: { space: Space }) {
  const share = Math.min(1, space.used / space.limit)
  return (
    <div className="room" data-tight={isTight(space) || undefined}>
      <p>{spaceInWords(space)}</p>
      <div aria-hidden className="taken">
        <span style={{ width: `${String(share * 100)}%` }} />
      </div>
      {isTight(space) && <p className="fine">Лишилося мало. Час подумати про платний план Supabase або про менші скани.</p>}
    </div>
  )
}
function Files({ buckets }: Overview) {
  const sum = (part: 'files' | 'unsized') => buckets.reduce((all, one) => all + one[part], 0)
  const unsized = sum('unsized')
  return (
    <p className="fine">
      {count(sum('files'), ['файл', 'файли', 'файлів'])} в архіві.
      {unsized > 0 && ` Розмір ${count(unsized, ['файлу', 'файлів', 'файлів'])} невідомий, тож насправді зайнято трохи більше.`}
    </p>
  )
}
function People({ accounts, members, without_access, signed_in_this_month }: Overview) {
  return (
    <section data-divide>
      <h2>Акаунти</h2>
      <p>
        Зареєстровано {count(accounts, ['акаунт', 'акаунти', 'акаунтів'])}: {inNumbers(members)} з доступом до архіву,{' '}
        {inNumbers(without_access)} без доступу.
      </p>
      {without_access > 0 && <p className="fine">Без доступу ті, хто ще не підтвердив запрошення, і ті, у кого доступ забрано.</p>}
      <p>
        З початку місяця входили приблизно {inNumbers(signed_in_this_month)}. План дозволяє{' '}
        {inNumbers(limits.activeInMonth)} активних за місяць.
      </p>
    </section>
  )
}
function Elsewhere() {
  return (
    <section data-divide>
      <h2>Чого звідси не видно</h2>
      <p>
        На місяць є {sizeOf(limits.traffic)} трафіку, ще {sizeOf(limits.cachedTraffic)} кешованого, і{' '}
        {inNumbers(limits.functionCalls)} викликів функцій. Скільки витрачено й скільки людей справді активні, це видно лише в
        Supabase.
      </p>
      <p>
        <a href={usagePage} target="_blank" rel="noreferrer">
          Відкрити використання в Supabase
        </a>
      </p>
      <p>Проєкт засинає після 7 днів, коли ним майже не користуються, і будять його в Supabase.</p>
      <p>Автоматичних копій на безплатному плані немає, тож копію архіву варто робити самим.</p>
    </section>
  )
}
/** How much room there is, and how much of it is taken. */
export function Storage() {
  const { data, isPending, isError } = useOverview()
  return (
    <div className="storage">
      <section data-divide>
        <h2>Місце</h2>
        {isPending && <p role="status">Завантаження…</p>}
        {isError && <p role="alert">Не вдалося дізнатися, скільки місця зайнято. Оновіть сторінку.</p>}
        {data === null && <p>Скільки місця зайнято, стане видно після оновлення бази.</p>}
        {data && spacesOf(data).map((space) => <Room key={space.key} space={space} />)}
        {data && <Files {...data} />}
        <p className="fine">
          За <a href={limits.source} target="_blank" rel="noreferrer">безплатним планом</a>, звірено{' '}
          {onDay(`${limits.checkedOn}T12:00`).replace(/\s*р\.$/, '')}. Один файл може мати до {sizeOf(limits.oneFile)}.
        </p>
      </section>
      {data && <People {...data} />}
      <Elsewhere />
    </div>
  )
}
