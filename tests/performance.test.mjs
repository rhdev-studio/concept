import assert from 'node:assert/strict'
import { test } from 'node:test'
import { card, stack, stackCards } from '../src/cards.ts'
import { relationProblem } from '../src/database.ts'
import { frame as section, sticky, text } from '../src/templates.ts'
import { center, connect, ends, field, layout, layouts, make, mindMap, move, page, shapes, stroke, table } from '../src/model.ts'

const noop = () => {}
const ctx = new Proxy({
  measureText: text => ({ width: text.length * 8 }),
  isPointInPath: () => true,
  getTransform: () => ({ a: 1, b: 0 }),
  createLinearGradient: () => ({ addColorStop: noop }),
  createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
}, { get: (target, key) => target[key] ?? noop })
const canvas = () => ({
  clientWidth: 800, clientHeight: 600, style: {},
  classList: { toggle: noop }, focus: noop, setPointerCapture: noop, addEventListener: noop,
  getBoundingClientRect: () => ({ x: 0, y: 0 }), getContext: () => ctx,
})
globalThis.document = { createElement: canvas }
globalThis.Path2D = class {
  moveTo() {}
  lineTo() {}
  quadraticCurveTo() {}
}
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
}
let reduced = false
globalThis.window = { addEventListener: noop, matchMedia: () => ({ matches: reduced }) }
const frames = new Map()
let next = 0
globalThis.requestAnimationFrame = fn => {
  frames.set(++next, fn)
  return next
}
globalThis.cancelAnimationFrame = id => frames.delete(id)
const { Engine } = await import('../src/engine.ts')
const { Scene, vector, Paint, drawStroke, editingTopic, sizeTopic, labelInk } = await import('../src/render.ts')

function setup(t) {
  const box = make('rect', -50, -25, 100, 50)
  const p = page('Tests', [box], 'Blank')
  p.camera = { x: 0, y: 0, z: 1 }
  const engine = new Engine(canvas(), canvas(), p, {
    pages: () => [p], sync: noop, edit: noop, view: noop, notify: noop,
  })
  t.after(() => {
    engine.destroy()
    frames.clear()
    reduced = false
  })
  engine.objectSnap = false
  frame()
  return engine
}
function frame(t = performance.now()) {
  assert.equal(frames.size, 1)
  const [id, fn] = frames.entries().next().value
  frames.delete(id)
  fn(t)
}
const pointer = (x, y = 0) => ({
  pointerId: 1, pointerType: 'mouse', clientX: 400 + x, clientY: 300 + y, button: 0,
})

test('Drag samples share one preview per frame, with final position committed before the next paint', t => {
  const e = setup(t)
  const original = e.scene
  e.down(pointer(0))
  e.motion(pointer(16))
  e.motion(pointer(25))
  assert.equal(e.scene, original)
  frame()
  assert.equal(e.scene.items[0].x, -25)
  assert.equal(original.items[0].x, -50)
  const preview = e.scene
  e.motion(pointer(32))
  frame()
  assert.equal(e.scene, preview)
  assert.equal(e.scene.items[0].x, -18)
  e.motion(pointer(70))
  e.up(pointer(70))
  assert.equal(e.page.items[0].x, 20)
  assert.equal(e.history.undo.length, 1)
  e.undo()
  assert.equal(e.page.items[0].x, -50)
  e.undo(true)
  assert.equal(e.page.items[0].x, 20)
})

test('Cancelling a resize discards preview geometry and queued changes', t => {
  const e = setup(t)
  e.select([e.page.items[0].id])
  e.down(pointer(50,25))
  e.motion(pointer(95,45))
  frame()
  assert.equal(e.scene.items[0].w, 145)
  e.motion(pointer(120,65))
  e.cancel()
  frame()
  assert.equal(e.scene.items[0].w, 100)
  assert.equal(e.history.undo.length, 0)
})

