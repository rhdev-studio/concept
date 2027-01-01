import {
  card,
  stack,
  arrangeCards,
  stackCards,
  cardLayout,
  parseLabels,
  cardColors,
  cardTone,
} from '../src/cards.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveFrames } from '../src/frames.ts'
import { frame, sticky, text } from '../src/templates.ts'
import {
  rotated,
  anchor,
  anchors,
  center,
  field,
  make,
  page,
  table,
  turn,
  linkPoints,
  wire,
  connect,
  ends,
} from '../src/model.ts'
import { tools, groups, rail, routes, toolShortcut, preferredTool } from '../src/toolkit.ts'
import { symbolKeys, symbols, symbolDetails } from '../src/flowchart.ts'
import { polygonPoints } from '../src/polygon.ts'
import { LaserTrail } from '../src/laser.ts'
globalThis.document = {
  createElement: () => ({ getContext: () => ({ measureText: (t) => ({ width: t.length * 7 }) }) }),
}
const { Engine } = await import('../src/engine.ts')
const { canvasTextLayout, vector, outline, Scene, connector, frameTitle } = await import('../src/render.ts')
const { saveBackupAs, importData } = await import('../src/storage.ts')
delete globalThis.document
globalThis.cancelAnimationFrame = () => {}

function editor(items = []) {
  items = resolveFrames(items)
  const current = page('Test', items)
  const history = { undo: [], redo: [] }
  const engine = Object.create(Engine.prototype)
  const noop = () => {}
  const overlay = {
    getBoundingClientRect: () => ({ x: 0, y: 0 }),
    classList: { toggle: noop },
    style: {},
    focus: noop,
    setPointerCapture: noop,
  }
  Object.assign(engine, {
    overlay,
    render: noop,
    tool: 'select',
    page: current,
    cam: { x: 0, y: 0, z: 1 },
    w: 0,
    h: 0,
    brushes: {},
    scene: new Scene(items),
    seen: items,
    selection: new Set(),
    pointers: new Map(),
    histories: new Map([[current.id, history]]),
    laser: new LaserTrail(),
    hooks: { pages: () => [current], edit: noop, sync: noop, view: noop },
  })
  return engine
}
const event = (x, y) => ({ pointerId: 1, button: 0, clientX: x, clientY: y })
test('Rail groups resolve to real tools with conflict-free shortcuts and validated preferences', () => {
  assert.equal(rail.flat().length, 14)
  assert.equal(rail.flat()[rail.flat().indexOf('mind') - 1], 'diagram')
  for (const slot of rail.flat()) {
    const group = groups[slot]
    if (!group) {
      assert.ok(tools[slot])
      continue
    }
    assert.equal(preferredTool(slot, 'broken'), group.initial)
    for (const key of group.options) {
      assert.ok(tools[key])
      assert.equal(preferredTool(slot, key), key)
    }
  }
  for (const [id, [, key]] of Object.entries(tools)) {
    if (key) assert.equal(toolShortcut(key.at(-1), key.startsWith('Shift+')), id)
  }
  assert.equal(toolShortcut('t', true), 'triangle')
  assert.equal(toolShortcut('t', false), 'text')
  assert.equal(toolShortcut('p', false), 'pencil')
  assert.equal(toolShortcut('z', false), 'laser')
  assert.equal(toolShortcut('l', false), 'connector')
  assert.equal(toolShortcut('i', true), undefined)
})
test('Each flowchart tool creates an editable shape, survives undo, import, and exports its outline and details', async () => {
  const engine = editor()
  for (const [i, key] of symbolKeys.entries()) {
    engine.setTool(key)
    const e = event(240 * i, 100)
    engine.down(e)
    engine.up(e)
    const o = engine.selected[0]
    assert.equal(o.kind, key)
    assert.equal(o.label, symbols[key].label)
    assert.equal(o.w, symbols[key].w)
    assert.equal(o.fields, undefined)
    assert.match(o.color, /^#[a-f0-9]{6}$/)
    engine.patch({ label: 'Edited ' + key })
    engine.undo()
    assert.equal(engine.selected[0].label, symbols[key].label)
    engine.undo(true)
  }
  const raw = new Blob([
    JSON.stringify({
      format: 'concept-library',
      version: 1,
      folders: [],
      docs: [],
      templates: [{ name: 'Test', pages: [engine.page] }],
    }),
  ])
  const restored = (await importData(raw)).templates[0].pages[0]
  const svg = vector(restored)
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
  assert.equal(restored.items.length, 8)
  for (const item of restored.items) {
    assert.ok(svg.includes(outline(item)))
    assert.ok(svg.includes(symbolDetails(item.kind, item.w, item.h)))
    assert.ok(svg.includes(item.kind))
  }
})
test('Anchors meet rotated, sloped and wavy edges and polygons normalize to their bounding box', () => {
  for (let sides = 3; sides <= 12; sides++) {
    const pts = polygonPoints(sides)
    assert.equal(pts.length, sides)
    for (const axis of ['x', 'y']) {
      assert.equal(Math.min(...pts.map((p) => p[axis])), 0)
      assert.equal(Math.max(...pts.map((p) => p[axis])), 1)
    }
    assert.equal(anchors(make('polygon', 0, 0, 45, 38, '', { sides })).length, 4)
  }
  for (const [kind, side, x, y] of [
    ['triangle', 'left', 25, 50],
    ['dataIO', 'right', 91, 50],
    ['documentShape', 'bottom', 50, 90],
  ]) {
    const o = make(kind, 0, 0, 100, 100, '', { r: 90 })
    assert.deepEqual(anchor(o, center(o), { side }), turn({ x, y }, center(o), 90))
  }
})
test('Shift-drag squares expand in the dragged direction', () => {
  const e = editor()
  e.setTool('rect')
  assert.deepEqual(e.drawBox({ x: 10, y: 10 }, { x: 0, y: -90 }, true), { x: -90, y: -90, w: 100, h: 100 })
})
test('Connector route stays selected throughout the gesture, including between database tables', () => {
  for (const [key, route] of [...routes, ['connector', 'Elbow']]) {
    const a = table('a', 0, 0),
      b = table('b', 500, 230)
    const e = editor([a, b])
    e.setTool(key)
    e.down(event(252, 49))
    e.motion(event(500, 279))
    e.up(event(500, 279))
    const link = e.selected[0]
    assert.equal(link.route, route)
    assert.equal(link.arrow, 'One to many')
    assert.equal(link.a.field, a.fields[0].id)
    assert.equal(link.b.field, b.fields[0].id)
    assert.equal(linkPoints(link, e.scene.map).length, route === 'Straight' ? 2 : 4)
    assert.equal(connector(link, e.scene.map).includes(' C'), route === 'Curve')
  }
})
test('Laser fades to idle after 800 ms, leaves no saved or exported ink and works with temporary pan', () => {
  const e = editor([make('rect', 50, 50, 150, 150)])
  const svg = vector(e.page)
  e.setTool('laser')
  e.down(event(0, 0))
  e.motion(event(100, 100))
  e.motion(event(200, 200))
  e.up(event(200, 200))
  assert.equal(e.history.undo.length, 0)
  assert.equal(e.selection.size, 0)
  assert.equal(vector(e.page), svg)
  assert.equal(e.laser.points.length, 3)
  e.laser.points.forEach((point, i) => (point.time = i * 10))
  const t = 20
  const strokes = []
  const ctx = new Proxy(
    {
      stroke() {
        strokes.push(this.globalAlpha)
      },
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  )
  assert.ok(e.laser.paint(ctx, t + 400, 1))
  assert.ok(ctx.shadowBlur > 0)
  assert.equal(ctx.shadowColor, '#ff1744')
  assert.ok(strokes.length > 0 && strokes.at(-1) === 0.5)
  assert.equal(e.laser.paint(ctx, t + 800, 1), false)
  assert.equal(e.laser.points.length, 0)
  e.space = true
  e.down(event(10, 10))
  e.motion(event(50, 10))
  e.up(event(50, 10))
  assert.equal(e.cam.x, -40)
  assert.equal(e.tool, 'laser')
  assert.equal(e.laser.points.length, 0)
})
test('Quick flow previews are temporary. A click creates one reversible step on any side of all eight symbols', () => {
  for (const kind of symbolKeys) {
    for (const [side, opposite, dx, dy] of [
      ['right', 'left', 1, 0],
      ['left', 'right', -1, 0],
      ['top', 'bottom', 0, -1],
      ['bottom', 'top', 0, 1],
    ]) {
      const source = make(kind, 320, 220, 160, 82, 'Custom label', {
        fill: '#fff222',
        color: '#117799',
        font: 19,
      })
      const engine = editor([source])
      engine.w = 1200
      engine.h = 900
      engine.select([source.id])
      const svg = vector(engine.page)
      engine.previewStep(side)
      const ghost = engine.preview.next
      assert.equal(ghost.x, source.x + dx * 248)
      assert.equal(ghost.y, source.y + dy * 170)
      assert.equal(engine.page.items.length, 1)
      assert.equal(engine.history.undo.length, 0)
      assert.equal(vector(engine.page), svg)
      engine.previewStep()
      assert.equal(engine.preview, undefined)
      engine.previewStep(side)
      const expected = engine.preview.next
      engine.addStep(side)
      const [original, link, next] = engine.page.items
      assert.equal(original, source)
      assert.equal(next, expected)
      assert.equal(next.kind, kind)
      assert.equal(next.label, symbols[kind].label)
      assert.equal(next.fill, source.fill)
      assert.equal(next.color, source.color)
      assert.equal(next.font, source.font)
      assert.equal(link.arrow, 'Arrow')
      assert.equal(link.route, 'Straight')
      assert.equal(link.a.id, source.id)
      assert.equal(link.a.side, side)
      assert.equal(link.b.id, next.id)
      assert.equal(link.b.side, opposite)
      assert.equal(engine.preview, undefined)
      assert.deepEqual(engine.selected, [next])
      assert.equal(engine.history.undo.length, 1)
      engine.undo()
      assert.deepEqual(engine.page.items, [source])
      assert.deepEqual(engine.selected, [source])
      engine.undo(true)
      assert.deepEqual(engine.selected, [next])
      engine.addStep(side)
      assert.equal(engine.page.items[3].a.id, next.id)
      assert.equal(engine.page.items[4].id, engine.selected[0].id)
    }
  }
})
test('Quick flow avoids existing nodes, keeps connectors attached, and ignores frames', () => {
  const a = make('process', 0, 0, 160, 80)
  const b = make('decision', 248, 0, 160, 80)
  const frame = make('frame', -500, -500, 1000, 1000)
  const engine = editor([a, b, frame])
  engine.select([a.id])
  engine.addStep('right')
  const link = engine.page.items[3]
  assert.equal(link.route, 'Elbow')
  assert.equal(engine.selected[0].x, 248)
  assert.equal(engine.selected[0].y, 112)
  engine.patch({ x: 290, y: 125 })
  const points = linkPoints(link, engine.scene.map)
  assert.deepEqual(points[0], { x: 160, y: 40 })
  assert.deepEqual(points.at(-1), { x: 290, y: 165 })
  engine.select([a.id])
  engine.addStep('right')
  assert.equal(engine.selected[0].y, -112)
  engine.select([a.id])
  engine.addStep('bottom')
  assert.equal(engine.selected[0].y, 168)
})
test('Quick flow supports rotated symbols and respects editing, lock, multi-selection and temporary pan', () => {
  const a = make('decision', 100, 100, 160, 80, '', { r: 90 })
  const b = make('rect', 400, 400, 40, 40)
  const engine = editor([a, b])
  for (const ids of [[], [a.id, b.id], [b.id]]) {
    engine.select(ids)
    engine.addStep('top')
    assert.equal(engine.page.items.length, 2)
  }
  engine.select([a.id])
  engine.space = true
  assert.equal(engine.flowSource, undefined)
  engine.space = false
  engine.editing = a
  assert.equal(engine.flowSource, undefined)
  engine.editing = undefined
  engine.patch({ lock: true })
  assert.equal(engine.flowSource, undefined)
  engine.patch({ lock: false })
  engine.addStep('right')
  assert.equal(engine.selected[0].r, 90)
  assert.equal(engine.selected[0].y, 348)
  assert.ok(Math.abs(engine.selected[0].x - 100) < 0.01)
})
test('Quick flow leaves room for the next preview after extending near the viewport edge', () => {
  const a = make('process', -80, -40, 160, 80)
  const engine = editor([a])
  engine.w = 1024
  engine.h = 760
  engine.select([a.id])
  for (const side of ['right', 'right', 'bottom', 'bottom', 'left', 'left', 'left', 'top', 'top', 'top']) {
    engine.addStep(side)
    engine.previewStep(side)
    const { next } = engine.preview
    const pt = engine.screen(next)
    assert.ok(pt.x >= 0 && pt.x + next.w <= engine.w)
    assert.ok(pt.y >= 0 && pt.y + next.h <= engine.h)
  }
})
test('Drawing a frame around content captures it and its loose connectors, with a title outside the body', () => {
  const a = make('rect', 40, 40, 60, 40, 'A'),
    b = make('ellipse', 280, 20, 60, 40, 'B')
  const loose = wire({ x: 12, y: 100 }, { x: 92, y: 130 })
  const edge = connect(a, b)
  const engine = editor([a, b, loose, edge])
  engine.setTool('frame')
  engine.down(event(0, 0))
  engine.motion(event(190, 160))
  engine.up(event(190, 160))
  const f = engine.selected[0]
  assert.equal(f.label, 'Frame 1')
  assert.equal(f.sw, 1)
  assert.equal(f.color, 'none')
  assert.notEqual(f.fill, 'none')
  assert.deepEqual(
    engine.collection().map((o) => o.id),
    [a.id, loose.id, f.id],
  )
  assert.equal(engine.hit({ x: 40, y: -20 }).id, f.id)
  assert.equal(engine.hit({ x: 40, y: -20 }, true), undefined)
  engine.down(event(40, -20))
  engine.motion(event(280, -20))
  engine.up(event(280, -20))
  assert.equal(engine.scene.map.get(a.id).x, 280)
  assert.equal(engine.scene.map.get(loose.id).a.x, 252)
  assert.equal(engine.scene.map.get(b.id).frameId, null)
  assert.equal(ends(edge, engine.scene.map)[0].x >= 280, true)
  engine.nudge(1, 1, true)
  assert.equal(engine.scene.map.get(b.id).x, 280)
  assert.equal(engine.scene.map.get(a.id).x, 290)
  const saved = editor(JSON.parse(JSON.stringify(engine.page.items)))
  saved.select([f.id])
  assert.deepEqual(
    saved.collection().map((o) => o.id),
    [a.id, loose.id, f.id],
  )
})
test('A member can enter and leave, resizing does not scale it and removing the frame leaves it intact', () => {
  const f = frame(0, 0, 220, 200, 'Accounts'),
    a = make('rect', 300, 40, 40, 40, 'A')
  const e = editor([f, a])
  e.select([a.id])
  e.patch({ x: 100 })
  assert.equal(e.selected[0].frameId, f.id)
  e.select([f.id])
  e.patch({ x: 10, y: 30 })
  assert.equal(e.scene.map.get(a.id).x, 110)
  assert.equal(e.scene.map.get(a.id).y, 70)
  e.patch({ w: 70 })
  assert.equal(e.scene.map.get(a.id).frameId, null)
  assert.equal(e.scene.map.get(a.id).w, 40)
  e.patch({ w: 180 })
  assert.equal(e.scene.map.get(a.id).frameId, f.id)
  e.select([a.id])
  e.patch({ x: 345 })
  assert.equal(e.selected[0].frameId, null)
  e.undo()
  e.select([f.id])
  globalThis.matchMedia = () => ({ matches: true })
  try {
    e.remove()
  } finally {
    delete globalThis.matchMedia
  }
  assert.equal(e.page.items.length, 1)
  assert.equal(e.page.items[0].id, a.id)
  assert.equal(e.page.items[0].frameId, undefined)
  e.undo()
  assert.equal(e.scene.map.get(a.id).frameId, f.id)
})
test('Frame selection wraps only the selected items. Duplicate keeps its own children and connections.', () => {
  const a = make('rect', 30, 30, 50, 50, 'One'),
    b = make('rect', 190, 30, 50, 50, 'Two'),
    other = make('rect', 100, 30, 50, 50)
  const link = connect(a, b)
  const e = editor([a, b, other, link])
  e.reveal = () => {}
  e.select([a.id, b.id])
  e.frameSelection()
  const f = e.selected[0]
  assert.equal(e.collection().length, 4)
  assert.equal(e.scene.map.get(other.id).frameId, null)
  e.paste(e.collection())
  assert.equal(e.selected.length, 1)
  const copy = e.selected[0]
  assert.notEqual(copy.id, f.id)
  const parts = e.collection()
  assert.equal(parts.length, 4)
  assert.equal(parts[0].frameId, copy.id)
  assert.equal(parts[2].a.id, parts[0].id)
  assert.equal(parts[2].b.id, parts[1].id)
  e.patch({ x: 700 })
  assert.equal(e.scene.map.get(a.id).x, 30)
  assert.equal(e.scene.map.get(parts[0].id).x > 700, true)
  e.select([f.id])
  assert.equal(e.collection().length, 4)
})
test('Nested frames follow the outer frame once, support rotation and respect locks', () => {
  const big = frame(0, 0, 500, 410, 'Library'),
    small = frame(100, 100, 200, 200, 'Pages')
  const child = make('rect', 165, 140, 40, 40)
  const e = editor([child, small, big])
  assert.equal(e.scene.map.get(child.id).frameId, small.id)
  assert.equal(e.scene.map.get(small.id).frameId, big.id)
  e.select([big.id])
  const destination = turn(center(child), center(big), 90)
  e.patch({ r: 90 })
  assert.deepEqual(center(e.scene.map.get(child.id)), destination)
  e.nudge(1, 0, true)
  assert.equal(center(e.scene.map.get(child.id)).x, destination.x + 10)
  e.patch({ lock: true })
  e.nudge(1, 0, true)
  assert.equal(center(e.scene.map.get(child.id)).x, destination.x + 10)
  assert.equal(e.collection().length, 3)
})
test('Frame title is legible on dark fill, editable and included in SVG with no dashed boundary', () => {
  const f = frame(30, 60, 320, 200, 'Name')
  const a = make('rect', 150, 110, 40, 40, 'Object')
  const e = editor([f, a])
  e.select([f.id])
  e.patch({ label: 'Checkout\n  &   orders', fill: '#172554' })
  const o = e.selected[0],
    title = frameTitle(o, 'Sans-serif')
  assert.equal(o.ink, '#ffffff')
  assert.equal(o.label, 'Checkout & orders')
  assert.equal(e.scene.map.get(a.id).fill, a.fill)
  assert.equal(title.x, f.x)
  assert.ok(title.y + title.h < f.y)
  assert.equal(e.scene.extents.get(f.id).y, title.y)
  const svg = vector(e.page)
  assert.match(svg, /Checkout &amp; orders/)
  assert.doesNotMatch(svg, /stroke-dasharray/)
  assert.ok(svg.indexOf('Checkout') < svg.indexOf('Object'))
  assert.ok(
    frameTitle(
      { ...o, label: 'This is a long frame name that should truncate', w: 110 },
      'Serif',
    ).text.endsWith('…'),
  )
  e.undo()
  assert.equal(e.selected[0].label, 'Name')
})
test('Explicit frame selection can collect objects from two smaller frames while preserving nested blocks', () => {
  const left = frame(0, 0, 250, 200, 'Left')
  const right = frame(420, 0, 250, 200, 'Right')
  const a = make('rect', 100, 40, 40, 80)
  const b = make('rect', 520, 40, 40, 80)
  const other = make('ellipse', 166, 56, 20, 20)
  const e = editor([left, right, a, b, other])
  e.reveal = () => {}
  e.select([a.id, b.id])
  e.frameSelection()
  const wrapper = e.selected[0]
  assert.deepEqual(
    e.collection().map((o) => o.id),
    [a.id, b.id, wrapper.id],
  )
  assert.equal(e.scene.map.get(other.id).frameId, left.id)
  e.patch({ y: 340 })
  assert.ok(e.scene.map.get(a.id).y > 340)
  assert.ok(e.scene.map.get(b.id).y > 340)
  assert.equal(e.scene.map.get(other.id).y, other.y)
  e.select([left.id, right.id])
  e.frameSelection()
  assert.equal(e.scene.map.get(other.id).frameId, left.id)
  assert.equal(e.scene.map.get(left.id).frameId, e.selected[0].id)
  assert.equal(e.collection().length, 4)
})

test('A preview highlights a column without writing edits to the page, history or export', () => {
  const e = editor()
  e.setTool('entity')
  const pos = { x: 487, y: 320 }
  const a = e.create('entity', e.drawBox(pos, pos))
  assert.deepEqual(center(a), pos)
  const svg = vector(e.page)
  e.previewTable([a], a.id, a.fields[0].id)
  assert.equal(e.tablePreview.map.get(a.id), a)
  assert.equal(e.tablePreview.focus.field, a.fields[0].id)
  assert.equal(e.scene.map.has(a.id), false)
  assert.equal(e.page.items.length, 0)
  assert.equal(vector(e.page), svg)
  e.previewTable()
  assert.equal(e.tablePreview, undefined)
  assert.equal(e.history.undo.length, 0)
})

test('Column selection stays aligned with connector anchors after scaling and rotating a table', () => {
  const a = table('users', 40, 50, [field('id'), field('name'), field('age')])
  const e = editor([a])
  for (const h of [a.h, 152, 300])
    for (const r of [0, 36, 90, -180]) {
      const item = { ...a, h, r }
      for (const end of anchors(item).filter((x) => x.field)) {
        assert.equal(
          e.fieldIndex(item, end),
          item.fields.findIndex((f) => f.id === end.field),
        )
      }
      assert.equal(e.fieldIndex(item, turn({ x: item.x + 20, y: item.y + 10 }, center(item), r)), -1)
    }
})

test('Editing a long sticky keeps its paper width and undo restores its previous size', () => {
  const note = sticky(30, 40, 'Short')
  const e = editor([note])
  e.select([note.id])
  e.patch({ label: 'Review\n'.repeat(12) + 'Finish', fill: '#ffb6ca' })
  assert.ok(e.selected[0].h > note.h)
  assert.equal(e.selected[0].w, note.w)
  assert.match(vector(e.page), />Finish<\/text>/)
  e.undo()
  assert.deepEqual(e.selected[0], note)
})

test('Drawing a relation in either direction uses the primary key as the source', () => {
  const users = table('users', 0, 0)
  const orders = table('orders', 500, 0, [field('id', 'UUID', { pk: true }), field('user_id')])
  for (const reverse of [false, true]) {
    const e = editor([users, orders])
    e.setTool('connector')
    const points = [event(252, 49), event(500, 75)]
    if (reverse) points.reverse()
    e.down(points[0])
    e.motion(points[1])
    e.up(points[1])
    const link = e.selected[0]
    assert.equal(link.a.field, users.fields[0].id)
    assert.equal(link.b.field, orders.fields[1].id)
    assert.equal(link.arrow, 'One to many')
    e.undo()
    assert.equal(e.page.items.length, 2)
  }
})

const cardMeasure = (s) => s.length * 7
const boardEditor = (items) => editor(arrangeCards(items, cardMeasure))
const childCard = (s, title) => ({ ...card(0, 0, title), stackId: s.id })
const dragBoard = (e, x, y, tx, ty) => {
  e.down(event(x, y))
  e.motion(event(tx, ty))
  e.up(event(tx, ty))
}
test('Card mode sits below notes with distinct shortcuts and fixed initial widths', () => {
  assert.equal(rail.flat().indexOf('cards'), rail.flat().indexOf('note') + 1)
  assert.deepEqual(groups.cards.options, ['card', 'stack'])
  const e = editor()
  for (const [shift, kind, w] of [
    [false, 'card', 240],
    [true, 'stack', 264],
  ]) {
    assert.equal(toolShortcut('k', shift), kind)
    e.setTool(kind)
    const target = { x: 130, y: 240 }
    const item = e.create(kind, e.drawBox({ x: 0, y: 0 }, target))
    assert.deepEqual(center(item), target)
    assert.equal(item.w, w)
  }
})
test('Card previews wrap and truncate without altering full content, and keep labels inside the card', () => {
  const description = 'Long preview '.repeat(100)
  const note = card(
    0,
    0,
    'Long title '.repeat(20),
    'Cyan',
    description,
    parseLabels('UX, UX, ,Product, Research, Customer experience'),
  )
  const layout = cardLayout(note, cardMeasure)
  assert.equal(layout.title.length, 2)
  assert.equal(layout.description.length, 3)
  assert.ok(layout.description[2].endsWith('…'))
  assert.equal(note.description, description)
  assert.equal(note.labels.length, 4)
  assert.ok(layout.more > 0)
  assert.ok(layout.chips.every((c) => c.x + c.w <= 226))
  assert.equal(cardColors.length, 8)
  const svg = vector(page('board', arrangeCards([note], cardMeasure)))
  assert.match(svg, /UX<\/text>/)
  assert.match(svg, /…/)
  assert.doesNotMatch(svg, /NaN|undefined/)
})
test('Stack actions preserve focus by waiting for release, and support cancel and collapse', () => {
  const s = stack(0, 0)
  const e = boardEditor([s])
  let edited
  e.editText = (o) => (edited = o)
  e.reveal = () => {}
  e.down(event(130, 70))
  assert.equal(e.page.items.length, 1)
  e.up(event(310, 70))
  assert.equal(e.page.items.length, 1)
  e.down(event(130, 70))
  e.up(event(130, 70))
  assert.equal(edited.stackId, s.id)
  assert.equal(e.scene.map.get(s.id).count, 1)
  e.down(event(20, 20))
  e.up(event(20, 20))
  assert.equal(e.scene.visible.length, 1)
  assert.equal(e.scene.map.get(s.id).h, 46)
  assert.doesNotMatch(vector(e.page), /Untitled card/)
  e.undo()
  assert.equal(e.scene.visible.length, 2)
  assert.match(vector(e.page), /Untitled card/)
})
test('Reorder, transfer, detach and undo work with unequal card heights', () => {
  const s = stack(0, 0),
    t = stack(340, 0)
  const a = childCard(s, 'Alpha'),
    b = childCard(s, 'Beta')
  const e = boardEditor([s, t, a, b])
  e.select([a.id])
  e.patch({ description: 'Long description '.repeat(12), labels: ['Design'] })
  const first = e.scene.map.get(a.id),
    second = e.scene.map.get(b.id)
  assert.equal(first.x, 12)
  assert.equal(second.y, first.y + first.h + 8)
  assert.equal(e.scene.map.get(s.id).h, second.y + second.h + 48)
  dragBoard(e, 45, second.y + 15, 45, 52)
  assert.deepEqual(
    stackCards(e.page.items, s.id).map((o) => o.label),
    ['Beta', 'Alpha'],
  )
  dragBoard(e, 55, 73, 400, 56)
  assert.equal(e.scene.map.get(b.id).stackId, t.id)
  assert.equal(e.scene.map.get(s.id).count, 1)
  assert.equal(e.scene.map.get(t.id).count, 1)
  dragBoard(e, 400, 66, 730, 280)
  assert.equal(e.scene.map.get(b.id).stackId, undefined)
  assert.equal(e.scene.map.get(t.id).count, 0)
  e.undo()
  assert.equal(e.scene.map.get(b.id).stackId, t.id)
  e.undo()
  assert.equal(e.scene.map.get(b.id).rank, 0)
  e.undo()
  assert.equal(e.scene.map.get(b.id).rank, 1)
})
test('Stack moves, clones, nests inside a frame, and releases its cards when removed', () => {
  const s = stack(0, 0),
    a = childCard(s, 'Design'),
    b = childCard(s, 'Research')
  const e = boardEditor([s, a, b])
  dragBoard(e, 90, 16, 190, 116)
  assert.equal(e.scene.map.get(a.id).x, 112)
  assert.equal(e.scene.map.get(b.id).y, 208)
  e.paste(e.collection(), { x: 680, y: 100 })
  const duplicate = e.selected[0]
  assert.equal(e.selected.length, 1)
  assert.equal(duplicate.kind, 'stack')
  assert.equal(stackCards(e.page.items, duplicate.id).length, 2)
  assert.equal(stackCards(e.page.items, s.id).length, 2)
  e.undo()
  const f = frame(30, 30, 470, 460, 'Sprint')
  e.commit([...e.page.items, f], [f.id])
  assert.equal(e.scene.map.get(s.id).frameId, f.id)
  assert.equal(e.expanded().size, 4)
  e.patch({ x: 80 })
  assert.equal(e.scene.map.get(a.id).x, 162)
  e.select([s.id])
  globalThis.matchMedia = () => ({ matches: true })
  try {
    e.remove()
  } finally {
    delete globalThis.matchMedia
  }
  assert.equal(e.scene.map.get(a.id).stackId, undefined)
  assert.equal(e.scene.map.get(a.id).label, 'Design')
  e.undo()
  assert.equal(e.scene.map.get(a.id).stackId, s.id)
})

test('Duplicating an individual stacked card inserts after the source and detach avoids neighboring stacks', () => {
  const a = stack(0, 0),
    b = stack(288, 0)
  const first = childCard(a, 'First'),
    next = childCard(a, 'Next')
  const e = boardEditor([a, b, first, next])
  e.reveal = () => {}
  e.select([first.id])
  e.paste(e.collection())
  const copy = e.selected[0]
  assert.notEqual(copy.id, first.id)
  assert.equal(copy.stackId, a.id)
  assert.equal(copy.rank, 1)
  assert.equal(e.scene.map.get(next.id).rank, 2)
  e.moveCard(copy, 0)
  const detached = e.selected[0]
  assert.equal(detached.stackId, undefined)
  assert.ok(
    ![a, b].some(
      (s) =>
        detached.x < s.x + s.w &&
        detached.x + detached.w > s.x &&
        detached.y < s.y + s.h &&
        detached.y + detached.h > s.y,
    ),
  )
  e.undo()
  assert.equal(e.selected[0].rank, 1)
})

test('Board backup preserves stack order, color, labels and long descriptions', async () => {
  const owner = stack(0, 0, 'Sprint')
  const first = {
    ...childCard(owner, 'Task'),
    tone: 'Rose',
    labels: ['Research'],
    description: 'Testing '.repeat(140),
  }
  const e = boardEditor([owner, first])
  const data = {
    format: 'concept-library',
    version: 1,
    docs: [],
    folders: [],
    templates: [{ name: 'Board', pages: [e.page] }],
  }
  const load = () => importData(new Blob([JSON.stringify(data)]))
  const restored = (await load()).templates[0].pages[0]
  assert.deepEqual(restored, JSON.parse(JSON.stringify(e.page)))
  e.page.items[1].stackId = first.id
  await assert.rejects(load)
})

test('Stack palette uses matching card shades in the canvas export', () => {
  const s = stack(0, 0)
  const c = childCard(s, 'Research')
  const e = boardEditor([s, c])
  e.select([s.id])
  assert.equal(cardTone(s).name, 'Slate')
  for (const tone of cardColors) {
    e.patch({ tone: tone.name })
    const svg = vector(e.page)
    assert.ok(svg.includes(tone.stackLight))
    assert.equal(cardTone(e.scene.map.get(c.id), e.selected[0]), tone)
    assert.ok(svg.includes(tone.light))
  }
  e.undo()
  assert.equal(e.selected[0].tone, 'Rose')
  e.select([c.id])
  e.patch({ tone: 'Blue' })
  assert.ok(vector(e.page).includes(cardTone(c).light))
  e.select([s.id])
  e.patch({ tone: 'Rose' })
  assert.ok(vector(e.page).includes(cardTone(e.selected[0]).light))
  e.moveCard(e.scene.map.get(c.id), 0)
  assert.ok(vector(e.page).includes(cardTone(c).light))
})
test('Opening a card selects it without starting inline editing, and ignores locked cards and stacks', () => {
  const s = stack(0, 0)
  const c = childCard(s, 'Research')
  const e = boardEditor([s, c])
  let opened = []
  e.hooks.card = (item) => opened.push(item)
  e.openCard(s)
  e.openCard({ ...c, lock: true })
  e.openCard(c)
  assert.deepEqual(opened, e.selected)
  assert.equal(opened[0].id, c.id)
  assert.equal(e.editor, undefined)
})
test('Autosaved card changes reflow a stack and undo as one session', () => {
  const s = stack(0, 0)
  const a = childCard(s, 'First')
  const b = childCard(s, 'Second')
  const e = boardEditor([s, a, b])
  const before = e.page.items
  const session = Symbol()
  e.select([a.id])
  e.patch({ label: 'Reviewed' }, session)
  e.patch({ description: '## Study\n\n- [x] **Check** [details](https://example.org)' }, session)
  e.patch({ labels: ['UX'] }, session)
  const changed = e.scene.map.get(a.id)
  assert.equal(e.history.undo.length, 1)
  assert.equal(cardLayout(changed, cardMeasure).description.join(' '), 'Study Check details')
  assert.ok(e.scene.map.get(b.id).y > before[2].y)
  e.patch({ label: 'Review again' }, Symbol())
  e.undo()
  assert.equal(e.selected[0].label, 'Reviewed')
  e.undo()
  assert.deepEqual(e.page.items, before)
  e.undo(true)
  assert.equal(e.selected[0].description, changed.description)
  assert.deepEqual(e.selected[0].labels, ['UX'])
})

test('Choosing each flow symbol previews and commits the correct dimensions, ports and one undo step', () => {
  for (const kind of symbolKeys) {
    const source = make('process', 300, 210, 190, 80)
    const e = editor([source])
    e.w = 1200
    e.h = 900
    e.select([source.id])
    for (const side of ['top', 'right', 'bottom', 'left']) {
      e.previewStep(side)
      e.previewStep(side, kind)
      const { next, link } = e.preview
      assert.equal(e.page.items.length, 1)
      assert.equal(next.kind, kind)
      assert.equal(next.w, kind === source.kind ? source.w : symbols[kind].w)
      assert.equal(next.h, kind === source.kind ? source.h : symbols[kind].h)
      assert.equal(link.a.side, side)
      assert.equal(link.b.id, next.id)
      assert.equal(link.sw, 1)
      assert.equal(next.sw, 1)
      const gap = { top: source.y - next.y - next.h, bottom: next.y - source.y - source.h,
        left: source.x - next.x - next.w, right: next.x - source.x - source.w }
      assert.equal(gap[side], 88)
      assert.deepEqual(link.b, anchors(next).find(a => a.side === link.b.side))
      e.addStep(side, kind)
      assert.deepEqual(e.page.items, [source, link, next])
      e.undo()
      assert.deepEqual(e.page.items, [source])
    }
  }
})

test('Paired swatches update both colors in one undo, preserving customized widths', async () => {
  const { colorPairs } = await import('../src/colors.ts')
  const box = make('rect', 0, 0, 80, 80)
  const thick = make('ellipse', 150, 0, 80, 80, '', { sw: 5 })
  const e = editor([box, thick])
  e.select([box.id, thick.id])
  const { fill, color } = colorPairs.find(p => p.name === 'Cyan')
  e.patch({ fill, color })
  assert.deepEqual(e.selected.map(o => [o.fill, o.color, o.sw]), [
    ['#cffafe', '#22d3ee', 1], ['#cffafe', '#22d3ee', 5],
  ])
  e.undo()
  assert.deepEqual(e.page.items, [box, thick])
})

test('New drawing objects default to a one pixel stroke', () => {
  const e = editor()
  for (const kind of ['rect', 'ellipse', 'text', 'frame', 'note', 'entity', 'mind', ...symbolKeys]) {
    assert.equal(e.create(kind, { x: 0, y: 0, w: 120, h: 80 }).sw, 1)
  }
})

test('Text follows the surface until a picker override and returns to automatic on reset', async () => {
  const { labelInk } = await import('../src/render.ts')
  const e = editor()
  const text = e.create('text', { x: 0, y: 0, w: 100, h: 40 })
  const canvas = editor([text])
  canvas.select([text.id])
  const ink = dark => labelInk(canvas.selected[0], dark)
  assert.equal(ink(false), '#202942')
  assert.equal(ink(true), '#eef0f7')
  canvas.patch({ ink: '#202942', customInk: true })
  assert.equal(ink(true), '#202942')
  canvas.patch({ fill: '#020617' })
  assert.equal(ink(true), '#202942')
  canvas.patch({ customInk: false })
  assert.equal(ink(false), '#ffffff')
  canvas.patch({ fill: 'none' })
  assert.equal(ink(true), '#eef0f7')
  canvas.page.paper = '#111111'
  assert.equal(canvas.darkPaper, true)
})

test('Connectors follow facing sides and retain a valid perpendicular approach', () => {
  const a = make('rect', 0, 0, 100, 80), b = make('rect', 250, -200, 100, 80)
  const o = wire(anchors(a)[1], anchors(b)[3])
  const map = new Map([[a.id, a], [b.id, b]])
  assert.deepEqual(linkPoints(o, map), [{x:100,y:40},{x:300,y:40},{x:300,y:-120}])
  for (const [x,y,s,t] of [[0,-300,2,3],[0,300,3,2],[-300,0,0,1],[300,0,1,0]]) {
    Object.assign(b,{x,y})
    assert.deepEqual(ends(o,map), [anchors(a)[s],anchors(b)[t]].map(({x,y}) => ({x,y})))
  }
})

test('Outer and inner elbow grips reroute without detaching and can be undone', () => {
  const a = make('rect', 0, 0, 100, 80), b = make('rect', 400, 100, 100, 80)
  const o = connect(a,b)
  for (const [i,dx,dy] of [[0,0,40],[1,30,0],[2,0,-45]]) {
    const e = editor([a,b,o])
    e.select([o.id])
    const {x,y} = e.wireGrips(o)[i].point
    e.down(event(x,y))
    e.motion(event(x+dx,y+dy))
    e.up(event(x+dx,y+dy))
    const next = e.selected[0]
    const pts = linkPoints(next,e.scene.map)
    assert.deepEqual(ends(next,e.scene.map),ends(o,e.scene.map))
    assert.ok(pts.some((p,j) => j && (dx ? p.x === x + dx && pts[j-1].x === p.x : p.y === y + dy && pts[j-1].y === p.y)))
    e.undo()
    assert.equal(e.page.items.at(-1).tracks,undefined)
  }
})

test('Dragging text snaps along the path or moves freely and exports a transparent gap', async () => {
  const { labelPoint } = await import('../src/connectors.ts')
  const o = wire({x:0,y:0},{x:300,y:0},{label:'Status', startTip:'Diamond',endTip:'Triangle'})
  const e = editor([o])
  e.select([o.id])
  e.down(event(150,0))
  e.motion(event(90,5))
  e.up(event(90,5))
  assert.deepEqual(labelPoint(e.selected[0],e.scene.map),{x:90,y:0})
  e.down(event(90,0))
  e.motion(event(110,60))
  e.up(event(110,60))
  assert.deepEqual(labelPoint(e.selected[0],e.scene.map),{x:110,y:60})
  e.undo()
  const svg = vector(e.page)
  assert.match(svg,/clip-rule="evenodd"/)
  assert.match(svg,/M0 0L8 -5L16 0L8 5Z/)
  assert.match(svg,/M0 0L12 -6V6Z/)
})

test('Corner modes have distinct geometry and labels follow the rendered path', async () => {
  const { labelPoint } = await import('../src/connectors.ts')
  const map = new Map()
  const o = wire({x:0,y:0,side:'right'},{x:200,y:200,side:'top'})
  const paths = new Set()
  for (const corner of ['Sharp','Rounded','Curved']) {
    o.corner = corner
    paths.add(connector(o,map))
    const p = labelPoint(o,map)
    assert.ok(Math.abs(p.x+p.y-200)<0.01)
    assert.ok(Math.abs(p.y - ({Sharp:0,Rounded:4,Curved:25})[corner]) < 0.01)
  }
  assert.equal(paths.size,3)
})

test('Automatic label contrast samples the frame under a movable connector label', async () => {
  const {surfaceDark} = await import('../src/render.ts')
  const f = make('frame', 0, 0, 400, 100, '', {fill:'#ffffff'})
  const o = wire({x:20,y:50},{x:360,y:50},{label:'Approved'})
  const map = new Map([[f.id,f],[o.id,o]])
  assert.equal(surfaceDark(o,map,true), false)
  o.labelOffset = {x:0,y:100}
  assert.equal(surfaceDark(o,map,true), true)
})

test('Arrange aligns rotated visual bounds to each edge and center on both axes', () => {
  for (const [axis, size] of [['x', 'w'], ['y', 'h']]) {
    for (const [action, factor] of [['start', 0], ['center', 0.5], ['end', 1]]) {
      const a = make('rect', 40, 60, 120, 50, '', { r: 35 })
      const b = make('rect', 280, 320, 70, 35)
      const e = editor([a, b])
      e.select([a.id, b.id])
      e.arrange(axis, action)
      const aim = rotated(a)[axis] * (1 - factor) + (b[axis] + b[size]) * factor
      for (const box of e.selected.map(rotated))
        assert.ok(Math.abs(box[axis] + box[size] * factor - aim) < 1e-6)
    }
  }
})

test('Distribution fixes the endpoints, skips locked objects, and spaces unequal widths and heights', () => {
  for (const [axis, size] of [['x', 'w'], ['y', 'h']]) {
    const a = make('rect', 0, 0, 80, 40)
    const b = make('rect', 120, 110, 50, 90)
    const c = make('rect', 540, 430, 40, 55)
    const locked = make('rect', 360, 250, 30, 30, '', { lock: true })
    const e = editor([c, b, locked, a])
    e.select([c.id, b.id, locked.id, a.id])
    e.arrange(axis, 'distribute')
    const middle = e.scene.map.get(b.id)
    assert.equal(middle[axis] - a[size], c[axis] - middle[axis] - b[size])
    for (const item of [a, c, locked]) assert.equal(e.scene.map.get(item.id)[axis], item[axis])
    e.undo()
    assert.equal(e.scene.map.get(b.id)[axis], b[axis])
    e.undo(true)
    assert.equal(e.scene.map.get(b.id)[axis], middle[axis])
  }
})

test('Frames carry contents once, groups keep offsets and connectors stay attached', () => {
  const f = frame(400, 240, 200, 170, 'Group')
  const inside = make('rect', 420, 265, 40, 40)
  const a = make('rect', 25, 20, 60, 50, '', { group: 'pair' })
  const b = make('rect', 125, 50, 60, 50, '', { group: 'pair' })
  const edge = connect(b, inside)
  const e = editor([f, inside, a, b, edge])
  e.select([f.id, inside.id, a.id, b.id, edge.id])
  e.arrange('y', 'start')
  assert.deepEqual([a, b, f, inside].map(o => e.scene.map.get(o.id).y), [20, 50, 20, 45])
  assert.equal(e.scene.map.get(edge.id).b.id, inside.id)
  e.arrange('y', 'end')
  assert.equal(e.scene.map.get(b.id).y - e.scene.map.get(a.id).y, 30)
})

test('Lists number logical lines, retain raw text, export markers and toggle off', () => {
  const label = 'long line of wrapped words\nNext'
  const o = text(0, 0, 90, 32, label)
  const e = editor([o])
  e.select([o.id])
  e.patch({ listStyle: 'number' })
  const next = e.selected[0]
  const layout = canvasTextLayout(next, next.label, e.page.typography)
  assert.ok(next.h > o.h)
  assert.deepEqual(layout.markers.map(m => m.text), ['1.', '2.'])
  assert.ok(layout.markers[1].row > 1)
  assert.match(vector(e.page), />2\.<\/text>/)
  e.patch({ listStyle: 'bullet' })
  assert.equal(vector(e.page).split('•').length, 3)
  e.patch({ listStyle: undefined })
  assert.equal(e.selected[0].label, label)
  assert.doesNotMatch(vector(e.page), /•/)
})

test('Manual backup writes a restorable library including the list style', async () => {
  const o = text(0, 0, 250, 100, 'Alpha\nBeta')
  o.listStyle = 'number'
  const library = { docs: [{ id: 'source', name: 'Test', folder: '', pages: [page('Test', [o])] }], templates: [], folders: [] }
  let result, closed
  globalThis.window = {
    showSaveFilePicker: async () => ({
      createWritable: async () => ({
        write: async data => { result = data },
        close: async () => { closed = true },
      }),
    }),
  }
  try {
    await saveBackupAs(library)
  } finally {
    delete globalThis.window
  }
  assert.equal(closed, true)
  const restored = await importData(new File([result], 'backup.concept'))
  assert.notEqual(restored.docs[0].id, 'source')
  const copy = restored.docs[0].pages[0].items[0]
  assert.equal(copy.listStyle, 'number')
  assert.equal(copy.label, o.label)
})

test('All endpoint styles round-trip and render at both ends of a connector', async () => {
  const {tipStyles, markers} = await import('../src/lineStyles.ts')
  assert.equal(tipStyles.length, 36)
  const wires = tipStyles.map((style, i) => wire({x:0,y:i*50},{x:300,y:i*50},
    {startTip:style,endTip:style,sw:3,dash:'dotted',labelPill:true,label:'Yes'}))
  const payload = {version:1,format:'concept-library',folders:[],docs:[],
    templates:[{name:'Endpoints',pages:[page('Line ends',wires)]}]}
  const restored = (await importData(new Blob([JSON.stringify(payload)]))).templates[0].pages[0]
  assert.deepEqual(restored.items.map(o => o.startTip), tipStyles)
  for (const o of restored.items) {
    const svg = vector(page('Wire',[o]))
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
    assert.match(svg,/stroke-dasharray="0 /)
    assert.match(svg,/stroke="#d1d7e2"/)
    const marker = markers[o.endTip]
    if (marker.path) assert.equal(svg.split('d="' + marker.path + '"').length, 3, o.endTip)
  }
})

test('Diamond, circle and dot attach by their center, including on rotated lines', () => {
  for (const [style,offset] of [['Diamond',8],['Circle',5],['Dot',5]]) {
    const o = wire({x:20,y:30},{x:20,y:230},{startTip:style,endTip:style,route:'Straight'})
    const svg = vector(page('Anchors',[o]))
    for (const [y,angle] of [[30,90],[230,-90]]) {
      assert.ok(svg.includes('translate(20 '+y+') rotate('+angle+') scale(1)" opacity="1"><g transform="translate(-'+offset+' 0)'), style)
    }
  }
})

test('Wire patterns, label backgrounds and editing respect old files and undo', async () => {
  const { Paint } = await import('../src/render.ts')
  const o = wire({x:0,y:0},{x:200,y:0},{label:'Go',dash:true})
  const e = editor([o])
  const before = vector(e.page)
  assert.match(before,/stroke-dasharray="7 5"/)
  assert.doesNotMatch(before,/#d1d7e2/)
  e.select([o.id])
  e.patch({labelPill:true,dash:'dotted',sw:2})
  const after = vector(e.page)
  assert.match(after,/stroke-dasharray="0 5.2"/)
  assert.match(after,/stroke="#d1d7e2"/)
  const p = new Paint()
  e.scene.paint(p,undefined,o.id,1,'Draft')
  assert.doesNotMatch(p.svg.join(''),/<text|#d1d7e2/)
  assert.match(p.svg.join(''),/label-gap/)
  e.undo()
  assert.equal(vector(e.page),before)
  e.patch({dash:false})
  assert.doesNotMatch(vector(e.page),/stroke-dasharray/)
})

test('Independent marker sizes survive stroke edits, swapping, undo and export', () => {
  const w = wire({x:10,y:20},{x:210,y:20},{route:'Straight',startTip:'Diamond',startSize:150,endSize:75})
  const e = editor([w])
  e.select([w.id])
  e.patch({sw:6})
  const svg = vector(e.page)
  assert.match(svg,/translate\(10 20\) rotate\(0\) scale\(1.5\)/)
  assert.match(svg,/translate\(210 20\) rotate\(180\) scale\(0.75\)/)
  e.swapMarkers()
  const changed = e.selected[0]
  assert.deepEqual([changed.startTip,changed.startSize,changed.endTip,changed.endSize],['Arrow',75,'Diamond',150])
  assert.deepEqual([changed.a,changed.b,changed.sw],[w.a,w.b,6])
  e.undo()
  assert.equal(vector(e.page),svg)
})

test('Empty clicks and small selection boxes inside a connector bounding box miss the wire', () => {
  const o = wire({x:0,y:0},{x:200,y:200},{route:'Straight'})
  const e = editor([o])
  e.hit = () => undefined
  const select = (x,y,dx,dy) => {
    e.down(event(x,y))
    e.motion(event(x+dx,y+dy))
    e.up(event(x+dx,y+dy))
    return e.selected.length
  }
  assert.equal(select(20,150,0,0),0)
  assert.equal(select(20,150,1,1),0)
  assert.equal(select(20,150,30,10),0)
  assert.equal(select(80,110,40,0),1)
})

test('Last edited connector style survives reopening and applies to previews and every path', async () => {
  const { connectorStyle, loadConnectorStyle } = await import('../src/connectorStyle.ts')
  const original = wire({x:0,y:0},{x:150,y:0},{label:'Only here',labelAt:.2})
  const old = wire({x:0,y:50},{x:150,y:50})
  const e = editor([original,old])
  let saved
  e.hooks.saveConnectorStyle = style => saved = JSON.stringify(style)
  e.select([original.id])
  e.patch({color:'#A135B2',sw:4,dash:'dotted',corner:'Curved',labelPill:true,
    startTip:'Diamond',endTip:'Dot',startSize:175,endSize:65})
  const expected = connectorStyle(e.selected[0])
  assert.deepEqual(e.connectorDefaults,expected)
  e.swapMarkers()
  assert.equal(e.connectorDefaults.startSize,65)
  e.undo()
  assert.deepEqual(e.connectorDefaults,expected)
  e.select([old.id])
  e.patch({label:'Another label'})
  assert.deepEqual(loadConnectorStyle(saved),expected)
  assert.equal(loadConnectorStyle('invalid'),undefined)
  assert.equal(loadConnectorStyle(JSON.stringify({...expected,endSize:-100})),undefined)
  for (const [key, route] of routes) {
    const fresh = editor()
    fresh.connectorDefaults = loadConnectorStyle(saved)
    fresh.setTool(key)
    fresh.down(event(0,0))
    fresh.motion(event(250,140))
    assert.deepEqual(connectorStyle(fresh.drag.draft),expected)
    fresh.up(event(250,140))
    const link = fresh.selected[0]
    assert.deepEqual(connectorStyle(link),expected)
    assert.equal(link.route,route)
    assert.equal(link.label,'')
    assert.equal(link.labelAt,undefined)
  }
})

test('Quick flow uses the saved style and database connections keep their cardinality', async () => {
  const {connectorStyle} = await import('../src/connectorStyle.ts')
  const style = connectorStyle(wire({x:0,y:0},{x:80,y:0},{color:'#177799',dash:true,sw:3,startTip:'Dot',endTip:'Square'}))
  const node = make(symbolKeys[0],320,220,160,82,'Step')
  const e = editor([node])
  e.connectorDefaults = style
  e.w = 1200
  e.h = 900
  e.select([node.id])
  e.previewStep('right')
  e.addStep('right')
  assert.deepEqual(connectorStyle(e.page.items[1]),style)
  const db = editor([table('a',0,0), table('b',500,230)])
  db.connectorDefaults = style
  db.setTool('connector')
  db.down(event(252,49))
  db.motion(event(500,279))
  db.up(event(500,279))
  assert.equal(db.selected[0].arrow,'One to many')
  assert.equal(db.selected[0].startTip,undefined)
  assert.equal(db.selected[0].color,style.color)
})

test('Each shape, symbol, text, sticky note, frame, table, mind map, card and stack tool restores only its own style across documents', async () => {
  const {styleTools,toolStyle,loadToolStyles} = await import('../src/toolStyle.ts')
  const box = {x:10,y:20,w:250,h:110}
  const src = editor()
  for (const kind of ['note', 'frame', 'entity', 'mind', 'card', 'stack']) assert.ok(styleTools.has(kind))
  const items = [...styleTools].map(kind => src.create(kind,box))
  const e = editor(items)
  const expected = new Map()
  let raw
  e.hooks.saveToolStyles = styles => raw = JSON.stringify(Object.fromEntries(styles))
  items.forEach((item,i) => {
    e.select([item.id])
    e.patch({fill:'#ffeecc',color:'#334455',sw:i+1,radius:i,typography:i%2?'Mono':'Serif',
      font:14+i,weight:i%2?600:450,ink:'#224466',customInk:true})
    expected.set(item.kind,toolStyle(e.selected[0]))
    e.patch({label:'Private label'})
  })
  const reopened = editor()
  reopened.toolDefaults = loadToolStyles(raw)
  assert.deepEqual(reopened.toolDefaults,expected)
  for (const [kind,style] of expected) {
    const next = reopened.create(kind,{...box,x:100})
    assert.deepEqual(toolStyle(next),style)
    if (kind === 'mind') assert.equal(next.x + next.w / 2,207)
    else assert.equal(next.x,100)
    assert.notEqual(next.label,'Private label')
  }
  assert.equal(loadToolStyles('oops').size,0)
})

test('Mixed shape edits, undo and redo update each affected tool without changing other defaults', () => {
  const r = make('rect',10,10,100,100), c = make('ellipse',200,20,50,50)
  const e = editor([r,c])
  e.select([r.id,c.id])
  e.patch({sw:4})
  e.select([r.id])
  e.patch({sw:8})
  assert.equal(e.create('rect',r).sw,8)
  assert.equal(e.create('ellipse',c).sw,4)
  e.undo()
  assert.equal(e.create('rect',r).sw,4)
  e.undo(true)
  assert.equal(e.create('rect',r).sw,8)
  assert.equal(e.create('text',r).sw,1)
})

test('Each drawing tool restores its own settings on new strokes', async () => {
  const { loadBrushes } = await import('../src/brushStyle.ts')
  const e = editor(), saved = new Map()
  e.brushes = loadBrushes()
  e.hooks.saveBrush = (name, style) => saved.set(name, JSON.stringify(style))
  const names = ['pencil', 'pen', 'marker', 'highlighter']
  const styles = names.map((_, i) => ({
    color: '#abcdef'.replace('a', String(i)), sw: i + 2, alpha: (i + 1) / 4,
    smooth: i / 3, pressure: i % 2 === 1,
  }))
  for (const [i, name] of names.entries()) {
    e.setTool(name)
    e.updateBrush(styles[i])
  }
  const fresh = editor()
  fresh.brushes = loadBrushes(name => saved.get(name))
  for (const [i, name] of names.entries()) {
    fresh.setTool(name)
    fresh.down(event(0, 0))
    fresh.motion(event(100, 100))
    fresh.up(event(100, 100))
    const drawn = fresh.page.items.at(-1)
    assert.equal(drawn.brush, name)
    for (const [k, v] of Object.entries(styles[i])) assert.equal(drawn[k], v, name + ' ' + k)
  }
  saved.set('pen', '{')
  const recovered = loadBrushes(name => saved.get(name))
  assert.deepEqual(recovered.pen, loadBrushes().pen)
  assert.deepEqual(recovered.marker, styles[2])
})

test('Add card uses card preferences inside a separately styled stack and exports both', () => {
  const s = stack(0, 0), c = card(400, 0)
  const e = boardEditor([s, c])
  e.editText = e.reveal = () => {}
  e.select([c.id])
  e.patch({fill:'#123456', color:'#abcdef', sw:3, typography:'Mono', font:22, weight:700})
  e.select([s.id])
  e.patch({fill:'#eeffcc', color:'#334455', sw:2, typography:'Serif'})
  e.addCard(e.selected[0])
  const next = e.selected[0]
  assert.equal(next.stackId, s.id)
  assert.equal(next.typography, 'Mono')
  assert.equal(next.sw, 3)
  const svg = vector({...e.page, items:e.page.items.filter(i => i.id !== c.id)})
  for (const hex of ['#123456','#abcdef','#eeffcc','#334455']) assert.ok(svg.includes(hex),hex)
})

test('Shift arrow previews follow screen directions as a flowchart symbol rotates', async () => {
  const { flowSideForKey } = await import('../src/flowSteps.ts')
  for (const r of [0, 90, 180, -90]) {
    const source = make('process', 320, 220, 160, 82, 'Plan', {r})
    const engine = editor([source])
    engine.select([source.id])
    for (const [key, dx, dy] of [['ArrowUp',0,-1], ['ArrowDown',0,1], ['ArrowRight',1,0], ['ArrowLeft',-1,0]]) {
      const side = flowSideForKey(key, r)
      engine.previewStep(side, 'decision')
      const ghost = center(engine.preview.next)
      const start = center(source)
      assert.ok((ghost.x - start.x) * dx + (ghost.y - start.y) * dy > 0)
      assert.equal(engine.page.items.length, 1)
    }
    engine.previewStep()
    assert.equal(engine.preview, undefined)
  }
})

test('Keyboard flow confirmation edits the new label and returns focus for the next step', () => {
  const source = make('process', 320, 220, 160, 82, 'Plan')
  const e = editor([source])
  e.w = 1200
  e.h = 900
  e.select([source.id])
  let focus
  e.overlay.focus = () => focus = 'canvas'
  e.overlay.parentElement = {appendChild() {}}
  e.positionEditor = () => {}
  const original = globalThis.document
  globalThis.document = {}
  document.createElement = () => ({
    focus() { focus = 'editor' }, select() {}, remove() {}, setAttribute() {}, blur() { this.onblur() }
  })
  try {
    e.previewStep('bottom', 'decision')
    e.addStep('bottom', 'decision', true)
    assert.equal(focus, 'editor')
    const id = e.editing.id
    assert.notEqual(id, source.id)
    e.editor.value = 'Ready?'
    e.editor.onkeydown({key:'Enter', preventDefault() {}, stopPropagation() {}})
    assert.equal(focus, 'canvas')
    assert.equal(e.selected[0].label, 'Ready?')
    e.previewStep('right')
    assert.equal(e.preview.source.id, id)
  } finally {
    if (original) globalThis.document = original
    else delete globalThis.document
  }
})

test('Brush width snaps near presets and stays free above 24 through 56 px', async () => {
  const { snapBrushWidth, loadBrushes } = await import('../src/brushStyle.ts')
  for (const n of [3,7,14,24]) assert.equal(snapBrushWidth(n-.5), n)
  for (let n=24.5; n<=56; n+=.5) assert.equal(snapBrushWidth(n), n)
  assert.equal(loadBrushes(() => '{"sw":56}').pen.sw, 56)
})

test('Canvas text fits its longest line and shrinks after deletion', () => {
  const item = text(0, 0, 208, 42, 'Text')
  const e = editor([item])
  e.select([item.id])
  e.patch({label:'x'.repeat(100)})
  assert.ok(e.selected[0].w > 520)
  e.patch({label:'short\nhi'})
  const width = e.selected[0].w
  assert.ok(width < 208)
  e.patch({label:'short'})
  assert.equal(e.selected[0].w, width)
  e.patch({w:300})
  assert.equal(e.selected[0].w, 300)
})
