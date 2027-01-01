import { inChurch, vows, type Happening } from './chapters.ts'
import { plain } from './search.ts'

/** Something that can be told of a life. Without a title of its own, the kind says it all. */
export interface Occasion {
  label: string
  kind: string
  family_id: string | null
  title?: string
  /** An event the list does not have. Its name is written in the form. */
  own?: true
  /** Other words people look for it by. */
  also?: string
}
const event = (label: string, also: string): Occasion => ({ label, also, kind: 'EVEN', family_id: null, title: label })
const way = [
  event('Навчання', 'школа гімназія училище технікум інститут університет студент освіта'),
  event('Робота', 'праця посада фах завод колгосп майстер'),
  event('Робота за кордоном', 'заробітки закордон Америка Канада Німеччина Польща'),
  event('Купівля землі', 'поле ґрунт город наділ ділянка господарство'),
  event('Новий дім', 'хата будинок будова квартира'),
  event('Переїзд', 'переселення місто село'),
  event('Еміграція', 'виїзд закордон Америка Канада'),
  event('Нагорода', 'медаль орден грамота відзнака'),
  event('Вихід на пенсію', 'пенсіонер'),
]
const trials = [
  event('Служба у війську', 'армія солдат призов'),
  event('Участь у війні', 'фронт бій солдат УПА'),
  event('Полон', 'табір війна'),
  event('Примусова праця', 'остарбайтер робота Німеччина війна табір'),
  event('Розкуркулення', 'куркуль колгосп колективізація майно земля'),
  event('Голод', 'Голодомор'),
  event('Арешт', 'вʼязниця тюрма табір суд'),
  event('Вивезення', 'депортація виселення Сибір заслання Вісла'),
  event('Хвороба', 'лікарня поранення операція тиф'),
]
const once = (kind: string, label: string, also: string): Occasion => ({ kind, label, also, family_id: null })

type Told = Pick<Happening, 'kind' | 'family_id'> & Partial<Happening>
interface Couple {
  family_id: string
  partner?: string | undefined
}
/** A couple signs once and is wed in church once. Whichever is told already is not asked for again. */
function wedding(events: Told[], { family_id, partner }: Couple): Occasion[] {
  const told = events.filter((one) => one.kind === 'MARR' && one.family_id === family_id)
  const named = (name: string) => (partner ? `${name}: ${partner}` : name)
  return [
    ...(told.every(inChurch) ? [{ kind: 'MARR', family_id, label: named('Шлюб'), also: 'весілля одруження розпис загс' }] : []),
    ...(told.some(inChurch) ? [] : [{ kind: 'MARR', family_id, label: named(vows), title: vows, also: 'весілля церква шлюб' }]),
  ]
}
/** What can still be told, by parts of a life. A person is born and dies only once. */
export function occasions(events: Told[], weddings: Couple[]) {
  const told = new Set(events.map(({ kind, family_id }) => kind + (family_id ?? '')))
  const left = (all: Occasion[]) => all.filter(({ kind, family_id }) => kind === 'EVEN' || !told.has(kind + (family_id ?? '')))
  const wed = weddings.flatMap((couple) => wedding(events, couple))
  return [
    {
      name: 'Початок',
      all: left([
        ...[once('BIRT', 'Народження', 'пологи'), once('CHR', 'Хрещення', 'хрестини церква')],
        event('Перше причастя', 'церква сповідь миропомазання конфірмація'),
      ]),
    },
    { name: 'Родина', all: [...wed, event('Розлучення', 'розвід')] },
    { name: 'Дорога життя', all: way },
    { name: 'Випробування', all: trials },
    { name: 'Прощання', all: left([once('DEAT', 'Смерть', 'загибель помер померла'), once('BURI', 'Поховання', 'похорон цвинтар могила')]) },
  ].filter(({ all }) => all.length)
}
export type Part = ReturnType<typeof occasions>[number]
/** Every typed word begins some word of the event, or of what people call it. */
export function sought(parts: Part[], term: string) {
  const words = plain(term).split(/\s+/).filter(Boolean)
  const fits = ({ label, also = '' }: Occasion) => {
    const known = plain(`${label} ${also}`).split(/[\s:-]+/)
    return words.every((word) => known.some((one) => one.startsWith(word)))
  }
  return parts.map(({ name, all }) => ({ name, all: all.filter(fits) })).filter(({ all }) => all.length)
}
const labels = (parts: Part[]) => parts.flatMap(({ all }) => all.map(({ label }) => label))
/** What is looked for and stands on the page already, so the list has it no more. */
export function recorded(all: Part[], left: Part[], term: string) {
  const still = new Set(labels(left))
  return term.trim() ? labels(sought(all, term)).filter((label) => !still.has(label)) : []
}
/** A name of the family's own, unless the list already has this very one. */
export function ownName(parts: Part[], term: string) {
  const name = term.replace(/\s+/g, ' ').trim()
  return labels(parts).some((label) => plain(label) === plain(name)) ? '' : name
}
/** Any other event. Words typed in the search become its name, which is still open for change. */
export const other = (title = ''): Occasion => ({
  ...{ label: 'Інша подія', kind: 'EVEN', family_id: null, own: true },
  ...(title && { title }),
})
