import { type Item, type Pt, center, turn, pos, inside, ends } from './model.ts'

export const frameName = (value: string) => value.replace(/\s+/g, ' ').trim() || 'Frame'

export function frameAt(frames: Item[], item: Item, map: Map<string, Item>) {
  const points = item.a
    ? ends(item, map)
    : item.kind === 'frame'
      ? [
          pos(item.x, item.y),
          pos(item.x + item.w, item.y),
          pos(item.x, item.y + item.h),
          pos(item.x + item.w, item.y + item.h),
        ].map((p) => turn(p, center(item), item.r))
      : [center(item)]
  let match: Item
  for (const f of frames) {
    if (f.id === item.id || (item.kind === 'frame' && f.w * f.h <= item.w * item.h)) continue
    if (match && f.w * f.h > match.w * match.h) continue
    if (points.every((p) => inside(f.r ? turn(p, center(f), -f.r) : p, f))) match = f
  }
  return match
}

export function resolveFrames(items: Item[], before?: Item[], capture?: Set<string>) {
  const frames = items.filter((o) => o.kind === 'frame')
  if (!frames.length)
    return items.some((o) => o.frameId)
      ? items.map((o) => (o.frameId ? { ...o, frameId: undefined } : o))
      : items
  const current = new Map(items.map((o) => [o.id, o]))
  const old = new Map(before?.map((o) => [o.id, o]))
  const changed = frames.filter((f) => {
    const prev = old.get(f.id)
    return prev ? f.w !== prev.w || f.h !== prev.h : f.frameId === undefined
  })
  return items.map((o) => {
    if (o.stackId) return o
    if (o.a?.id && o.b.id) return o.frameId ? { ...o, frameId: undefined } : o
    const prev = old.get(o.id)
    const owner = current.get(o.frameId)
    const valid = owner?.kind === 'frame' && (o.kind !== 'frame' || owner.w * owner.h > o.w * o.h)
    const moved =
      prev &&
      (prev.x !== o.x ||
        prev.y !== o.y ||
        prev.w !== o.w ||
        prev.h !== o.h ||
        prev.r !== o.r ||
        prev.a !== o.a ||
        prev.b !== o.b)
    if (!before && o.frameId !== undefined && (valid || !o.frameId)) return o
    const parentMoved = valid && old.has(owner.id) && old.get(owner.id) !== owner && !changed.includes(owner)
    const receive = prev && changed.length && (!capture || capture.has(o.id)) && frameAt(changed, o, current)
    if (capture && receive) return { ...o, frameId: receive.id }
    let id = valid ? owner.id : null
    if (
      (!prev && !valid) ||
      (prev?.stackId && !o.stackId) ||
      (moved && !parentMoved) ||
      (parentMoved && o.lock && !moved) ||
      (o.frameId && !valid) ||
      (valid && changed.includes(owner)) ||
      receive
    ) {
      id = frameAt(frames, o, current)?.id ?? null
    }
    return id === o.frameId ? o : { ...o, frameId: id }
  })
}

export function includeContents(items: Item[], ids: Set<string>, copying = false) {
  const children = new Map<string, string[]>()
  for (const o of items) {
    const parent = o.stackId || o.frameId
    if (!parent || (o.lock && !copying && !o.stackId)) continue
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent).push(o.id)
  }
  const locked = copying
    ? new Set<string>()
    : new Set(items.filter((o) => (o.kind === 'frame' || o.kind === 'stack') && o.lock).map((o) => o.id))
  for (const id of ids) if (!locked.has(id)) for (const child of children.get(id) || []) ids.add(child)
  return ids
}

export function blockRoots(items: Item[]) {
  const frames = new Set(items.filter((o) => o.kind === 'frame' || o.kind === 'stack').map((o) => o.id))
  if (!frames.size) return items.map((o) => o.id)
  const members = new Set(items.filter((o) => frames.has(o.stackId || o.frameId)).map((o) => o.id))
  return items
    .filter((o) => !members.has(o.id) && !(o.a && members.has(o.a.id) && members.has(o.b.id)))
    .map((o) => o.id)
}

export function rotateItem(o: Item, c: Pt, delta: number) {
  if (o.a) return { ...o, a: { ...o.a, ...turn(o.a, c, delta) }, b: { ...o.b, ...turn(o.b, c, delta) } }
  const t = turn(center(o), c, delta)
  return { ...o, r: (o.r + delta) % 360, x: t.x - o.w / 2, y: t.y - o.h / 2 }
}
