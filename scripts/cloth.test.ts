import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circleOf, clanOf, hiddenKin, roomy } from '../src/features/family-ui/circle.ts'
import { match } from '../src/features/family-ui/graft.ts'
import { tie } from '../src/features/family-ui/braid.ts'
import { weave as sewn } from '../src/features/family-ui/sew.ts'
import { isFurled, taper, world, type Cord, type Spot } from '../src/features/family-ui/yarn.ts'
import { graphOf, heart, kinHint, type Graph } from '../src/features/family-ui/graph.ts'
import { livesOf, photoOf, yearOf, yearsOf } from '../src/features/family-ui/life.ts'
import { beside, layout, radius, row } from '../src/features/family-ui/layout.ts'
import { stitch } from '../src/features/family-ui/stitch.ts'
import { doubts, groupsOf, weigh } from '../src/features/family-ui/certainty.ts'
import { avenue } from '../src/features/family-ui/lash.ts'
import { boughs } from '../src/features/family-ui/boughs.ts'
import { along, spineOf } from '../src/features/family-ui/travel.ts'
import { sideOf, type Tradition } from '../src/features/family-ui/tradition.ts'

const traditions: Tradition[] = ['opillia', 'lemko']
/** A synthetic family: every couple has `kids` children and every first child marries. */
function family(size: number, kids = 3) {
  const people: { id: string; display_name: string }[] = []
  const links: { family_id: string; person_id: string; role: string }[] = []
  const born = () => {
    const id = 's' + String(people.length).padStart(4, '0')
    people.push({ id, display_name: 'Особа ' + id })
    return id
  }
  const queue = [born()]
  for (const a of queue) {
    if (people.length >= size) break
    const fam = 'f-' + a
    links.push({ family_id: fam, person_id: a, role: 'husband' }, { family_id: fam, person_id: born(), role: 'wife' })
    for (let i = 0; i < kids && people.length < size; i++) {
      const child = born()
      links.push({ family_id: fam, person_id: child, role: 'child' })
      queue.push(child)
    }
  }
  return graphOf(people, links)
}
function node(graph: Graph, id: string) {
  const found = graph.get(id)
  assert.ok(found)
  return found
}

void test('elders stand at the roots, children above them, and partners side by side', () => {
  const graph = family(5)
  const { points } = layout(graph, node(graph, 's0002'))
  const at = new Map(points.map((point) => [point.p.id, point]))
  const [mother, father, child] = [at.get('s0000'), at.get('s0001'), at.get('s0002')]
  assert.ok(mother && father && child)
  assert.deepEqual([child.x, child.y], [0, 0])
  assert.equal(mother.y, father.y)
  assert.ok(Math.abs(mother.y - row) < 110)
  assert.equal(Math.abs(mother.x - father.x), beside)
})

void test('choosing a person only makes room on their own bough, and faces never overlap', () => {
  const graph = family(50)
  const first = layout(graph, node(graph, 's0000')).points
  const next = layout(graph, node(graph, 's0030')).points
  const moved = new Map(next.map((point) => [point.p.id, point]))
  const chosen = moved.get('s0030')
  const shift = moved.get('s0000')
  assert.ok(chosen && shift)
  for (const point of first) {
    const same = moved.get(point.p.id)
    assert.ok(same)
    assert.ok(Math.abs(same.y - shift.y - point.y) < 0.01)
  }
  for (const cloth of [first, next]) {
    const gaps = cloth.flatMap((a, i) => cloth.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)))
    assert.ok(Math.min(...gaps) >= beside - 0.01)
  }
})

void test('a small family stays whole, a large one keeps the closest circle', () => {
  const small = family(roomy)
  assert.equal(circleOf(small, node(small, 's0000')), small)
  const large = family(535)
  for (const id of ['s0000', 's0040', 's0534']) {
    const current = node(large, id)
    const circle = circleOf(large, current)
    const elders = new Set([id])
    for (const next of elders) large.get(next)?.parents.forEach((parent) => elders.add(parent))
    for (const elder of elders) assert.ok(circle.has(elder), 'an elder is missing')
    assert.ok(circle.size <= roomy * 1.5 + elders.size, String(circle.size))
    for (const kin of [current.parents, current.partners, current.children])
      for (const other of kin) assert.ok(circle.has(other))
    assert.equal(hiddenKin(large, circle, id), 0)
    assert.equal(layout(circle, node(circle, id)).points.length, circle.size)
  }
})