test('Moving across spatial cells keeps connector bounds, order and hidden descendants correct', () => {
  const a = make('rect', -50, 0, 150, 50)
  const b = make('rect', 2100, 0, 200, 50)
  const link = connect(a, b, { label: 'Label' })
  const parent = make('mind', 0, 0, 120, 30, 'Root', { fold: true })
  const child = make('mind', 180, 0, 120, 30, 'Child', { parent: parent.id })
  const rest = Array.from({length: 500}, (_, i) => make('rect', i * 100, 3000, 80, 50))
  const scene = new Scene([b, link, a, parent, child, ...rest])
  const view = scene.transformPreview(new Set([a.id, parent.id, child.id]))
  for (const dx of [2050, -1300, 5200]) {
    const moved = move(a, dx, 200)
    view.updateGeometry([moved])
    const full = new Scene(view.items)
    assert.deepEqual(view.extents, full.extents)
    const nearby = view.candidates(moved)
    assert.ok(nearby.includes(view.map.get(a.id)))
    assert.ok(nearby.includes(link))
    assert.ok(!nearby.includes(view.map.get(child.id)))
    assert.deepEqual(nearby, view.visible.filter(o => nearby.includes(o)))
  }
  assert.equal(a.x, -50)
})

test('Repeated zoom presses accumulate, direct zoom interrupts and no idle frames remain', t => {
  const e = setup(t)
  e.zoomBy(1.2)
  e.zoomBy(1.2)
  const start = e.transition.start
  frame(start + 50)
  assert.ok(e.cam.z > 1 && e.cam.z < 1.44)
  frame(start + 160)
  assert.equal(e.cam.z, 1.44)
  assert.equal(frames.size, 0)
  e.zoomTo(3)
  const point = { x: 110, y: 250 }
  const before = e.world(point)
  e.zoom(2, point)
  frame()
  assert.deepEqual(e.world(point), before)
  assert.equal(e.cam.z, 2)
  assert.equal(frames.size, 0)
})

test('Reduced motion applies zoom and fit without intermediate frames', t => {
  const e = setup(t)
  reduced = true
  e.zoomTo(2)
  assert.equal(e.cam.z, 2)
  e.fit()
  assert.equal(e.transition, undefined)
  assert.equal(e.page.camera, undefined)
  frame()
  assert.equal(frames.size, 0)
})

test('Pencil retains coalesced samples and pressure strokes keep their SVG geometry', t => {
  const e = setup(t)
  e.setTool('pencil')
  e.down(pointer(0))
  e.motion({ ...pointer(30), getCoalescedEvents: () => [pointer(10), pointer(20), pointer(30)] })
  assert.equal(e.drag.points.length, 4)
  const points = [[0,0,0.5], [10,20,0.25], [30,30,0.75]]
  const item = stroke(points, { pressure: true, sw: 2 })
  const svg = vector(page('Ink', [item]))
  assert.match(svg, /M0 0 Q0 0 5 10/)
  assert.match(svg, /M5 10 Q10 20 30 30/)
  const widths = []
  const pen = { beginPath: noop, moveTo: noop, quadraticCurveTo: noop, stroke() { widths.push(this.lineWidth) } }
  drawStroke(new Paint(pen), points, item)
  assert.deepEqual(widths, [1.4, 2 * (0.4 + 1.2 * 0.75)])
})

function sampleMap(t) {
  const e = setup(t)
  const items = mindMap('Main', [['First', 'Nested'], ['Second', 'Leaf']])
  e.open(page('Map', items, 'Blank'))
  e.select([items[0].id])
  return e
}

test('Map layout, fold and undo keep the same topic selected and settle without idle frames', t => {
  const e = sampleMap(t)
  const [, branch, nested] = e.page.items
  e.select([branch.id])
  reduced = true
  for (const mode of layouts) {
    e.changeLayout(mode)
    assert.equal(e.scene.modes.get(branch.id), mode)
    assert.equal(e.selected[0].id, branch.id)
    assert(!e.transition)
    e.patch({ fold: true })
    assert(!e.scene.extents.has(nested.id))
    e.patch({ fold: false })
    assert(e.scene.extents.has(nested.id))
    assert(!vector(e.page).includes('NaN'))
    frame()
    assert.equal(frames.size, 0)
  }
  e.changeLayout('Balanced')
  e.undo()
  assert.equal(e.scene.modes.get(branch.id), 'Tree table')
  e.undo(true)
  assert.equal(e.scene.modes.get(branch.id), 'Balanced')
  assert(!e.selected[0].cellSize)
})

