import { isSymbol, symbols, symbolStyle, type SymbolKind } from './flowchart.ts'
import { type Item, anchors, expand, intersects, pos, rotated, turn, uid, wire } from './model.ts'
import type { Scene } from './render.ts'

export const flowSides = ['top', 'right', 'bottom', 'left'] as const
export type FlowSide = (typeof flowSides)[number]
export function flowSideForKey(key: string, rotation: number) {
  const index = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(key)
  if (index < 0) return
  const turns = Math.round(rotation / 90) % 4
  return flowSides[(index - turns + 4) % 4]
}

const opposite = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' }

function clearLane(scene: Scene, source: Item, target: Item, horizontal: boolean) {
  const box = rotated(target)
  const axis = horizontal ? 'y' : 'x'
  const size = horizontal ? 'h' : 'w'
  const obstacles = (items: Item[]) =>
    items
      .filter((item) => item !== source && !item.a && item.kind !== 'frame')
      .map((item) => expand(scene.extents.get(item.id), 32))
  if (!obstacles(scene.candidates(expand(box, 32))).some((b) => intersects(box, b))) return 0
  const spans = obstacles(scene.visible)
    .filter((b) =>
      horizontal ? b.x <= box.x + box.w && b.x + b.w >= box.x : b.y <= box.y + box.h && b.y + b.h >= box.y,
    )
    .map((b) => [b[axis] - box[axis] - box[size], b[axis] + b[size] - box[axis]])
    .sort((a, b) => a[0] - b[0])
  let low = 0,
    high = 0
  for (const [start, end] of spans) {
    if (start > high) break
    high = Math.max(high, end)
  }
  for (const [start, end] of spans.reverse()) {
    if (start <= low && end >= low) low = start
  }
  const shift = high <= -low ? high : low
  target[axis] += shift
  return shift
}

export function flowStep(scene: Scene, source: Item, side: FlowSide, choice?: SymbolKind) {
  if (!isSymbol(source.kind) || source.lock) return
  const dx = side === 'left' ? -1 : side === 'right' ? 1 : 0
  const dy = side === 'top' ? -1 : side === 'bottom' ? 1 : 0
  const kind = choice ?? source.kind
  const same = kind === source.kind
  const { w, h } = same ? source : symbols[kind]
  const offset = turn(pos(dx * ((source.w + w) / 2 + 88), dy * ((source.h + h) / 2 + 88)), pos(0, 0), source.r)
  const standard = symbolStyle(source.kind)
  const restyle = !same && source.fill === standard.fill && source.color === standard.color
  const next: Item = {
    ...source,
    id: uid(),
    group: undefined,
    frameId: undefined,
    ...(restyle ? symbolStyle(kind) : {}),
    kind,
    w,
    h,
    x: source.x + (source.w - w) / 2 + offset.x,
    y: source.y + (source.h - h) / 2 + offset.y,
    label: symbols[kind].label,
  }
  const shifted = clearLane(scene, source, next, Math.abs(offset.x) > Math.abs(offset.y))
  const from = anchors(source).find((a) => a.side === side)
  const to = anchors(next).find((a) => a.side === opposite[side])
  const link = wire(from, to, { route: shifted && !source.r ? 'Elbow' : 'Straight' })
  return { source, side, next, link, offset }
}