void test('a pattern is stable for a person and differs between traditions', () => {
  for (const tradition of traditions) assert.deepEqual(stitch('one', tradition), stitch('one', tradition))
  const drawn = traditions.map((tradition) => JSON.stringify(stitch('one', tradition)))
  assert.equal(new Set(drawn).size, 2)
  for (const tradition of traditions) {
    const looks = new Set(Array.from({ length: 200 }, (_, i) => JSON.stringify(stitch('p' + String(i), tradition))))
    assert.ok(looks.size >= 36, tradition)
  }
})

void test('a bough carries threads of both parents to the child', () => {
  const graph = family(3)
  const cloth = layout(graph, node(graph, 's0002'))
  const at = new Map(cloth.points.map((point) => [point.p.id, point]))
  const threads = boughs(cloth)
  assert.ok(threads.every(({ points }) => points.flat().every(Number.isFinite)))
  for (const id of ['s0000', 's0001']) {
    const strands = threads.filter(({ key }) => key.startsWith(`s0002<${id}`))
    const parent = at.get(id)
    assert.ok(parent && strands.length > 1)
    for (const { points, sway } of strands) {
      const [start, end] = [points[0], points.at(-1)]
      assert.ok(start && end)
      // It leaves the portrait of the parent, arrives at the child and stands still in the air.
      assert.ok(Math.hypot(start[0] - parent.x, start[1] - parent.y) < radius + 12)
      assert.ok(Math.hypot(end[0], end[1]) < radius + 12)
      assert.equal(sway, undefined)
    }
  }
})

void test('a twig swings around its bough and its leaves stay attached', () => {
  const graph = family(24)
  const cloth = layout(graph, node(graph, 's0002'))
  const twigs = new Map(boughs(cloth).flatMap((thread) => (/[~^]/.test(thread.key) ? [[thread.key, thread]] : [])))
  for (const [key, { sway, points }] of twigs) {
    assert.ok(sway)
    assert.equal(sway.arms.length, points.length)
    assert.ok(sway.arms.flat().every(Number.isFinite))
    const parent = twigs.get(key.slice(0, -1))
    if (!parent) assert.ok(Math.hypot(...(sway.arms[0] ?? [1])) < 1e-9)
    else {
      assert.equal(parent.sway?.seeds[0], sway.seeds[0])
      const [end, start] = [parent.sway.arms.at(-1) ?? [], sway.arms[0] ?? []]
      assert.ok(end.every((arm, i) => Math.abs(arm - (start[i] ?? NaN)) < 1e-9))
    }
  }
})

void test('twigs never grow across a face or a name', () => {
  const graph = family(24)
  const { points, links } = layout(graph, node(graph, 's0002'))
  const twigs = boughs({ points, links }).filter(({ key }) => key.includes('~') && !key.endsWith('l'))
  assert.ok(twigs.length > 20)
  for (const twig of twigs) {
    const end = twig.points.at(-1)
    assert.ok(end && points.every((point) => Math.hypot(point.x - end[0], point.y - end[1]) > radius))
  }
})

void test('the journey through generations follows the family line', () => {
  const graph = family(24)
  const spine = spineOf(layout(graph, node(graph, 's0002')).points)
  assert.equal(along(spine, 0), 0)
  for (const { x, y } of spine) assert.ok(Math.abs(along(spine, y) - x) < 0.01)
  const [first, last] = [spine[0], spine.at(-1)]
  assert.ok(first && last)
  assert.equal(along(spine, first.y - 500), first.x)
  assert.equal(along(spine, last.y + 500), last.x)
})

void test('the tree opens on the best connected person and tells namesakes apart', () => {
  const graph = family(5)
  assert.equal(heart(graph)?.id, 's0000')
  assert.equal(heart(new Map()), undefined)
  assert.match(kinHint(graph, node(graph, 's0002')), /^Батьки: Особа s0000, Особа s0001$/)
})

void test('years keep the doubt of the record and never invent a date', () => {
  assert.equal(yearOf('12 MAR 1890'), '1890')
  assert.equal(yearOf('ABT 1890'), 'бл. 1890')
  assert.equal(yearOf('@#DJULIAN@ BEF 5 JAN 1880'), 'до 1880')
  assert.equal(yearOf('BET 1890 AND 1895'), '1890/1895')
  for (const nothing of [null, '', 'UNKNOWN', '12 MAR']) assert.equal(yearOf(nothing), undefined)
  assert.equal(yearsOf('1890', 'AFT 1956'), '1890 – після 1956')
  assert.equal(yearsOf('1890', null), 'нар. 1890')
  assert.equal(yearsOf(null, '1956'), 'пом. 1956')
  assert.equal(yearsOf(null, null), undefined)
})

