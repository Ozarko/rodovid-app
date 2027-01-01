import assert from 'node:assert/strict'
import test from 'node:test'
import { homesIn, landOf, openMap, settledAt, trustIn, villageName, type Point, type Rows } from '../src/features/family-ui/villages.ts'

const point = (id: string, more: Partial<Point> = {}): Point => ({
  ...{ id, village: 'Зразківці', title: id, kind: 'церква', house: null, latitude: null, longitude: null },
  ...{ precision_kind: 'unknown', radius_m: null, years: '', about: '', source: '', proof: 'document', links: [], note: '' },
  ...more,
})
const dweller = (point_id: string, person_id: string, doing: string) => ({
  ...{ point_id, person_id, years: '', doings: [doing], certainty: 'proven' },
})
const rows = (): Rows => ({
  maps: [
    {
      ...{ id: 'a', title: 'Зразківці', old_title: null, old_path: null, now_path: 'maps/a-now.webp', width: 2, height: 1 },
      ...{ marks: ['church', null, 'far', 'closed'], credit: 'a', overview: null },
    },
    {
      ...{ id: 'all', title: 'Усе', old_title: null, old_path: null, now_path: 'maps/all.webp', width: 2, height: 1 },
      ...{ marks: [], credit: 'a', overview: 1 },
    },
  ],
  villages: [
    { name: 'Зразківці', places: ['Україна, с.Зразківці'], title: null, map_id: 'a' },
    { name: 'Сусіднє', places: ['Україна, с.Сусіднє'], title: null, map_id: null },
    { name: 'Закрите', places: [], title: null, map_id: null },
  ],
  points: [
    point('church'),
    point('whole', { kind: 'село' }),
    point('yard', { kind: 'куток' }),
    point('house-12', { house: 12 }),
    point('house-2', { house: 2 }),
    point('far', { village: 'Сусіднє' }),
  ],
  people: [
    dweller('house-2', 'one', 'жили'),
    dweller('house-12', 'one', 'згадка в примітці'),
    dweller('church', 'one', 'поховано'),
    dweller('closed', 'two', 'жили'),
  ],
})

void test('a village is parted into what the map shows, what it does not, and houses by number', () => {
  const land = landOf(rows())
  const village = land.settlements.get('Зразківці')
  assert.deepEqual(
    village?.marked.map(({ mark, spot }) => [mark, spot.id]),
    [
      [1, 'church'],
      [3, 'far'],
    ],
  )
  assert.deepEqual(village.whole.map(({ id }) => id), ['whole'])
  assert.deepEqual(village.others.map(({ id }) => id), ['yard'])
  assert.deepEqual(village.houses.map(({ house }) => house), [2, 12])
  assert.deepEqual(land.overview.map(({ id }) => id), ['all'])
})
void test('a village with nothing to read is not offered', () => {
  assert.equal(landOf(rows()).settlements.has('Закрите'), false)
})
void test('an event finds its village by the whole place', () => {
  const land = landOf(rows())
  assert.equal(settledAt(land, 'Україна, с.Зразківці')?.name, 'Зразківці')
  assert.equal(settledAt(land, 'Польща, с.Зразківці'), undefined)
  assert.equal(settledAt(land, null), undefined)
})
void test('only where somebody was at home counts as their home', () => {
  const land = landOf(rows())
  const village = land.settlements.get('Зразківці')
  assert.ok(village)
  assert.deepEqual(homesIn(land, village, 'one').map(({ id }) => id), ['house-2'])
  assert.equal(villageName(village), 'с. Зразківці')
})
void test('a point says how far to trust it, and never pretends to be exact', () => {
  assert.equal(trustIn(point('a', { precision_kind: 'near', radius_m: 1500 })), 'Місце приблизне, у межах 1,5 км, є документ')
  assert.equal(trustIn(point('a')), 'Місце на карті невідоме, є документ')
  assert.equal(openMap(point('a')), undefined)
  assert.match(openMap(point('a', { latitude: 1.5, longitude: 2.5, precision_kind: 'exact' })) ?? '', /mlat=1\.5&mlon=2\.5#map=17/)
})
