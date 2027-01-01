/** What went on in Galicia that very year, retold from one encyclopedia. It is background, not a fact about the family. */
const source = {
  name: 'Енциклопедія українознавства',
  url: 'https://www.encyclopediaofukraine.com/pages%5CG%5CA%5CGalicia.htm',
}
const facts = new Map<number, string>([
  [1772, '1772 року Галичина відійшла до Австрії.'],
  [1782, '1782 року в Галичині скасували особисту залежність селян, але панщина лишилася.'],
  [1848, 'У квітні 1848 року в Галичині оголосили про скасування панщини.'],
  [1861, '1861 року краї Австрії отримали власні сейми, Галичина теж.'],
  [1873, '1873 року у Львові заснували Літературне товариство імені Шевченка.'],
  [1890, '1890 року постала перша українська партія, радикальна.'],
  [1907, '1907 року всі чоловіки отримали виборче право.'],
  [1914, 'Восени 1914 року більшу частину Галичини зайняла російська армія.'],
  [1915, '1915 року в Галичину повернулися австрійські війська.'],
  [1918, '1 листопада 1918 року українці взяли владу у Львові.'],
  [1919, '22 січня 1919 року в Києві проголосили злуку ЗУНР з УНР.'],
  [1923, 'У березні 1923 року Галичину визнали частиною Польщі.'],
  [1930, 'Восени 1930 року польська влада провела в Галичині «пацифікацію».'],
  [1939, 'У вересні 1939 року Галичину зайняла Червона армія. 4 грудня її поділили на чотири області.'],
  [1941, 'Від серпня 1941 року Галичина була округом німецького Генерал-губернаторства.'],
  [1943, 'У червні 1943 року в Галичині УПА почала партизанську боротьбу.'],
  [1944, '1944 року в Галичину повернулася радянська влада.'],
  [1946, '1946 року на соборі у Львові, який влаштувала радянська влада, скасували Берестейську унію.'],
  [1962, '1962 року Станіславську область перейменували на Івано-Франківську.'],
])
/** Galicia is told of only where the record names a place in it. */
const galician = /^Україна, (?!Запоріжжя)/
/** A story of a place, as the archive keeps it. */
export interface Story {
  places: string[]
  from_year: number
  to_year: number
  scope: string
  story: string
  source_name: string
  source_url: string
}
export interface Note {
  title: string
  text: string
  source: { name: string; url: string }
}
/** The nearer to the place, the sooner it is told. */
const near = ['village', 'district', 'region']
const titles = ['Того року тут', 'Того року поруч', 'Того року в краї']
const noteOf = ({ scope, story, source_name, source_url }: Story): Note => ({
  title: titles[near.indexOf(scope)] ?? 'Того року',
  text: story,
  source: { name: source_name, url: source_url },
})
interface Moment {
  key: string
  year: string | undefined
  /** The place exactly as the record writes it. */
  place: string | null | undefined
}
/** A note belongs to the year of the event. A year that nothing is known of, or that is only near, stays silent.
    One year has one note, and no story is told twice. */
export function notesFor(moments: Moment[], stories: Story[]) {
  // A story that lasts longer than two years says nothing about one of them.
  const short = stories.filter((one) => one.to_year - one.from_year <= 1)
  const sorted = short.sort((a, b) => near.indexOf(a.scope) - near.indexOf(b.scope))
  const told = new Set<string | number>()
  const notes = new Map<string, Note>()
  for (const { key, year, place } of moments) {
    const when = Number(year)
    if (!place || told.has(when)) continue
    const here = sorted.find(
      (one) => one.from_year <= when && when <= one.to_year && one.places.includes(place) && !told.has(one.story),
    )
    const fact = galician.test(place) ? facts.get(when) : undefined
    const note = here ? noteOf(here) : fact && { title: 'Того року в Галичині', text: fact, source }
    if (!note) continue
    told.add(when).add(note.text)
    notes.set(key, note)
  }
  return notes
}
