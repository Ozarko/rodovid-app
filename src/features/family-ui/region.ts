/** What went on in Galicia at the time, retold from one encyclopedia. It is background, not a fact about the family. */
interface Era {
  from: number
  to: number
  text: string
}
export const source = {
  name: 'Енциклопедія українознавства',
  url: 'https://www.encyclopediaofukraine.com/pages%5CG%5CA%5CGalicia.htm',
}
const eras: Era[] = [
  {
    from: 1772,
    to: 1847,
    text: 'Від 1772 року Галичина належала Австрії. 1782 року особисту залежність селян скасували, але панщина лишилася.',
  },
  {
    from: 1848,
    to: 1866,
    text: 'У квітні 1848 року в Галичині оголосили про скасування панщини. 1861 року краї Австрії отримали власні сейми.',
  },
  {
    from: 1867,
    to: 1889,
    text: '1873 року у Львові заснували Літературне товариство імені Шевченка. У 1880-х почалася масова еміграція.',
  },
  {
    from: 1890,
    to: 1913,
    text: '1890 року постала перша українська партія, радикальна. 1907 року всі чоловіки отримали виборче право.',
  },
  {
    from: 1914,
    to: 1917,
    text: 'Восени 1914 року більшу частину Галичини зайняла російська армія. Навесні 1915 року повернулися австрійські війська.',
  },
  {
    from: 1918,
    to: 1919,
    text: '1 листопада 1918 року українці взяли владу у Львові. 22 січня 1919 року в Києві проголосили злуку з УНР.',
  },
  {
    from: 1920,
    to: 1922,
    text: 'Долю Галичини ще не вирішили остаточно: частиною Польщі її визнали лише в березні 1923 року.',
  },
  {
    from: 1923,
    to: 1938,
    text: 'У березні 1923 року Галичину визнали частиною Польщі. Восени 1930 року польська влада провела тут «пацифікацію».',
  },
  {
    from: 1939,
    to: 1940,
    text: 'У вересні 1939 року Галичину зайняла Червона армія. 4 грудня її поділили на чотири області.',
  },
  {
    from: 1941,
    to: 1943,
    text: 'Від серпня 1941 року Галичина була округом німецького Генерал-губернаторства. У червні 1943 року УПА почала партизанську боротьбу.',
  },
  {
    from: 1944,
    to: 1953,
    text: 'Восени 1944 року повернулася радянська влада. 1946 року на соборі у Львові, який вона влаштувала, скасували Берестейську унію.',
  },
  { from: 1954, to: 1990, text: '1962 року Станіславську область перейменували на Івано-Франківську.' },
]
const abroad = /^(Польща|США|Росія|Канада|Німеччина)/
/** One note for each time the life passes through. Years without a checked source stay silent. */
export function notesFor(chapters: { key: string; year: string | undefined; place: string | undefined }[]) {
  const told = new Set<Era>()
  const notes = new Map<string, string>()
  for (const { key, year, place } of chapters) {
    const at = Number(/\d{4}/.exec(year ?? '')?.[0])
    const era = eras.find(({ from, to }) => at >= from && at <= to)
    if (!era || told.has(era) || abroad.test(place ?? '')) continue
    told.add(era)
    notes.set(key, era.text)
  }
  return notes
}
