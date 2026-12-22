import type { Item } from './model.ts'
import type { Paint } from './render.ts'

export function sheet(o: Item) {
  const { w, h } = o
  const curl = Math.min(26, w * 0.145, h * 0.18)
  const r = Math.min(o.radius, curl)
  const x = w - 1.35 * curl,
    y = h - curl
  const edge = `C${w} ${h - 0.41 * curl} ${w - 0.55 * curl} ${h} ${x} ${h}`
  const outline = `M${r} 0 H${w - r} Q${w} 0 ${w} ${r} V${y} ${edge} Q${w * 0.35} ${h - 1} ${r} ${h} Q0 ${h} 0 ${h - r} V${r} Q0 0 ${r} 0Z`
  const fold = `M${w} ${y} ${edge} Q${w - 0.74 * curl} ${h - 0.13 * curl} ${w - 0.85 * curl} ${h - 0.8 * curl} Q${w - 0.1 * curl} ${h - 0.66 * curl} ${w} ${y}Z`
  return { outline, fold, x, y, curl }
}

type Stop = [number, string, number]
const wash: Stop[] = [
  [0, '#ffffff', 0.16],
  [0.012, '#684500', 0.043],
  [0.115, '#624000', 0.065],
  [0.14, '#ffffff', 0.05],
  [0.5, '#ffffff', 0.008],
  [0.91, '#693d00', 0.025],
  [0.998, '#ffffff', 0.12],
]
const turn: Stop[] = [
  [0, '#352300', 0.18],
  [0.33, '#ffffff', 0.54],
  [0.65, '#ffffff', 0.23],
  [1, '#482400', 0.13],
]
const grain = new WeakMap<CanvasRenderingContext2D, CanvasPattern>()
function texture(c: CanvasRenderingContext2D) {
  if (grain.has(c)) return grain.get(c)
  const tile = document.createElement('canvas')
  tile.width = tile.height = 96
  const brush = tile.getContext('2d')!
  const pixels = brush.createImageData(96, 96)
  let index = 7189
  for (let i = 0; i < pixels.data.length; i += 4) {
    index = (index * 16807) % 2147483647
    const level = index % 2 ? 255 : 0
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = level
    pixels.data[i + 3] = index % 11
  }
  brush.putImageData(pixels, 0, 0)
  const pattern = c.createPattern(tile, 'repeat')!
  grain.set(c, pattern)
  return pattern
}
const gradients = (name: string, stops: Stop[], x: number) =>
  `<linearGradient id="${name}" x1="0%" x2="${x}%" y1="0%" y2="100%">${stops.map(([at, color, opacity]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('')}</linearGradient>`
const definitions = new WeakSet<Paint>()
export function drawPaper(p: Paint, o: Item, path: (d: string) => Path2D) {
  const { outline, fold, x, y, curl } = sheet(o)
  const c = p.ctx
  if (o.fill !== 'none') {
    if (c) {
      c.save()
      const scale = Math.min(4, Math.hypot(c.getTransform().a, c.getTransform().b))
      c.shadowColor = 'rgba(20,16,9,.25)'
      c.shadowBlur = scale * 7
      c.shadowOffsetY = scale * 4
      p.line(outline, 'none', 0, o.fill)
      c.restore()
      const tint = (stops: Stop[], d: string, x1: number, y1: number, x2: number, y2: number) => {
        const g = c.createLinearGradient(x1, y1, x2, y2)
        for (const [at, color, opacity] of stops)
          g.addColorStop(
            at,
            color +
              Math.round(opacity * 255)
                .toString(16)
                .padStart(2, '0'),
          )
        c.fillStyle = g
        c.fill(path(d))
      }
      tint(wash, outline, 0, 0, 0, o.h)
      if (scale > 0.45) {
        c.fillStyle = texture(c)
        c.fill(path(outline))
      }
      if (curl > 4) {
        c.save()
        c.shadowColor = 'rgba(44,26,0,.26)'
        c.shadowOffsetX = -scale * 1.5
        c.shadowOffsetY = -scale
        c.shadowBlur = scale * 3
        p.line(fold, 'none', 0, o.fill)
        c.restore()
        tint(turn, fold, x, y, o.w, o.h)
      }
    } else {
      if (!definitions.has(p)) {
        p.svg.push(
          `<defs>${gradients('paper-tone', wash, 0)}${gradients('paper-curl', turn, 100)}<filter id="paper-shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="4" stdDeviation="3.5" flood-color="#141009" flood-opacity=".25"/></filter><filter id="fold-shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="-1.5" dy="-1" stdDeviation="1.5" flood-color="#2c1a00" flood-opacity=".26"/></filter></defs>`,
        )
        definitions.add(p)
      }
      p.svg.push('<g filter="url(#paper-shadow)">')
      p.line(outline, 'none', 0, o.fill)
      p.svg.push('</g>')
      p.line(outline, 'none', 0, 'url(#paper-tone)')
      if (curl > 4) {
        p.svg.push('<g filter="url(#fold-shadow)">')
        p.line(fold, 'none', 0, o.fill)
        p.svg.push('</g>')
        p.line(fold, 'none', 0, 'url(#paper-curl)')
      }
    }
  }
  if (o.sw) p.line(outline, o.color, o.sw)
}
