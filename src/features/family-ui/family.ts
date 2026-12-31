import { z } from 'zod'
import { hierarchy, tree, pointRadial } from 'd3'
const record = z.object({
  id: z.number().int().positive(),
  name: z.string().min(2),
  born: z.number().int(),
  died: z.number().nullable(),
  place: z.string(),
  parents: z.array(z.number().int()).max(2),
  story: z.string(),
  memory: z.string(),
  event: z.string(),
  source: z.string(),
  context: z.string(),
})
export type Person = z.infer<typeof record>
const names =
  'Соломія Марко Олена Лев Ганна Остап Марія Данило Леся Мирон Зоряна Петро Дарина Семен Ірина Павло Софія Тарас Катерина Яків Меланія Антон Надія Лук’ян Віра Іван Орися Назар Лідія Роман Ольга'.split(
    ' ',
  )
const surnames = 'Верес Лісна Терен Макар Клен Липа Рута Сад Гай Сова Чайка Коваль Сніг Дуб Явір Гора'.split(' ')
const details =
  'мапу старих криниць|компас із гравіюванням|сушені волошки|лічильник дощу|лист у пляшці|дерев’яного птаха|атлас рослин|щоденник походів|насіння айви|креслення колеса|книгу колядок|ліхтар|альбом квітів|набір різців|читанку|дорожній годинник|рецепт варення|модель порома|листівку зі школи|зошит із прогнозами|білу стрічку|вирізьблену ложку|гербарій|схему перевалу|тканий рушник|печатку майстерні|дитячий буквар|срібний свисток|малюнок саду|соснову скриньку|літопис читальні'.split(
    '|',
  )
const chapters = [
  [
    'У старій палітурні на березі заснувала майстерню родинної книги. Збирає голоси мешканців долини й малює карти зниклих садів.',
    'На кожній мапі залишаю місце для дерева, якого вже немає.',
    'Перша виставка усних історій',
    'Після відкриття мосту села долини започаткували спільний ярмарок книги.',
    'Каталог виставки',
  ],
  [
    'Відновив водяний млин. З дубових обрізків вирізав маленькі човни для дітей із сусідніх дворів.',
    'Вода першою підказувала, що колесо збилося з ритму.',
    'Запуск нового колеса',
    'Кооператив викупив занедбані млини долини.',
    'Журнал млинарів',
  ],
  [
    'Навчила дітей читати в пересувній бібліотеці. На полях улюблених книжок олівцем позначала назви місцевих трав.',
    'До дальнього хутора книжки їхали на санях.',
    'Перший зимовий маршрут',
    'У долині відкрили мережу сільських читалень.',
    'Маршрутний лист',
  ],
  [
    'Проклав стежку через перевал і роками вів щоденник погоди. У записах збереглися замальовки пташиних гнізд.',
    'На перевалі сніг пахне хвоєю.',
    'Перший запис про перевал',
    'Громада почала укладати атлас гірських доріг.',
    'Польовий зошит',
  ],
  [
    'Заклала розсадник білих груш. Обмінювала саджанці на місцеві пісні й записувала їх у рахункову книгу.',
    'Кожній груші давали ім’я за першою піснею весни.',
    'Закладення саду',
    'Після великої повені сади перенесли з берегів на схили.',
    'Книга садівництва',
  ],
] as const
export function fixture(count = 31) {
  return record.array().parse(
    Array.from({ length: count }, (_, i) => {
      const id = i + 1,
        g = Math.floor(Math.log2(id)),
        born = 1998 - g * 28 - (id % 5)
      const [story, memory, event, context, source] = chapters[i === 0 ? 0 : id % 2 === 0 ? (id % 4 === 0 ? 3 : 1) : id % 4 === 3 ? 2 : 4]
      return {
        id,
        name: [names[i % 31], surnames[Math.floor(id / 2) % 16]].join(' '),
        born,
        died: g >= 3 ? born + 68 + (i % 12) : null,
        place: ['Вербове', 'Білі Луки', 'Мідний Брід', 'Яблуневий Яр'][i % 4],
        parents: [2 * id, 2 * id + 1].filter((p) => p <= count),
        story: story + ' У родині зберегли ' + (details[i % 31] ?? 'лист') + '.',
        memory,
        event,
        context,
        source: source + ' · арк. ' + String(id),
      }
    }),
  )
}
export const people = fixture()
export function person(id: number) {
  const p = people.find((item) => item.id === id)
  if (!p) throw new Error('Особа відсутня')
  return p
}
export function dates(p: Person) {
  return [p.born, p.died ?? 'нині'].join(' — ')
}
export function relatives(p: Person) {
  return people.filter((x) => p.parents.includes(x.id) || x.parents.includes(p.id))
}
export function branch(p: Person, mode: string): Person[] {
  if (mode === 'Усі') return people
  const next = mode === 'Предки' ? p.parents.map(person) : people.filter((x) => x.parents.includes(p.id))
  return [p, ...next.flatMap((x) => branch(x, mode))]
}
export function layout(data: Person[]) {
  const index = new Map(data.map((p) => [p.id, p]))
  const root = hierarchy(data[0] ?? person(1), (p) => p.parents.flatMap((id) => index.get(id) ?? []))
  const radial = tree<Person>()
    .size([Math.PI * 2, root.height * 118])
    .separation(() => 1)(root)
  return radial.descendants().map((n) => {
    const [x, y] = pointRadial(n.x, n.y)
    return { p: n.data, x, y, angle: n.x, r: n.y }
  })
}
export const nodes = layout(people)
export function search(list: Person[], q: string) {
  return list.filter((p) => [p.name, p.place, p.source, p.born].join(' ').toLowerCase().includes(q.toLowerCase().trim()))
}
export function propose(items: string[], value: string) {
  const clean = value.trim()
  return clean && !items.includes(clean) ? [...items, clean] : items
}