void test('a face is a portrait, never a scanned paper', () => {
  const file = (id: string, title: string | null, object_path: string | null) => ({
    id,
    person_id: 'p',
    title,
    object_path,
  })
  const group = file('1', 'На весіллі', 'a/1.webp')
  assert.equal(photoOf([group, file('2', 'Портрет', 'a/2.JPG')]), 'a/2.JPG')
  assert.equal(photoOf([file('0', 'Метричний запис', 'a/0.png'), group]), 'a/1.webp')
  assert.equal(photoOf([file('3', 'Портрет', 'a/3.pdf'), file('4', null, null)]), undefined)
  const lives = livesOf([{ person_id: 'p', kind: 'BIRT', date_text: '1901' }], [group])
  assert.deepEqual(lives.get('p'), { years: 'нар. 1901', born: 1901, photo: 'a/1.webp', past: true })
})

/** How the cords are seen when nothing is zoomed or scrolled. */
const room = { before: ({ points }: Cord) => points, after: ({ points }: Cord) => points, size: 800 }

void test('no thread appears or vanishes on its own between two pages', () => {
  const cord = (key: string, x: number): Cord => ({
    key,
    points: [
      [x, 0],
      [x, 9],
    ],
    color: '#000',
    width: 1,
    space: world,
  })
  const crown = Array.from({ length: 40 }, (_, i) => cord('twig' + String(i), i))
  const page = [cord('rail', 5), cord('stem', 30)]
  for (const [before, after] of [
    [crown, page],
    [page, crown],
  ] as const) {
    const pairs = tie([...before], [...after], room)
    assert.deepEqual(new Set(pairs.map(({ from }) => from.key)), new Set(before.map(({ key }) => key)))
    assert.deepEqual(new Set(pairs.map(({ to }) => to.key)), new Set(after.map(({ key }) => key)))
  }
  // Within one cloth a thread follows its own people. The others are drawn in and out where they lie.
  const pairs = match([cord('a', 0), cord('b', 1)], [cord('b', 7), cord('c', 8)])
  assert.deepEqual(pairs.map(({ from, to }) => from.key + to.key).sort(), ['aa', 'bb', 'cc'])
  const fresh = pairs.find(({ to }) => to.key === 'c')
  assert.deepEqual(fresh?.from.points, fresh?.to.points)
  assert.ok(fresh && fresh.from.width < 0 && !isFurled(fresh.to))
})

void test('a thread slides out of its old bough into the new one, and twigs hide before it leaves', () => {
  const line = (key: string, x: number, rest: Partial<Cord> = {}): Cord => ({
    key,
    points: [
      [x, 10],
      [x, 0],
    ],
    color: '#000',
    width: 1,
    space: world,
    ...rest,
  })
  const twig = (bough: string, shoot: string, fork: string, x: number) =>
    line(shoot + fork, x, { perch: { bough, at: 0.5, shoot, fork } })
  const before = [
    line('ground0|0', 0, { root: true }),
    line('crown0|0', 0),
    line('crown1|0', 50),
    twig('crown0|0', 'one', 't', 0),
    twig('crown0|0', 'one', 'ta', 1),
    twig('crown1|0', 'two', 't', 50),
  ]
  const after = [
    line('elder_0', 9, { root: true }),
    line('child<parent|0', 100),
    twig('child<parent|0', 'new', 't', 100),
  ]
  const pairs = tie(before, after, room)
  const from = (key: string) => pairs.filter((pair) => pair.from.key === key)
  const braid = from('crown1|0')[0]?.braid
  assert.ok(braid)
  // The way begins at the far end of the old bough and ends at the far end of the new one.
  const ends = (points: Spot[]) => [points[0], points.at(-1)]
  const to = from('crown1|0')[0]?.to
  assert.deepEqual(ends(braid.loose), [[50, 0], to?.points.at(-1)])
  assert.ok(braid.arc.every((at, i) => at >= (braid.arc[i - 1] ?? 0)))
  assert.ok(braid.gone > 0 && braid.gone < braid.here && braid.here < 1)
  // A twig never crosses the page. All of it goes to where it holds on to its bough, together with that bough.
  for (const key of ['onet', 'oneta']) {
    const [twig] = from(key)
    assert.ok(twig)
    assert.ok(twig.to.points.every(([x, y]) => x === 0 && y === 10))
    assert.equal(twig.to.width, 0)
    assert.equal(twig.order, from('crown0|0')[0]?.order)
  }
  const grown = pairs.find((pair) => pair.to.key === 'newt')
  assert.ok(grown && isFurled(grown.from))
})

