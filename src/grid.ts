import { clamp, type Camera, type Page } from './model.ts'

export const gridDivisions = (value?: number) =>
  Number.isFinite(value) ? clamp(Math.round(value), 1, 20) : 5

export const paperColor = (page: Page, dark: boolean) =>
  page.paper === 'auto' ? (dark ? '#181b20' : '#f0f2f5') : page.paper

function darkPaper(paper: string) {
  const rgb = parseInt(paper.slice(1), 16)
  return (rgb >> 16) * 0.299 + ((rgb >> 8) & 255) * 0.587 + (rgb & 255) * 0.114 < 136
}

export function gridColor(page: Page, dark: boolean) {
  if (page.gridColor) return page.gridColor
  const dim = darkPaper(paperColor(page, dark))
  if (page.bg === 'Dots') return dim ? '#abd5ff' : '#43618a'
  return dim ? '#98c8ff' : '#416fa9'
}

const dotTiles = new WeakMap<CanvasRenderingContext2D, { key: string; pattern: CanvasPattern }>()

function dotTile(c: CanvasRenderingContext2D, step: number, divisions: number, minor: string, major: string) {
  if (!c.canvas?.ownerDocument) return
  const size = step * divisions
  const pixels = Math.ceil(size * c.getTransform().a)
  if (pixels <= 0 || pixels > 1024) return
  const key = [step, divisions, pixels, minor, major].join('/')
  const cached = dotTiles.get(c)
  if (cached?.key === key) return cached.pattern
  const tile = c.canvas.ownerDocument.createElement('canvas')
  tile.width = tile.height = pixels
  const ctx = tile.getContext('2d')
  if (!ctx) return
  ctx.scale(pixels / size, pixels / size)
  for (let i = 0; i < divisions; i++) {
    for (let j = 0; j < divisions; j++) {
      const strong = divisions > 1 && !i && !j
      ctx.fillStyle = strong ? major : minor
      ctx.beginPath()
      ctx.arc((i + 0.5) * step, (j + 0.5) * step, strong ? 1.18 : 0.86, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
  const pattern = c.createPattern(tile, 'repeat')
  if (!pattern) return
  pattern.setTransform(new DOMMatrix().scale(size / pixels))
  dotTiles.set(c, { key, pattern })
  return pattern
}

export function background(
  c: CanvasRenderingContext2D,
  page: Page,
  cam: Camera,
  w: number,
  h: number,
  dark: boolean,
) {
  const paper = paperColor(page, dark)
  c.fillStyle = paper
  c.fillRect(0, 0, w, h)
  if (page.bg === 'Blank') return

  const dim = darkPaper(paper)
  const hue = gridColor(page, dark)
  const divisions = gridDivisions(page.divisions)
  const dots = page.bg === 'Dots'
  let step = cam.z * page.gap
  if (!Number.isFinite(step) || step <= 0) return
  while (step < (dots ? 13 : 8)) step *= 2
  while (step > 52) step /= 2

  const ox = w / 2 - cam.x * cam.z
  const oy = h / 2 - cam.y * cam.z
  const period = step * divisions
  const start = (origin: number) => ((origin % period) + period) % period - period
  const x0 = start(ox)
  const y0 = start(oy)
  const minor = new Path2D()
  const major = new Path2D()
  const layer = (i: number) => divisions > 1 && i % divisions === 0 ? major : minor

  if (dots) {
    const light = page.gridColor ? hue + '35' : dim ? '#ffffff24' : '#34496630'
    const strong = hue + (dim ? '61' : '63')
    const tile = dotTile(c, step, divisions, light, strong)
    if (tile) {
      const x = x0 - step / 2, y = y0 - step / 2
      c.save()
      c.translate(x, y)
      c.fillStyle = tile
      c.fillRect(-x, -y, w, h)
      c.restore()
      return
    }
    for (let i = Math.ceil((-2 - x0) / step); x0 + i * step <= w + 2; i++) {
      const x = x0 + i * step
      for (let j = Math.ceil((-2 - y0) / step); y0 + j * step <= h + 2; j++) {
        const y = y0 + j * step
        const path = i % divisions === 0 ? layer(j) : minor
        const r = path === major ? 1.18 : 0.86
        path.moveTo(x + r, y)
        path.arc(x, y, r, 0, Math.PI * 2)
      }
    }
    c.fillStyle = light
    c.fill(minor)
    c.fillStyle = strong
    c.fill(major)
    return
  }

  const dpr = c.getTransform().a
  const align = (v: number) => (Math.round(v * dpr) + (Math.round(dpr) % 2) / 2) / dpr
  if (page.bg !== 'Ruled') {
    for (let i = Math.ceil((-1 - x0) / step); x0 + i * step <= w + 1; i++) {
      const x = align(x0 + i * step)
      const path = layer(i)
      path.moveTo(x, 0)
      path.lineTo(x, h)
    }
  }
  const slopes = page.bg === 'Isometric' ? [-1 / Math.sqrt(3), 1 / Math.sqrt(3)] : [0]
  for (const slope of slopes) {
    const offset = start(oy - ox * slope)
    const rise = w * slope
    const first = Math.ceil((-1 - Math.max(0, rise) - offset) / step)
    for (let i = first; offset + i * step <= h + 1 - Math.min(0, rise); i++) {
      const y = align(offset + i * step)
      const path = layer(i)
      path.moveTo(0, y)
      path.lineTo(w, y + rise)
    }
  }
  c.lineWidth = Math.max(1, Math.round(dpr)) / dpr
  c.strokeStyle = hue + (dim ? '1b' : '1c')
  c.stroke(minor)
  c.strokeStyle = hue + (dim ? '42' : '47')
  c.stroke(major)
}