test('Topic notes reserve icon space, open from the icon, and can be removed and restored', t => {
  const e = sampleMap(t)
  const [, branch] = e.page.items
  e.select([branch.id])
  e.patch({ label: 'Current inventory' })
  const w = e.selected[0].w
  e.patch({ topicNote: 'Private inventory details' })
  const item = e.selected[0]
  assert.equal(item.w, w + 24)
  const icon = { x: item.x + item.w - 21, y: center(item).y }
  assert(e.noteAt(item, icon))
  assert(!e.noteAt(item, center(item)))
  const screen = e.screen(icon)
  let opened
  e.hooks.topicNote = o => { opened = o.id }
  e.down(pointer(screen.x - 400, screen.y - 300))
  assert.equal(opened, item.id)
  assert(!vector(e.page).includes(item.topicNote))
  e.patch({ topicNote: undefined })
  assert.equal(e.selected[0].w, w)
  e.undo()
  assert.equal(e.selected[0].topicNote, item.topicNote)
  e.undo(true)
  assert.equal(e.selected[0].topicNote, undefined)
})

test('Root styles apply to existing and new children while local overrides stay local', t => {
  const e = sampleMap(t)
  const [root, branch, nested] = e.page.items
  e.changeBox('Pill')
  assert.equal(e.scene.map.get(root.id).childStyle, 'Pill')
  assert(e.page.items.slice(1).every(o => o.boxStyle === 'Pill'))
  e.select([branch.id])
  e.changeBox('Underline')
  assert.equal(e.scene.map.get(nested.id).boxStyle, 'Pill')
  assert.notEqual(labelInk(e.selected[0], true), labelInk(e.selected[0], false))
  let editing
  e.editText = (topic, row, created) => { editing = { topic, created } }
  e.addTopic()
  assert.equal(editing.topic.boxStyle, 'Pill')
  assert.equal(editing.topic.parent, branch.id)
  assert.equal(editing.created, true)
  frame()
  assert.equal(frames.size, 0)
})

test('Topic sizing adapts to typing, wraps long tokens and keeps the editor in view', t => {
  const e = sampleMap(t)
  const right = sizeTopic(e.page.items[3])
  const left = sizeTopic(e.page.items[1])
  const label = 'Track shipments approaching the warehouse'
  const draft = editingTopic(right, label, 'Sans-serif', 'Balanced')
  const reverse = editingTopic(left, label, 'Sans-serif', 'Balanced')
  assert(draft.w > right.w)
  assert.equal(draft.x, right.x)
  assert.equal(reverse.x + reverse.w, left.x + left.w)
  assert(sizeTopic({ ...draft, label: 'OK' }).w < draft.w)
  const wrapped = sizeTopic({ ...right, label: 'x'.repeat(200) })
  assert(wrapped.h > right.h && wrapped.w < 510)
  e.setCam({ x: 0, y: 0, z: 1 })
  e.reveal(draft)
  assert(e.screen({ x: draft.x + draft.w, y: draft.y }).x <= e.w - 19)
  frame()
  assert.equal(frames.size, 0)
})

const atTopic = (e, node) => {
  const p = e.screen(center(node))
  return { ...pointer(0), clientX: p.x, clientY: p.y }
}