void test('between two trees threads stay close together and never run in loops', () => {
  const graph = family(20)
  const cords = boughs(layout(graph, node(graph, 's0004'))).map((thread): Cord => ({ ...thread, space: world }))
  const crown = Array.from({ length: 8 }, (_, i): Cord => ({
    key: `crown${String(i)}|0`,
    points: [
      [700, 300],
      [450 + i * 70, 0],
    ],
    color: '#000',
    width: 1,
    space: world,
  }))
  const pairs = tie(crown, cords, room).filter(({ braid }) => braid)
  assert.ok(pairs.length > 20)
  const middles = pairs.map(({ braid }) => {
    const { loose = [], settled = 0 } = braid ?? {}
    const free = loose.slice(2, settled)
    const far = free.reduce((sum, [x, y], i) => sum + Math.hypot(x - (free[i - 1]?.[0] ?? x), y - (free[i - 1]?.[1] ?? y)), 0)
    const [[a, b], [c, d]] = [free[0] ?? [0, 0], free.at(-1) ?? [0, 0]]
    assert.ok(far < 1.15 * Math.hypot(c - a, d - b))
    return free[Math.floor(free.length / 2)] ?? [0, 0]
  })
  const spread = (axis: 0 | 1) => Math.max(...middles.map((at) => at[axis])) - Math.min(...middles.map((at) => at[axis]))
  assert.ok(Math.hypot(spread(0), spread(1)) < room.size * 0.15)
})

void test('branches keep their names when another person is chosen', () => {
  const graph = family(20)
  const names = (id: string) =>
    boughs(layout(graph, node(graph, id)))
      .map(({ key }) => key)
      .filter((key) => !/[~^@]/.test(key))
      .sort()
  assert.deepEqual(names('s0000'), names('s0012'))
  assert.equal(new Set(names('s0000')).size, names('s0000').length)
})

void test('a bough runs out thin, and a thread that is not a bough keeps its width', () => {
  assert.equal(taper(0), 1)
  assert.ok(taper(1) < 0.3)
  const line = (key: string, tapers?: boolean): Cord => ({
    key,
    points: Array.from({ length: 21 }, (_, i): Spot => [i, 0]),
    color: '#000',
    width: 2,
    space: world,
    tapers,
  })
  const widths = (cord: Cord) => {
    const cloth = sewn([{ from: cord, to: cord }]).getAttribute('cord')
    return Array.from({ length: cloth.count }, (_, i) => cloth.getZ(i))
  }
  const bough = widths(line('crown0|0', true))
  assert.equal(bough[0], 2)
  assert.ok((bough.at(-1) ?? 2) < 0.6)
  assert.ok(bough.every((width, i) => !i || width <= (bough[i - 1] ?? 0)))
  assert.ok(widths(line('rail|0')).every((width) => width === 2))
})

/** Two lines meet in a couple. One has an uncle with a wife, and she has a father of her own. */
const joined = () =>
  graphOf(
    ['grandfather', 'father', 'uncle', 'aunt', 'her-father', 'cousin', 'me', 'wife', 'wife-father', 'wife-sister', 'child'].map((id) => ({ id, display_name: id })),
    [
      ['a', 'grandfather', 'husband'], ['a', 'father', 'child'], ['a', 'uncle', 'child'],
      ['b', 'uncle', 'husband'], ['b', 'aunt', 'wife'], ['b', 'cousin', 'child'],
      ['c', 'her-father', 'husband'], ['c', 'aunt', 'child'],
      ['d', 'father', 'husband'], ['d', 'me', 'child'],
      ['e', 'wife-father', 'husband'], ['e', 'wife', 'child'], ['e', 'wife-sister', 'child'],
      ['f', 'me', 'husband'], ['f', 'wife', 'wife'], ['f', 'child', 'child'],
    ].map(([family_id = '', person_id = '', role = '']) => ({ family_id, person_id, role })),
  )
