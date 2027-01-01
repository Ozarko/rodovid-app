import { useMemo } from 'react'
import { count } from '../family-ui/books'
import { onDay } from '../family-ui/Request'
import { Unread } from '../outage/Failed'
import { places } from '../outage/words'
import { endsSoon, roomsOf, verdict, type Room as RoomOf } from './growth'
import { inNumbers, isTight, limits, sizeOf, spaceInWords, type Overview } from './limits'
import { useOverview } from './members'
import './admin.css'

/** A thread as long as the room that is taken. */
function Room({ space }: { space: RoomOf }) {
  const share = Math.min(1, space.used / space.limit)
  return (
    <div className="room" data-tight={isTight(space) || undefined}>
      <p>{spaceInWords(space)}</p>
      <div aria-hidden className="taken">
        <span style={{ width: `${String(share * 100)}%` }} />
      </div>
      <p className="fine">{space.pace}</p>
      {(isTight(space) || endsSoon(space)) && <p className="fine">{advice[space.key]}</p>}
    </div>
  )
}
const advice = {
  files: 'Найпростіше: завантажувати менші скани. Інакше потрібен план Pro.',
  database: 'Базу займають записи, а не світлини, тож прибирати тут майже нічого. Знадобиться план Pro.',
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
function People({ accounts, members, without_access, signed_in_this_month, signed_in_30_days }: Overview) {
  return (
    <section data-divide>
      <h2>Акаунти</h2>
      <p>
        Зареєстровано {count(accounts, ['акаунт', 'акаунти', 'акаунтів'])}: {inNumbers(members)} з доступом до архіву,{' '}
        {inNumbers(without_access)} без доступу.
      </p>
      {without_access > 0 && <p className="fine">Без доступу ті, хто ще не підтвердив запрошення, і ті, у кого доступ забрано.</p>}
      <p>
        {signed_in_30_days === undefined
          ? `З початку календарного місяця входили приблизно ${inNumbers(signed_in_this_month)}.`
          : `За останні 30 днів входили приблизно ${inNumbers(signed_in_30_days)}.`}
      </p>
    </section>
  )
}
const unseen = [
  ['Трафік', `${sizeOf(limits.traffic)} і ще ${sizeOf(limits.cachedTraffic)} кешованого. Його витрачає кожен перегляд, найбільше світлини.`],
  ['Виклики функцій', `${inNumbers(limits.functionCalls)}. Це запрошення й листи.`],
  ['Активні люди', `${inNumbers(limits.activeInMonth)}.`],
  ['Журнали сервера', `${sizeOf(limits.logs)}. Вони ростуть разом із відвідуванням.`],
]
function Elsewhere() {
  return (
    <section data-divide>
      <h2>Що видно лише в Supabase</h2>
      <dl>
        {unseen.map(([name, words]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{words}</dd>
          </div>
        ))}
      </dl>
      <p>
        Ці межі діють на один цикл оплати, а не на календарний місяць. Скільки вже витрачено, показує сторінка використання: там усі
        проєкти разом.
      </p>
      <p>
        <a href={places.usage} target="_blank" rel="noreferrer">
          Відкрити використання в Supabase
        </a>
      </p>
    </section>
  )
}
/** What the documentation of Supabase promises, and nothing more. */
function Beyond() {
  return (
    <section data-divide>
      <h2>Якщо межу вичерпано</h2>
      <p>
        Сайт зупиняється не одразу. Спершу Supabase надсилає лист і дає пільговий час, але скільки саме, не каже. Якщо нічого не
        змінити, сайт перестає відкриватися. Записи й світлини лишаються цілі.
      </p>
      <p>
        Відкриється він сам із новим циклом оплати або одразу після переходу на план Pro. Якщо невдовзі перевищити межу знову,
        другого пільгового часу не буде.
      </p>
      <p>
        Для файлів і бази рахується середнє за цикл в усіх проєктах разом, тому прибрати зайве останнього дня замало.
      </p>
      <p>
        Окремий випадок: диск бази на 2 ГБ. Коли він заповниться на 95 %, архів можна буде лише читати.
      </p>
      <p>
        Ще проєкт засинає, коли ним майже не користуються 7 днів. Приблизно за тиждень до того приходить лист. Розбудити його можна
        протягом року кнопкою Resume project.
      </p>
      <p>
        <a href={places.project} target="_blank" rel="noreferrer">
          Відкрити проєкт у Supabase
        </a>
      </p>
      <p>Автоматичних копій на безплатному плані немає, тож копію архіву варто робити самим.</p>
    </section>
  )
}
/** Whether it fits, before any number. */
function Fits({ overview, rooms }: { overview: Overview; rooms: RoomOf[] }) {
  return (
    <>
      <p className="verdict">{verdict(rooms, overview.read_only)}</p>
      <p>Трафік звідси не видно, його варто перевіряти окремо: про це нижче.</p>
      {rooms.map((space) => (
        <Room key={space.key} space={space} />
      ))}
      {!overview.database_days && (
        <p className="fine">Supabase рахує базу разом зі службовими, тож насправді вона трохи більша. Точне число буде після оновлення бази.</p>
      )}
      <Files {...overview} />
    </>
  )
}
/** How much room there is, and how much of it is taken. */
export function Storage() {
  const { data, isError } = useOverview()
  const rooms = useMemo(() => data && roomsOf(data, new Date()), [data])
  return (
    <div className="storage">
      <section data-divide>
        <h2>Чи вкладаюся в безплатний план</h2>
        {data === undefined && <Unread failed={isError} />}
        {data === null && <p>Скільки місця зайнято, стане видно після оновлення бази.</p>}
        {data && rooms && <Fits overview={data} rooms={rooms} />}
        <p className="fine">
          За <a href={limits.source} target="_blank" rel="noreferrer">безплатним планом</a>, звірено{' '}
          {onDay(`${limits.checkedOn}T12:00`).replace(/\s*р\.$/, '')}. Один файл може мати до {sizeOf(limits.oneFile)}.
        </p>
      </section>
      <Elsewhere />
      <Beyond />
      {data && <People {...data} />}
    </div>
  )
}