test('Escape commits new and revised text and shape labels, with one undo per edit', t => {
  const e = setup(t)
  const create = document.createElement
  t.after(() => { document.createElement = create })
  e.overlay.parentElement = { appendChild: noop }
  document.createElement = () => ({
    style: {}, setAttribute: noop, focus: noop, select: noop, remove: noop,
    blur() { this.onblur() },
  })
  for (const kind of ['text', ...shapes, 'decision', 'process']) {
    const item = make(kind, 0, 0, 205, 120)
    e.open(page('Labels', [item]))
    const escape = { key: 'Escape', preventDefault: noop, stopPropagation: noop }
    for (const label of ['New label', 'Review\nagain']) {
      e.editText(e.page.items[0], -1, !e.page.items[0].label)
      e.editor.value = label
      e.editor.onkeydown({ ...escape, isComposing: true })
      assert.ok(e.editor)
      e.editor.onkeydown(escape)
      assert.equal(e.editor, undefined)
      assert.equal(e.page.items[0].label, label)
    }
    assert.equal(e.history.undo.length, 2)
    e.undo()
    assert.equal(e.page.items[0].label, 'New label')
    e.undo(true)
    assert.equal(e.page.items[0].label, 'Review\nagain')
  }
})

test('Option-drag duplicates only after movement, reuses one preview and selects the copy', t => {
  const e = setup(t)
  const original = e.page.items[0]
  e.select([original.id])
  const start = { ...pointer(0), altKey: true }
  e.down(start)
  e.up(start)
  assert.equal(e.history.undo.length, 0)
  e.down(start)
  e.motion({ ...pointer(24, 5), altKey: true })
  frame()
  const preview = e.scene
  assert.equal(preview.items.length, 2)
  assert.equal(e.page.items.length, 1)
  assert.equal(preview.items[0], original)
  assert.equal(preview.items[1].x, original.x + 24)
  assert.equal(e.overlay.style.cursor, 'copy')
  e.motion(pointer(55, 15))
  frame()
  assert.equal(e.scene, preview)
  e.motion(pointer(200, 30))
  e.up(pointer(200, 30))
  const copy = e.selected[0]
  assert.equal(e.page.items.length, 2)
  assert.equal(copy.id, preview.items[1].id)
  assert.notEqual(copy.id, original.id)
  assert.equal(copy.x, original.x + 200)
  assert.equal(copy.y, original.y + 30)
  assert.equal(e.history.undo.length, 1)
  e.undo()
  assert.deepEqual(e.selected, [original])
  assert.equal(e.page.items.length, 1)
  e.undo(true)
  assert.deepEqual(e.selected, [copy])
  assert.equal(e.page.items.length, 2)
})

test('Pressing Alt mid-drag copies a group with its own internal connector, leaving outside links alone', t => {
  const e = setup(t)
  const a = make('rect', -260, -70, 120, 50, 'A', { group: 'g' })
  const b = make('process', -60, -70, 120, 50, 'B', { group: 'g' })
  const other = make('ellipse', 140, -70, 120, 50, 'C')
  const edge = connect(a, b)
  const outside = connect(b, other)
  e.open(page('Group', [a, b, other, edge, outside], 'Blank'))
  e.setCam({ x: 0, y: 0, z: 1 })
  e.down(pointer(0, -45))
  e.motion(pointer(0, 5))
  frame()
  assert.equal(e.scene.map.get(b.id).y, -20)
  e.motion({ ...pointer(0, 80), altKey: true })
  e.up(pointer(0, 80))
  assert.equal(e.page.items.length, 8)
  const [left, right] = e.selected
  assert.notEqual(left.group, 'g')
  assert.equal(left.group, right.group)
  assert.equal(left.x, a.x)
  assert.equal(right.y, b.y + 125)
  assert.equal(e.scene.map.get(b.id).y, b.y)
  assert.equal(e.page.items.at(-1).a.id, left.id)
  assert.equal(e.page.items.at(-1).b.id, right.id)
  assert.equal(e.scene.map.get(outside.id).a.id, b.id)
  assert.equal(e.history.undo.length, 1)
})

