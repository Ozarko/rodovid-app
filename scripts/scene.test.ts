import assert from 'node:assert/strict'
import { test } from 'node:test'
import { controller, destination, type View } from '../src/features/family-ui/scene.ts'
import { graphOf } from '../src/features/family-ui/graph.ts'
import { layout } from '../src/features/family-ui/layout.ts'

function fixture() {
  const graph = graphOf(
    [
      { id: 'a', display_name: 'A' },
      { id: 'b', display_name: 'B' },
    ],
    [
      { family_id: 'f', person_id: 'a', role: 'wife' },
      { family_id: 'f', person_id: 'b', role: 'child' },
    ],
  )
  const selected = graph.get('b')
  assert.ok(selected)
  return layout(graph, selected)
}

void test('private deep links stay decorative until the member workspace mounts', async () => {
  const scene = controller()
  const views: View[] = []
  scene.connect((v) => {
    views.push(v)
  })
  scene.route('/ui/person/b')
  scene.evidence(true)
  scene.bind(fixture(), {} as Element)
  assert.ok(views.every((v) => destination(v) === 'canopy' && !v.network && !v.anchor))
  const exit = scene.enter()
  scene.bind(fixture(), {} as Element)
  assert.equal(views.at(-1)?.network?.points[0]?.p.id, 'b')
  assert.equal(views.at(-1)?.network?.links.length, 1)
  scene.evidence(true)
  exit()
  await Promise.resolve()
  assert.deepEqual(views.at(-1), {
    path: '/ui/person/',
    authorized: false,
    network: undefined,
    anchor: undefined,
    evidence: false,
  })
  scene.enter()
  assert.equal(views.at(-1)?.network, undefined)
})

void test('a workspace that mounts twice in one breath never sends the swallow home', async () => {
  const scene = controller()
  const modes: string[] = []
  scene.connect((v) => {
    modes.push(destination(v))
  })
  scene.route('/ui/tree')
  const exit = scene.enter('one')
  exit()
  scene.enter('one')
  await Promise.resolve()
  assert.deepEqual([...new Set(modes)], ['canopy', 'tree'])
  assert.equal(modes.lastIndexOf('canopy'), 1)
  // Someone else must never see what the previous person had on the screen.
  scene.bind(fixture(), {} as Element)
  const views: View[] = []
  scene.connect((v) => {
    views.push(v)
  })
  scene.enter('two')
  assert.ok(views.some((v) => !v.authorized))
  assert.equal(views.at(-1)?.network, undefined)
})

void test('back navigation and evidence close return to the route camera', () => {
  const scene = controller()
  const modes: string[] = []
  scene.connect((v) => {
    modes.push(destination(v))
  })
  scene.enter()
  for (const path of ['tree', 'person/b', 'tree', 'archive']) scene.route('/ui/' + path)
  scene.evidence(true)
  scene.evidence(false)
  for (const path of ['research', 'admin']) scene.route('/ui/' + path)
  scene.route('/')
  assert.deepEqual(modes, [
    'canopy',
    'canopy',
    'tree',
    'person',
    'tree',
    'archive',
    'evidence',
    'archive',
    'research',
    'desk',
    'canopy',
  ])
})

void test('late cleanup cannot detach a new graph and disconnected renderers receive no writes', () => {
  const scene = controller()
  const views: View[] = []
  const disconnect = scene.connect((v) => {
    views.push(v)
  })
  scene.enter()
  scene.route('/ui/tree')
  const detach = scene.bind(fixture(), {} as Element)
  const next = fixture()
  scene.bind(next, {} as Element)
  detach?.()
  assert.equal(views.at(-1)?.network, next)
  disconnect()
  const count = views.length
  scene.route('/')
  assert.equal(views.length, count)
})

void test('people are waited for only on the long way from the first screen', () => {
  const scene = controller()
  assert.equal(scene.growing(), true)
  scene.enter('someone')
  scene.route('/ui/tree')
  assert.equal(scene.growing(), true)
  scene.route('/ui/person/1')
  assert.equal(scene.growing(), false)
  scene.route('/ui/tree')
  assert.equal(scene.growing(), false)
  scene.route('/')
  assert.equal(scene.growing(), true)
})
