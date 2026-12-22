import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cloneItems,
  graph,
  layout,
  layoutMaps,
  layouts,
  copyPage,
  page,
  removeItems,
  mindMap,
  topic,
  center,
  anchor,
  ends,
  move,
  table,
  field,
  connect,
  intersects,
  stroke,
  strokePoint,
} from '../src/model.ts'
import { gallery, sample } from '../src/templates.ts'
import { sql } from '../src/sql.ts'

test('The initial document and template objects survive JSON round trips', () => {
  const demo = sample()
  assert.equal(demo.pages.length, 6)
  assert.equal(gallery().length, 21)
  for (const p of [...demo.pages, ...gallery().flatMap((t) => t.pages)]) {
    const items = JSON.parse(JSON.stringify(p.items))
    const map = graph(items).byId
    assert.equal(map.size, items.length)
    for (const o of items) {
      if (o.parent) assert.ok(map.has(o.parent))
      if (o.a) for (const e of [o.a, o.b]) if (e.id) assert.ok(map.has(e.id))
    }
  }
})
test('Balanced branches position their descendants on the side they move to', () => {
  const page = sample().pages[0],
    root = page.items[0]
  const children = graph(page.items).children.get(root.id)
  assert.equal(children.filter((o) => o.side === 1).length, 3)
  const branch = children[0]
  const moved = layout(
    page.items.map((o) => (o.id === branch.id ? { ...o, side: 1 } : o)),
    root.id,
  )
  const map = graph(moved)
  const parent = map.byId.get(branch.id)
  assert.ok(parent.x > root.x + root.w)
  for (const leaf of map.children.get(branch.id)) assert.ok(leaf.x > parent.x + parent.w)
  for (const a of moved) for (const b of moved) if (a !== b) assert.ok(!intersects(a, b))
})
test('A copied diagram keeps internal references separate from the original', () => {
  const original = sample().pages[2].items
  const copy = cloneItems(original, 48, -62)
  const first = graph(original).byId,
    second = graph(copy).byId
  for (const item of copy) {
    assert.ok(!first.has(item.id))
    if (item.a)
      for (const e of [item.a, item.b]) {
        assert.ok(second.has(e.id))
        assert.ok(second.get(e.id).fields.some((f) => f.id === e.field))
      }
  }
  assert.equal(sql(copy).code, sql(original).code)
})
test('Field anchors track reorder, resize, rotation and translation', () => {
  const a = table('Source', 0, 0, [field('id'), field('name'), field('date')]),
    b = table('Target', 640, 0)
  const link = connect(a, b, {}, 'id', 'id')
  const points = (o) => ends(link, graph([o, b, link]).byId)
  const initial = points(a)
  const changed = points({ ...move(a, 15, 50), w: 310, fields: a.fields.slice().reverse() })
  assert.equal(changed[0].x, 325)
  assert.equal(changed[0].y, initial[0].y + 50 + 52)
  const rotated = anchor({ ...a, r: 90 }, center(b), { ...link.a, side: 'right' })
  assert.equal(rotated.y, a.h / 2 + a.w / 2)
})
test('SQL emits five tables and four resolved foreign keys with safe identifiers', () => {
  const { warnings, code } = sql(sample().pages[2].items)
  assert.deepEqual(warnings, [])
  assert.equal(code.match(/CREATE TABLE/g).length, 5)
  assert.equal(code.match(/FOREIGN KEY/g).length, 4)
  assert.match(code, /REFERENCES "products" \("id"\)/)
  const a = table('Hello"World', 0, 0, [field('key', 'UUID', { pk: true })])
  assert.match(sql([a]).code, /hello""world/)
  const b = table('Missing', 0, 0, [field('id', 'INTEGER', { fk: true })])
  const invalid = sql([a, b, connect(a, b, {}, 'key', 'id')])
  assert.ok(invalid.warnings.length > 0)
  assert.ok(!invalid.code.includes('FOREIGN KEY'))
})
test('A stroke stays editable after movement and scaling', () => {
  const s = stroke([
    [10, 20, 0.2],
    [15, 30, 0.8],
    [20, 50, 0.3],
  ])
  const changed = { ...move(s, 50, 60), w: s.w * 2, h: s.h * 2 }
  assert.deepEqual(strokePoint(changed, s.points[1]), { x: 70, y: 100 })
  assert.equal(s.points[1][2], 0.8)
})