test('Cancelled Option-drag leaves the canvas, selection and clipboard unchanged', t => {
  const e = setup(t)
  const original = e.page.items[0]
  e.clip = [original]
  e.down({ ...pointer(0), altKey: true })
  e.motion(pointer(100, 70))
  frame()
  e.cancel()
  frame()
  assert.deepEqual(e.scene.items, [original])
  assert.deepEqual(e.selected, [original])
  assert.deepEqual(e.clip, [original])
  assert.equal(e.history.undo.length, 0)
})

function openCanvas(e, items) {
  e.open({ ...page('Copies', items, 'Blank'), camera: { x: 0, y: 0, z: 1 } })
}

function optionDrag(e, start, end) {
  e.down({ ...start, altKey: true })
  e.motion({ ...end, altKey: true })
  e.up(end)
  return e.selected[0]
}

test('Option-drag copies text, notes, photos, ink, cards and tables without changing the original', t => {
  const e = setup(t)
  ctx.isPointInStroke = () => true
  t.after(() => delete ctx.isPointInStroke)
  for (const item of [
    text(-50, -18, 100, 36, 'Heading'),
    sticky(-90, -90, 'Reminder'),
    make('image', -40, -40, 80, 80, '', { src: 'image-data' }),
    stroke([[-50, -20], [0, 0], [50, 20]], { brush: 'highlighter' }),
    card(-120, -25, 'Plan', 'Blue', 'Notes', ['work']),
    table('orders', -126, -32),
  ]) {
    openCanvas(e, [item])
    const original = e.page.items[0]
    const copy = optionDrag(e, pointer(0), pointer(150, 110))
    assert.equal(e.page.items.length, 2, item.kind)
    assert.equal(e.scene.map.get(item.id), original)
    assert.notEqual(copy.id, item.id)
    assert.equal(copy.kind, item.kind)
    assert.equal(copy.x, original.x + 150)
    assert.equal(copy.y, original.y + 110)
    assert.equal(copy.label, item.fields ? 'orders_2' : item.label)
    for (const key of ['description', 'labels', 'points', 'src', 'fields'])
      assert.deepEqual(copy[key], item[key])
    assert.equal(e.history.undo.length, 1)
    e.undo()
    assert.deepEqual(e.page.items, [original])
    e.undo(true)
    assert.equal(e.selected[0].id, copy.id)
  }
})

test('Option-drag duplicates a frame from its empty interior with nested frames, contents and internal links', t => {
  const e = setup(t)
  const outer = section(-370, -160, 340, 300, 'Outer')
  const inner = section(-350, -90, 300, 210, 'Inner')
  const a = sticky(-340, -80, 'Note')
  const b = text(-140, -30, 80, 36, 'Title')
  openCanvas(e, [outer, inner, a, b, connect(a, b)])
  const before = e.page.items
  const copy = optionDrag(e, pointer(-190, -130), pointer(190, -130))
  assert.equal(e.selected.length, 1)
  assert.equal(e.page.items.length, 10)
  const [frameCopy, nested, note, title, link] = e.page.items.slice(5)
  assert.equal(copy, frameCopy)
  assert.equal(nested.frameId, copy.id)
  assert.equal(note.frameId, nested.id)
  assert.equal(title.frameId, nested.id)
  assert.deepEqual([link.a.id, link.b.id], [note.id, title.id])
  assert.equal(note.x, a.x + 380)
  assert.deepEqual(e.page.items.slice(0, 5), before)
  e.undo()
  assert.deepEqual(e.page.items, before)
})

test('Option-drag of a frame includes folded branches and cards even when hidden beyond its edges', t => {
  const e = setup(t)
  const container = section(-220, -100, 440, 300, 'Work')
  const [root, child, detail] = mindMap('Main', [['Topic', 'Nested']])
  const list = { ...stack(-130, 85, 'Hidden'), fold: true }
  const entry = { ...card(0, 0), stackId: list.id, rank: 0 }
  root.fold = true
  openCanvas(e, [container, root, child, detail, list, entry])
  const copy = optionDrag(e, pointer(-180, -60), pointer(360, -60))
  const [frameCopy, main, next, leaf, board, task] = e.page.items.slice(6)
  assert.equal(copy.id, frameCopy.id)
  assert.equal(main.frameId, copy.id)
  assert.equal(next.parent, main.id)
  assert.equal(leaf.parent, next.id)
  assert.equal(board.frameId, copy.id)
  assert.equal(task.stackId, board.id)
  assert.equal(e.scene.visible.length, 6)
  e.undo()
  assert.equal(e.page.items.length, 6)
})