void test('the whole clan has uncles, cousins and those they married, but not the family of an in-law', () => {
  const graph = joined()
  const me = graph.get('me')
  assert.ok(me)
  const clan = clanOf(graph, me)
  assert.deepEqual([...clan.keys()].sort(), ['aunt', 'child', 'cousin', 'father', 'grandfather', 'me', 'uncle', 'wife'])
  assert.equal(clan.get('aunt')?.parents.size, 0)
  assert.equal(hiddenKin(graph, clan, 'aunt'), 1)
  assert.equal(graph.get('aunt')?.parents.size, 1)
})
void test('a long bough of a wide family runs between the rows and never through the people of its row', () => {
  for (const lean of [-35, 0, 35])
    for (const x of [-4000, 4000]) {
      const [from, to]: [Spot, Spot] = [[0, 0], [x, -340]]
      const way = avenue(from, to, lean)
      assert.deepEqual([way[0], way.at(-1)], [from, to])
      const between = way.filter(([at]) => Math.abs(at) > 250 && Math.abs(at - x) > 250)
      assert.ok(between.length > 4)
      for (const [, y] of between) assert.ok(y > to[1] + 50 && y < from[1] - 20, String([lean, x, y]))
    }
})
void test('a line of the family is everybody on one side of a couple', () => {
  assert.deepEqual([...sideOf(joined(), 'wife')].sort(), ['wife', 'wife-father', 'wife-sister'])
  assert.equal(sideOf(joined(), 'stranger').size, 0)
})
/** The joined family, a couple with a child nobody connects to it, and somebody alone. */
const scattered = () =>
  graphOf(
    [...[...joined().values()].map(({ id, display_name }) => ({ id, display_name })), ...['x', 'y', 'z', 'alone'].map((id) => ({ id, display_name: id }))],
    [
      ...[...joined().values()].flatMap(({ id, families, founded }) =>
        [...families].map((family_id) => ({ family_id, person_id: id, role: founded.get(family_id) ?? 'child' })),
      ),
      { family_id: 'other', person_id: 'x', role: 'husband' },
      { family_id: 'other', person_id: 'y', role: 'wife' },
      { family_id: 'other', person_id: 'z', role: 'child' },
    ],
  )
void test('those who are not connected stand beside the tree without a thread to it, whoever is chosen', () => {
  const graph = scattered()
  assert.deepEqual(groupsOf(graph).map(({ size }) => size), [joined().size, 3, 1])
  const seen = ['me', 'z'].map((id) => {
    const current = graph.get(id)
    assert.ok(current)
    assert.ok(layout(graph, current).points.every(({ apart }) => !apart))
    const { points, links } = layout(graph, current, true)
    assert.equal(points.length, graph.size)
    assert.equal(points[0]?.p.id, id)
    for (const { source, target } of links) assert.equal(source.apart, target.apart)
    for (const one of points)
      for (const other of points) if (one !== other) assert.ok(Math.hypot(one.x - other.x, one.y - other.y) > radius * 2)
    return new Map(points.map(({ p, generation }) => [p.id, generation]))
  })
  const shifts = new Set([...graph.keys()].map((id) => (seen[0]?.get(id) ?? 0) - (seen[1]?.get(id) ?? 0)))
  assert.equal(shifts.size, 1)
})
void test('only what the archive calls probable, and those outside the tree, are marked', () => {
  const graph = scattered()
  weigh(graph, ['aunt', 'z', 'nobody'])
  const marked = [...graph.values()].flatMap(({ id, tie }) => (tie ? [[id, tie]] : []))
  assert.deepEqual(marked.sort(), [['alone', 'loose'], ['aunt', 'likely'], ['x', 'loose'], ['y', 'loose'], ['z', 'loose']])
})
void test('a probable tie is told from a probable date, house or candidate', () => {
  const unsure = (notes: string) => new RegExp(doubts).test(notes)
  for (const notes of [
    'СТАТУС: ЙМОВІРНО, не доведено. Лінія.',
    "СТАТУС: ПІДТВЕРДЖЕНО документом. Зв'язок імовірний: бракує запису.",
    'Що ця родина веде до Особи, дуже ймовірно, але прямого запису немає.',
    'Що це рідня нашої Особи, ймовірно: збігається хата.',
    'Дуже ймовірно, але прямого запису немає: це Особа, син іншої.',
  ])
    assert.ok(unsure(notes), notes)
  for (const notes of [
    'СТАТУС: ПІДТВЕРДЖЕНО документом. Ймовірно, хата 4.',
    'Що запис про смерть саме про нього, ймовірно.',
    'Найсильніший кандидат. Що Особа батько іншої, не доведено.',
  ])
    assert.ok(!unsure(notes), notes)
})