test('Removing a leaf closes gaps on its own side without touching other branches, objects or history', () => {
  const items = mindMap('Main', [
    ['A', 'a1', 'a2', 'a3'],
    ['B', 'b1'],
    ['C', 'c1'],
    ['D', 'd1'],
  ])
  const [root, a, first, second, last, b] = items
  const unrelated = table('Products', 100, 400)
  const link = connect(second, unrelated)
  const before = [...items, unrelated, link]
  const snapshot = structuredClone(before)
  const next = removeItems(before, new Set([second.id]))
  const { byId } = graph(next)
  assert.equal(next.length, before.length - 2)
  assert(!byId.has(link.id))
  assert.equal(byId.get(root.id), root)
  assert.equal(byId.get(b.id), b)
  assert.equal(byId.get(unrelated.id), unrelated)
  const top = byId.get(first.id),
    bottom = byId.get(last.id)
  assert.equal(bottom.y - top.y - top.h, 16)
  assert.equal((center(top).y + center(bottom).y) / 2, center(byId.get(a.id)).y)
  assert.deepEqual(before, snapshot)
})
test('Removing several whole branches respects each layout, nested descendants and both sides', () => {
  for (const mode of ['Balanced', 'Left to right', 'Right to left', 'Top down']) {
    const items = mindMap('Main', [
      ['A', 'a1', 'a2'],
      ['B', 'b1'],
      ['C', 'c1'],
      ['D', 'd1'],
    ])
    const [root, a, first, , b] = items
    root.layout = mode
    const child = topic(first, 'nested', 0)
    const before = layout([...items, child], root.id)
    const next = removeItems(before, new Set([a.id, b.id]))
    assert.equal(next.length, 5)
    assert.equal(next[0], root)
    assert.ok(!next.some((o) => o.id === child.id))
    for (const i of next) for (const j of next) if (i !== j) assert(!intersects(i, j))
    const axis = mode === 'Top down' ? 'x' : 'y'
    assert.equal((center(next[1])[axis] + center(next[3])[axis]) / 2, center(root)[axis])
  }
})

test('All seven map layouts separate nested topics, preserve the root and close gaps on removal', () => {
  assert.deepEqual(layouts, ['Balanced', 'Right tree', 'Left tree', 'Org chart', 'Tree chart', 'Timeline', 'Tree table'])
  for (const mode of layouts) {
    const items = mindMap('Main', [['One', 'a', 'b'], ['Two', 'c'], ['Three', 'd', 'e'], ['Four']])
    const [root, first, nested, , second] = items
    const origin = center(root)
    root.layout = mode
    nested.w = 340
    nested.h = 116
    items.push(topic(nested, 'Deep', 0))
    const result = layout(items, nested.id)
    const [main, a, , , b] = result
    assert.deepEqual(center(main), origin)
    if (mode === 'Balanced') assert(a.x < main.x && b.x > main.x)
    if (mode === 'Right tree') assert(result.slice(1).every(n => n.x > main.x))
    if (mode === 'Left tree') assert(result.slice(1).every(n => n.x + n.w < main.x))
    if (mode === 'Org chart') assert(a.y === b.y && a.y > main.y)
    if (mode === 'Tree chart') assert(a.x === b.x && a.y < b.y)
    if (mode === 'Timeline') assert(a.y < main.y && b.y > main.y && a.x < b.x)
    if (mode === 'Tree table') assert(a.w === b.w && a.y === main.y && a.h > b.h)
    const next = removeItems(result, new Set([first.id]))
    assert.equal(next.length, 7)
    assert(!next.some(i => i.id === nested.id))
    assert(next.some(i => i.id === second.id))
    for (const list of [result, next]) for (const i of list) for (const j of list)
      if (i !== j) assert(!intersects(i, j), mode + ' ' + i.label + ' ' + j.label)
  }
})

test('Table spans are reversible across page copies and independent maps', () => {
  const original = mindMap('Main', [['One', 'a', 'b'], ['Two', 'c']])
  const second = mindMap('Other map', [['A'], ['B']])
  const map = [...original, ...second]
  const [first, child] = original
  first.layout = 'Tree table'
  child.boxStyle = 'Rounded'
  child.topicNote = 'Track stock'
  second[0].layout = 'Timeline'
  const arranged = layoutMaps(map, [first.id, child.id, second[0].id])
  assert(arranged[0].h > first.h)
  assert(arranged.at(-2).y < second[0].y)
  const copy = copyPage(JSON.parse(JSON.stringify(page('Copy', arranged, 'Blank'))))
  const [root, branch] = copy.items
  assert.equal(branch.parent, root.id)
  assert.equal(branch.topicNote, child.topicNote)
  assert.equal(branch.boxStyle, child.boxStyle)
  root.layout = 'Right tree'
  const restored = layout(copy.items, branch.id)
  for (const [i, node] of original.entries()) {
    assert.equal(restored[i].w, node.w)
    assert.equal(restored[i].h, node.h)
    assert.equal(restored[i].cellSize, undefined)
  }
  assert.equal(restored.at(-1), copy.items.at(-1))
})
