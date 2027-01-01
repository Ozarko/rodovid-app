import type { Happening } from './chapters'
import { plain } from './search.ts'

/** Something that can be told of a life. Without a title of its own, the kind says it all. */
export interface Occasion {
  label: string
  kind: string
  family_id: string | null
  title?: string
  /** What is worth telling in the details. */
  hint?: string
  /** Other words people look for it by. */
  also?: string
}
const event = (label: string, also: string, hint?: string): Occasion => ({
  ...{ label, also, kind: 'EVEN', family_id: null, title: label },
  ...(hint && { hint }),
})
const way = [
  event('Навчання', 'школа гімназія училище технікум інститут університет студент освіта', 'Де й чого вчилися, що закінчили.'),
  event('Робота', 'праця посада фах завод колгосп майстер', 'Ким працювали і де саме.'),
  event('Новий дім', 'хата будинок будова квартира', 'Хто будував або як дістався, яким був.'),
  event('Переїзд', 'переселення місто село', 'Звідки, куди й чому.'),
  event('Еміграція', 'виїзд закордон Америка Канада', 'Звідки, куди й чому.'),
  event('Нагорода', 'медаль орден грамота відзнака', 'Яка і за що.'),
  event('Вихід на пенсію', 'пенсіонер'),
]
const trials = [
  event('Служба у війську', 'армія солдат призов', 'Яке військо, частина і звання.'),
  event('Участь у війні', 'фронт бій солдат УПА', 'Де воювали і як повернулися.'),
  event('Полон', 'табір війна', 'Де і як довго.'),
  event('Арешт', 'вʼязниця тюрма табір суд', 'За що і де тримали.'),
  event('Вивезення', 'депортація виселення Сибір заслання Вісла', 'Звідки, куди й чи повернулися.'),
]
const once = (kind: string, label: string, also: string): Occasion => ({ kind, label, also, family_id: null })

/** What can still be told, by parts of a life. A person is born and dies only once, and a couple weds once. */
export function occasions(events: Pick<Happening, 'kind' | 'family_id'>[], weddings: { family_id: string; partner?: string | undefined }[]) {
  const told = new Set(events.map(({ kind, family_id }) => kind + (family_id ?? '')))
  const left = (all: Occasion[]) => all.filter(({ kind, family_id }) => kind === 'EVEN' || !told.has(kind + (family_id ?? '')))
  const wed = weddings.map(({ family_id, partner }) => ({
    ...{ kind: 'MARR', family_id, also: 'весілля вінчання одруження' },
    label: partner ? `Шлюб: ${partner}` : 'Шлюб',
  }))
  return [
    { name: 'Початок', all: left([once('BIRT', 'Народження', 'пологи'), once('CHR', 'Хрещення', 'хрестини церква')]) },
    { name: 'Родина', all: [...left(wed), event('Розлучення', 'розвід')] },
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
/** A name of the family's own, unless the list already has this very one. */
export function ownName(parts: Part[], term: string): Occasion | undefined {
  const title = term.replace(/\s+/g, ' ').trim()
  if (!title || parts.some(({ all }) => all.some(({ label }) => plain(label) === plain(title)))) return undefined
  return { label: title, title, kind: 'EVEN', family_id: null }
}
