import type { Pt } from './model.ts'

const vertices = new Map<number, Pt[]>()
export function polygonPoints(sides = 6) {
  if (!Number.isInteger(sides) || sides < 3 || sides > 12) sides = 6
  if (!vertices.has(sides)) {
    const points = Array.from({ length: sides }, (_, i) => {
      const angle = (i * 2 * Math.PI) / sides - (sides % 2 ? Math.PI / 2 : 0)
      return { x: Math.cos(angle), y: Math.sin(angle) }
    })
    for (const axis of ['x', 'y'] as const) {
      const coords = points.map((p) => p[axis])
      const min = Math.min(...coords),
        range = Math.max(...coords) - min
      for (const p of points) p[axis] = Math.round(((p[axis] - min) / range) * 1e6) / 1e6
    }
    vertices.set(sides, points)
  }
  return vertices.get(sides)!
}
export function polygonAnchor(sides: number, side: string) {
  const pts = polygonPoints(sides)
  const vertical = side === 'top' || side === 'bottom'
  const axis = vertical ? 'y' : 'x',
    other = vertical ? 'x' : 'y'
  const near = side === 'left' || side === 'top'
  let edge = near ? 1 : 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length]
    if (a[other] === b[other]) continue
    const t = (0.5 - a[other]) / (b[other] - a[other])
    if (t >= 0 && t <= 1) {
      const n = a[axis] + t * (b[axis] - a[axis])
      edge = near ? Math.min(n, edge) : Math.max(n, edge)
    }
  }
  return vertical ? { x: 0.5, y: edge } : { x: edge, y: 0.5 }
}