test('Option-drag of related entities preserves column anchors and assigns available names', t => {
  const e = setup(t)
  const a = table('users', -330, -100)
  const b = table('orders', 60, -100, [field('user_id', 'UUID', { fk: true })])
  const link = connect(a, b, { arrow: 'One to many' }, 'id', 'user_id')
  openCanvas(e, [a, b, link, table('users_2', -320, -220)])
  e.select([a.id, b.id])
  optionDrag(e, pointer(-215, -80), pointer(-215, 100))
  const [u, o] = e.selected
  assert.deepEqual([u.label, o.label], ['users_3', 'orders_2'])
  assert.notEqual(u.fields[0], a.fields[0])
  const edge = e.page.items.at(-1)
  assert.deepEqual([edge.a.id, edge.b.id], [u.id, o.id])
  assert.equal(relationProblem(edge, [u, o]), '')
  assert.equal(e.scene.map.get(link.id), link)
  assert.equal(e.history.undo.length, 1)
})

test('Option-drag from a connector label or grip copies the route and leaves both original ends attached', t => {
  const e = setup(t)
  const a = make('rect', -240, -30, 80, 60)
  const b = make('rect', 160, -30, 80, 60)
  const link = connect(a, b, { label: 'Next', route: 'Straight' })
  for (const x of [0, -160]) {
    openCanvas(e, [a, b, link])
    e.select([link.id])
    const [left, right] = ends(link, e.scene.map)
    const copy = optionDrag(e, pointer(x), pointer(x, 90))
    assert.equal(copy.label, 'Next')
    assert.notEqual(copy.id, link.id)
    assert.equal(copy.a.id, undefined)
    assert.equal(copy.b.id, undefined)
    assert.deepEqual([copy.a.y, copy.b.y], [left.y + 90, right.y + 90])
    assert.deepEqual([link.a.id, link.b.id], [a.id, b.id])
  }
})

test('Option-drag copies a stack with its cards, then drops a single card copy into the new stack', t => {
  const e = setup(t)
  const s = stack(-320, -130, 'Planning')
  const c = { ...card(0, 0, 'Read', 'Green', 'Details'), stackId: s.id, rank: 0 }
  openCanvas(e, [s, c])
  const start = atTopic(e, e.scene.map.get(c.id))
  const target = optionDrag(e, pointer(-305, -110), pointer(55, -110))
  assert.equal(target.kind, 'stack')
  assert.equal(target.x, s.x + 360)
  const [first] = stackCards(e.page.items, target.id)
  assert.notEqual(first.id, c.id)
  assert.equal(first.description, c.description)
  const added = optionDrag(e, start, pointer(110, -115))
  assert.equal(added.stackId, target.id)
  assert.deepEqual(stackCards(e.page.items, target.id).map(o => o.id), [added.id, first.id])
  assert.deepEqual(stackCards(e.page.items, s.id).map(o => o.id), [c.id])
  e.undo()
  assert.equal(stackCards(e.page.items, target.id).length, 1)
  e.undo()
  assert.equal(e.page.items.length, 2)
})

