import { type Item, type Pt, clamp, dist, linkPoints, linkHandle, pos } from './model.ts'

const mix = (a: Pt, b: Pt, t: number) => pos(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
const xy = (p: Pt) => p.x + ' ' + p.y

export function vertices(o: Item, map: Map<string, Item>) {
  const pts = linkPoints(o, map)
  if (o.route !== 'Elbow') return pts
  const out: Pt[] = []
  for (const p of pts) {
    if (out.length && !dist(out.at(-1), p)) continue
    const a = out.at(-2), b = out.at(-1)
    if (a && ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))) out.pop()
    out.push(p)
  }
  return out.length > 1 ? out : [pts[0], pts.at(-1)]
}

export function routeGeometry(o: Item, map: Map<string, Item>, sample = false) {
  const pts = vertices(o, map)
  const points = [pts[0]]
  let path = 'M' + xy(pts[0])
  function curve(a: Pt, b: Pt, c: Pt, d?: Pt) {
    if (!sample) return
    const count = d ? 48 : 16
    for (let i = 1; i <= count; i++) {
      const t = i / count
      const ab = mix(a, b, t), bc = mix(b, c, t)
      const q = mix(ab, bc, t)
      points.push(d ? mix(q, mix(bc, mix(c, d, t), t), t) : q)
    }
  }
  if (o.route === 'Curve') {
    path += ' C' + pts.slice(1).map(xy).join(' ')
    curve(pts[0], pts[1], pts[2], pts[3])
  } else {
    const radius = o.corner === 'Curved' ? Infinity : o.corner === 'Rounded' ? 16 : 0
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1]
      if (radius && c && dist(a, b) && dist(b, c)) {
        const u = mix(b, a, Math.min(0.5, radius / dist(a, b)))
        const v = mix(b, c, Math.min(0.5, radius / dist(b, c)))
        path += ' L' + xy(u) + ' Q' + xy(b) + ' ' + xy(v)
        points.push(u)
        curve(u, b, v)
      } else {
        path += ' L' + xy(b)
        points.push(b)
      }
    }
  }
  return { path, points, pts }
}

function segments(o: Item, map: Map<string, Item>) {
  const { points } = routeGeometry(o, map, true)
  let length = 0
  const parts = points.slice(1).map((b, i) => {
    const a = points[i], size = dist(a, b), start = length
    length += size
    return { a, b, size, start }
  })
  return { parts, length }
}

export function labelPoint(o: Item, map: Map<string, Item>) {
  const { parts, length } = segments(o, map)
  const target = length * (o.labelAt ?? 0.5)
  const part = parts.find(p => p.start + p.size >= target) ?? parts.at(-1)
  const p = mix(part.a, part.b, (target - part.start) / (part.size || 1))
  return pos(p.x + (o.labelOffset?.x ?? 0), p.y + (o.labelOffset?.y ?? 0))
}

export function placeLabel(o: Item, map: Map<string, Item>, p: Pt, z: number) {
  const { parts, length } = segments(o, map)
  let best = Infinity, labelAt = 0.5, labelOffset: Pt
  for (const { a, b, size, start } of parts) {
    const t = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (size * size || 1), 0, 1)
    const q = mix(a, b, t)
    if (dist(p, q) >= best) continue
    best = dist(p, q)
    labelAt = (start + size * t) / (length || 1)
    labelOffset = best * z <= 12 ? undefined : pos(p.x - q.x, p.y - q.y)
  }
  return { labelAt, labelOffset }
}

export function grips(o: Item, map: Map<string, Item>, z: number) {
  const pts = vertices(o, map)
  if (o.route !== 'Elbow') return [{ point: linkHandle(o, map), index: -1 }]
  return pts.slice(1).flatMap((b, index) => {
    const a = pts[index]
    return dist(a, b) * z < 22 ? [] : [{ point: mix(a, b, 0.5), index }]
  })
}

export function slideTrack(o: Item, map: Map<string, Item>, i: number, delta: Pt, z: number) {
  const pts = vertices(o, map).map(p => pos(p.x, p.y))
  const a = pts[i], b = pts[i + 1]
  const axis = a.x === b.x ? 'x' : 'y'
  let value = a[axis] + delta[axis]
  const head = i === 0, tail = i === pts.length - 2
  const start = pts[0], end = pts.at(-1)
  for (const near of [pts[i - 1], pts[i + 2]])
    if (near && Math.abs(near[axis] - value) * z < 5) value = near[axis]
  const t = Math.min(0.25, 20 / (dist(a, b) * z))
  const left = mix(a, b, t), right = mix(b, a, t)
  if (head) pts.splice(1, 0, left, { ...left, [axis]: value })
  else a[axis] = value
  if (tail) pts.splice(pts.length - 1, 0, { ...right, [axis]: value }, right)
  else b[axis] = value
  const firstAxis = start.x === pts[1].x ? 'y' : 'x'
  return pts.slice(1, -2).map((p, k) => {
    const axis: 'x' | 'y' = k % 2 ? (firstAxis === 'x' ? 'y' : 'x') : firstAxis
    return { axis, offset: p[axis] - (start[axis] + end[axis]) / 2 }
  })
}

// Intersect each rendered segment with the marquee, including rounded bends.
export function crossesMarquee(o: Item, map: Map<string, Item>, area: import('./model.ts').Box) {
  const {points} = routeGeometry(o,map,true)
  const pad = o.sw / 2
  for (let i=1; i<points.length; i++) {
    const a = points[i-1], b = points[i]
    let lo = 0, hi = 1
    for (const axis of ['x','y'] as const) {
      const delta = b[axis] - a[axis]
      const min = area[axis] - pad - a[axis]
      const max = min + area[axis === 'x' ? 'w' : 'h'] + 2*pad
      if (!delta) {
        if (min > 0 || max < 0) hi = -1
      } else {
        lo = Math.max(lo, (delta > 0 ? min : max) / delta)
        hi = Math.min(hi, (delta > 0 ? max : min) / delta)
      }
    }
    if (lo <= hi) return true
  }
  return false
}
