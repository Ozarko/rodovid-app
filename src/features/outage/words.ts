import type { Reason, Trouble } from './trouble.ts'

interface Words {
  title: string
  text: string
  /** Beside what has already been read. */
  short: string
  /** Beside what could not be saved. */
  unsaved: string
}
const later = 'Зараз не зберегти: архів не працює. Спробуйте, коли він відкриється.'
export const words: Record<Trouble, Words> = {
  offline: {
    title: 'Немає інтернету',
    text: 'Архів відкриється сам, щойно з’явиться зв’язок.',
    short: 'Немає інтернету. Видно лише те, що вже відкрилося.',
    unsaved: 'Немає інтернету, тому не збережено. Спробуйте, коли він з’явиться.',
  },
  limit: {
    title: 'Архів тимчасово зачинено',
    text: 'Сервер призупинив його. Записи й світлини цілі. Напишіть тому, хто веде архів.',
    short: 'Архів тимчасово зачинено. Видно лише те, що вже відкрилося.',
    unsaved: later,
  },
  asleep: {
    title: 'Архів заснув',
    text: 'Так буває, коли його довго не відкривають. Записи й світлини цілі. Напишіть тому, хто веде архів, щоб його розбудили.',
    short: 'Архів заснув. Видно лише те, що вже відкрилося.',
    unsaved: later,
  },
  silent: {
    title: 'Архів не відповідає',
    text: 'Якщо інші сайти теж не відкриваються, перевірте інтернет. Якщо відкриваються, зачекайте: сторінка спробує ще раз сама.',
    short: 'Архів не відповідає. Видно лише те, що вже відкрилося.',
    unsaved: later,
  },
  readonly: {
    title: 'Архів можна лише читати',
    text: 'Переглядати можна все, а зберегти поки не вийде.',
    short: 'Архів поки можна лише читати.',
    unsaved: 'Не збережено: архів поки можна лише читати. Спробуйте пізніше.',
  },
  stale: {
    title: 'Оновіть сторінку',
    text: 'Частина сайту не завантажилася. Найімовірніше, він щойно оновився, а у вас відкрита попередня версія.',
    short: 'Сайт, схоже, оновився. Щоб усе працювало, оновіть сторінку.',
    unsaved: 'Не збережено. Скопіюйте написане й оновіть сторінку.',
  },
  expired: {
    title: 'Сеанс завершився',
    text: 'Увійдіть ще раз, і архів відкриється.',
    short: 'Сеанс завершився. Увійдіть ще раз.',
    unsaved: 'Не збережено: сеанс завершився. Скопіюйте написане й увійдіть ще раз.',
  },
  unknown: {
    title: 'Щось пішло не так',
    text: 'Спробуйте ще раз. Якщо не допоможе, напишіть тому, хто веде архів.',
    short: 'Щось пішло не так. Спробуйте ще раз.',
    unsaved: 'Не вдалося зберегти. Спробуйте ще раз.',
  },
}

const dashboard = 'https://supabase.com/dashboard'
export const places = {
  usage: `${dashboard}/org/_/usage`,
  billing: `${dashboard}/org/_/billing`,
  project: `${dashboard}/project/_`,
  disk: `${dashboard}/project/_/database/settings`,
}
export interface Hint {
  text: string
  href: string
  label: string
}
const spentOn: Record<Exclude<Reason, 'payment'>, string> = {
  egress: 'перевищено межу трафіку',
  files: 'перевищено межу для файлів',
  database: 'перевищено межу для бази',
}
function limitHint(reason: Reason | undefined): Hint {
  if (reason === 'payment')
    return { text: 'у Supabase є неоплачений рахунок.', href: places.billing, label: 'Відкрити рахунки' }
  return {
    text: `у Supabase ${reason ? spentOn[reason] : 'перевищено межу плану'}. Сайт відкриється з новим циклом оплати або одразу після переходу на план Pro.`,
    href: places.usage,
    label: 'Відкрити використання',
  }
}
const hints: Partial<Record<Trouble, Hint>> = {
  asleep: {
    text: 'відкрийте проєкт у Supabase і натисніть Resume project.',
    href: places.project,
    label: 'Відкрити проєкт',
  },
  silent: {
    text: 'перевірте в Supabase, чи проєкт не спить і чи не вичерпано межу.',
    href: places.project,
    label: 'Відкрити проєкт',
  },
  readonly: {
    text: 'найімовірніше, диск бази в Supabase майже повний.',
    href: places.disk,
    label: 'Відкрити диск',
  },
}
/** What the one who keeps the archive can do about it. */
export const hintOf = (trouble: Trouble, reason?: Reason) => (trouble === 'limit' ? limitHint(reason) : hints[trouble])
/** Said plainly to the administrator, and carefully while nobody knows who is reading. */
export const addressed = ({ text }: Hint, known: boolean) =>
  known ? text.charAt(0).toUpperCase() + text.slice(1) : `Якщо ви ведете архів: ${text}`