test('Option-drag duplicates entire mind maps and drops independent branches on a topic or empty canvas', t => {
  const e = setup(t)
  for (const mode of layouts) {
    const items = mindMap('Main', [['A', 'Detail'], ['B']])
    const [root, source, nested, target] = items
    root.layout = mode
    source.fold = true
    nested.topicNote = 'Keep this note'
    openCanvas(e, layout(items, root.id))
    const at = item => atTopic(e, e.scene.map.get(item.id))
    const from = at(source)
    const main = optionDrag(e, at(root), pointer(950, 700))
    assert.equal(main.layout, mode)
    assert.equal(e.scene.children.get(main.id).length, 2)
    assert.equal(e.page.items.length, 8)
    e.undo()
    const copy = optionDrag(e, from, at(target))
    assert.equal(copy.parent, target.id, mode)
    assert.equal(copy.fold, true)
    assert.notEqual(copy.id, source.id)
    const [child] = e.scene.children.get(copy.id)
    assert.notEqual(child.id, nested.id)
    assert.equal(child.topicNote, nested.topicNote)
    assert.equal(e.scene.map.get(source.id).parent, root.id)
    assert.equal(e.scene.map.get(nested.id).parent, source.id)
    e.undo()
    assert.equal(e.page.items.length, 4)
    const free = optionDrag(e, at(source), pointer(-800, -700))
    assert.equal(free.parent, undefined)
    assert.equal(e.scene.children.get(free.id).length, 1)
    assert.equal(e.scene.map.get(source.id).parent, root.id)
  }
})

test('Option-drag skips locked members and cancels a mixed selection without committing copies', t => {
  const e = setup(t)
  const note = sticky(-240, -90, 'Original')
  const locked = { ...table('fixed', 40, -65), lock: true }
  const title = text(40, 80, 130, 32, 'Name')
  openCanvas(e, [note, locked, title])
  optionDrag(e, pointer(80, -30), pointer(10, 180))
  assert.equal(e.page.items.length, 3)
  e.select([note.id, locked.id, title.id])
  e.down(pointer(-150))
  e.motion(pointer(-115))
  frame()
  e.motion({ ...pointer(-50), altKey: true })
  frame()
  assert.equal(e.scene.items.length, 5)
  assert.equal(e.scene.map.get(note.id).x, note.x)
  assert.equal(e.scene.items.filter(o => o.fields).length, 1)
  e.cancel()
  e.up(pointer(-50))
  assert.deepEqual(e.scene.items, [note, locked, title])
  assert.equal(e.history.undo.length, 0)
})

test('Dropping a branch reparents it with descendants across all layouts and unfolds its destination', t => {
  const e = setup(t)
  for (const mode of layouts) {
    const items = mindMap('Root', [['A', 'Nested'], ['B', 'Other']])
    const [main, source, nested, dest] = items
    main.layout = mode
    dest.fold = true
    nested.topicNote = 'Keep me'
    e.open(page(mode, layout(items, main.id), 'Blank'))
    const start = atTopic(e, e.scene.map.get(source.id))
    const end = atTopic(e, e.scene.map.get(dest.id))
    e.down(start)
    e.motion(end)
    frame()
    assert.equal(e.drag.topicTarget?.id, dest.id, mode)
    assert.equal(e.page.items[1].parent, main.id)
    e.up(end)
    assert.equal(e.selected[0].id, source.id)
    assert.equal(e.selected[0].parent, dest.id)
    assert.equal(e.scene.map.get(nested.id).parent, source.id)
    assert.equal(e.scene.map.get(nested.id).topicNote, 'Keep me')
    assert.equal(e.scene.map.get(dest.id).fold, false)
    assert.equal(e.scene.children.get(main.id).length, 1)
    assert.equal(e.history.undo.length, 1)
    e.undo()
    assert.equal(e.scene.map.get(source.id).parent, main.id)
    assert.equal(e.scene.map.get(dest.id).fold, true)
    e.undo(true)
    assert.equal(e.scene.map.get(source.id).parent, dest.id)
  }
})

test('Free movement carries descendants, excludes them as parents, and respects locked targets', t => {
  const e = sampleMap(t)
  const [main, source, nested, dest] = e.page.items
  const start = atTopic(e, source)
  e.down(start)
  e.motion(atTopic(e, nested))
  frame()
  assert.equal(e.drag.topicTarget, undefined)
  e.cancel()
  e.pointers.clear()
  e.select([dest.id])
  e.patch({ lock: true })
  e.down(start)
  e.motion(atTopic(e, dest))
  frame()
  assert.equal(e.drag.topicTarget, undefined)
  const end = { ...start, clientY: start.clientY + 80 }
  const dy = 80 / e.cam.z
  e.motion(end)
  e.up(end)
  assert.equal(e.selected[0].parent, main.id)
  assert.equal(e.selected[0].y, source.y + dy)
  assert.equal(e.scene.map.get(nested.id).y, nested.y + dy)
})

