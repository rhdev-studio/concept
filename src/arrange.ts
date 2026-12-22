import { type Item, type Box, bounds, rotated, move } from './model.ts'

export type Arrangement = 'start' | 'center' | 'end' | 'distribute'
type Unit = { box: Box; ids: string[] }

export function arrangementUnits(selection: Item[], map: Map<string, Item>) {
  const selected = new Set(selection.map(o => o.id))
  const lockedGroups = new Set(selection.filter(o => o.lock && o.group).map(o => o.group))
  const groups = new Map<string, Item[]>()
  for (const o of selection) {
    if (o.a || o.stackId || o.lock || lockedGroups.has(o.group)) continue
    let owner = map.get(o.parent || o.frameId)
    let remaining = map.size
    while (owner && !selected.has(owner.id) && remaining-- > 0) owner = map.get(owner.parent || owner.frameId)
    if (owner) continue
    const key = o.group || o.id
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(o)
  }
  return Array.from(groups.values(), items => ({
    box: bounds(items.map(rotated)),
    ids: items.map(o => o.id),
  }))
}

export function arrange(items: Item[], units: Unit[], axis: 'x' | 'y', action: Arrangement) {
  const distribute = action === 'distribute'
  if (units.length < (distribute ? 3 : 2)) return items
  const size = axis === 'x' ? 'w' : 'h'
  const extent = bounds(units.map(u => u.box))
  const shifts = new Map<string, number>()
  if (distribute) {
    const sorted = units.slice().sort((a, b) => a.box[axis] - b.box[axis])
    const first = sorted[0].box
    const last = sorted.at(-1).box
    const occupied = sorted.reduce((sum, u) => sum + u.box[size], 0)
    const gap = (last[axis] + last[size] - first[axis] - occupied) / (sorted.length - 1)
    let cursor = first[axis]
    sorted.forEach(({ box, ids }, index) => {
      const delta = index && index < sorted.length - 1 ? cursor - box[axis] : 0
      for (const id of ids) shifts.set(id, delta)
      cursor += box[size] + gap
    })
  } else {
    const factor = action === 'start' ? 0 : action === 'center' ? 0.5 : 1
    for (const { box, ids } of units) {
      const delta = extent[axis] - box[axis] + factor * (extent[size] - box[size])
      for (const id of ids) shifts.set(id, delta)
    }
  }
  const children = new Map<string, string[]>()
  for (const o of items) {
    const parent = o.stackId || o.parent || o.frameId
    if (!parent || o.lock || (o.a && (o.a.id || o.b.id))) continue
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent).push(o.id)
  }
  for (const [id, delta] of shifts)
    for (const child of children.get(id) || []) if (!shifts.has(child)) shifts.set(child, delta)
  return items.map(o => {
    const delta = shifts.get(o.id)
    if (!delta || Math.abs(delta) < 1e-7) return o
    return move(o, axis === 'x' ? delta : 0, axis === 'y' ? delta : 0)
  })
}