test('Paste makes an independent branch under a selected or right-clicked topic, preserving folded children and notes', t => {
  const e = sampleMap(t)
  const [main, source, nested, target] = e.page.items
  e.select([nested.id])
  e.patch({ topicNote: 'Details', boxStyle: 'Pill' })
  e.select([source.id])
  e.patch({ fold: true })
  e.copy()
  e.select([target.id])
  e.paste()
  const copy = e.selected[0]
  assert.equal(copy.parent, target.id)
  assert.equal(copy.fold, true)
  assert.notEqual(copy.id, source.id)
  const child = e.scene.children.get(copy.id)[0]
  assert.notEqual(child.id, nested.id)
  assert.equal(child.topicNote, 'Details')
  assert.equal(child.boxStyle, 'Pill')
  assert.equal(e.scene.map.get(source.id).parent, main.id)
  assert.equal(e.clip[0].id, source.id)
  e.undo()
  assert.equal(e.selected[0].id, target.id)
  assert.equal(e.page.items.length, 5)
  e.undo(true)
  e.paste(e.clip, center(main))
  assert.equal(e.selected[0].parent, main.id)
  assert.equal(e.page.items.length, 9)
  e.duplicate()
  assert.equal(e.selected[0].parent, main.id)
  assert.equal(e.page.items.length, 11)
})

test('Moving between maps uses the release point and inherits branch colors without overriding custom strokes', t => {
  const e = setup(t)
  const first = mindMap('First', [['Left', 'One', 'Two']])
  const second = mindMap('Second', [['Next'], ['Right']]).map(o => move(o, 1500, 0))
  const [main, left, one, two] = first
  const target = second[2]
  two.parent = one.id
  two.color = '#112233'
  one.topicNote = 'Moving'
  e.open(page('Two maps', layout(first, main.id).concat(second), 'Blank'))
  e.setCam({ x: 0, y: 0, z: 1 })
  e.down(atTopic(e, e.scene.map.get(one.id)))
  e.motion(pointer(-100, -100))
  e.up(atTopic(e, target))
  assert.equal(e.scene.map.get(one.id).parent, target.id)
  assert.equal(e.scene.map.get(one.id).branchColor, target.color)
  assert.equal(e.scene.map.get(one.id).topicNote, 'Moving')
  assert.equal(e.scene.map.get(two.id).color, '#112233')
  assert.equal(e.scene.map.get(two.id).parent, one.id)
  assert.equal(e.scene.children.has(left.id), false)
  e.undo()
  assert.equal(e.scene.map.get(one.id).branchColor, left.color)
  assert.equal(e.scene.map.get(one.id).parent, left.id)
})

test('Clipboard branches paste across pages, skipping locked targets and respecting the new layout', t => {
  const e = sampleMap(t)
  const source = e.page.items[1]
  e.select([source.id])
  e.copy()
  const dest = mindMap('Destination', [['A'], ['B']])
  dest[0].layout = 'Org chart'
  dest[1].lock = true
  e.open(page('Other page', layout(dest, dest[0].id), 'Blank'))
  e.select([dest[1].id])
  e.paste()
  assert.equal(e.page.items.length, 3)
  e.select([dest[2].id])
  e.paste()
  assert.equal(e.page.items.length, 5)
  const copy = e.selected[0]
  assert.equal(copy.parent, dest[2].id)
  assert.equal(e.scene.modes.get(copy.id), 'Org chart')
  assert.equal(e.scene.children.get(copy.id)[0].label, 'Nested')
  assert.equal(e.history.undo.length, 1)
})
