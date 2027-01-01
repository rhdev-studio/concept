import { markers, strokePattern, type Dash } from './lineStyles.ts'
import { layoutName, naturalTopic } from './mind.ts'
import { labelPoint, routeGeometry } from './connectors.ts'
import { cardLayout, cardTone } from './cards.ts'
import { isSymbol, symbolOutline, symbolDetails, symbolText } from './flowchart.ts'
import { drawPaper, sheet } from './paper.ts'
import { frameName } from './frames.ts'
import { polygonPoints } from './polygon.ts'
import { tone, readable } from './colors.ts'
import {
  type Item,
  type Page,
  type Pt,
  type Box,
  type Camera,
  graph,
  tableHeader,
  tableHeight,
  rowHeight,
  rowMid,
  extent,
  rotated,
  pos,
  center,
  expand,
  bounds,
  intersects,
  inside,
  tips,
  connectorEnd,
  clamp,
  hues,
  fontStack,
  type Typography,
  turn,
} from './model.ts'
export const tableIcons = {
  table: 'Table',
  db: 'Database',
  schema: 'Schema',
  key: 'Key',
  link: 'Relation',
  user: 'Users',
  cart: 'Orders',
  box: 'Products',
  card: 'Payments',
  chart: 'Analytics',
  package: 'Records',
  server: 'Server',
}
export const icons: Record<string, string> = {
  document: 'M6 2H14L20 8V20Q20 22 18 22H6Q4 22 4 20V4Q4 2 6 2 M14 2V8H20 M8 12H16 M8 16H14',
  db: 'M3 6 C3 1 21 1 21 6 C21 11 3 11 3 6 V18 C3 23 21 23 21 18 V6 M3 12 C3 17 21 17 21 12',
  schema: 'M8 2H16V8H8Z M12 8V12 M5 16V12H19V16 M2 16H8V22H2Z M16 16H22V22H16Z',
  server: 'M3 3H21V10H3Z M3 14H21V21H3Z M6 6.5H7 M6 17.5H7',
  section:
    'M8 3H5Q3 3 3 5V8 M16 3H19Q21 3 21 5V8 M3 16V19Q3 21 5 21H8 M21 16V19Q21 21 19 21H16 M8 8H16V16H8Z',
  bag: 'M3 7 L6 3 H18 L21 7 V20 Q21 22 19 22 H5 Q3 22 3 20 Z M3 7 H21 M8 11 C8 17 16 17 16 11',
  box: 'M12 2 21 7 21 17 12 22 3 17 3 7 Z M3 7 12 12 21 7 M12 12 V22 M7.5 4.5 16.5 9.5',
  user: 'M15 8 A4 4 0 1 1 7 8 A4 4 0 1 1 15 8 M3 21 V19 Q3 15 8 15 H14 Q19 15 19 19 V21 M17 4 Q23 8 17 12 M20 15 Q23 16 23 21',
  cart: 'M2 3 H5 L8 16 H19 L22 7 H6 M10 20 a1.3 1.3 0 1 1 -2.6 0 a1.3 1.3 0 1 1 2.6 0 M20 20 a1.3 1.3 0 1 1 -2.6 0 a1.3 1.3 0 1 1 2.6 0',
  package:
    'M7 5 H5 Q3 5 3 7 V20 Q3 22 5 22 H19 Q21 22 21 20 V7 Q21 5 19 5 H17 M9 2 H15 Q17 2 17 4 V6 H7 V4 Q7 2 9 2 M8 12 H16 M8 17 H14',
  card: 'M5 4 H19 Q22 4 22 7 V17 Q22 20 19 20 H5 Q2 20 2 17 V7 Q2 4 5 4 Z M2 9 H22 M6 15 H10',
  chart: 'M3 3 V20 Q3 21 4 21 H22 M8 16 V11 M13 16 V5 M18 16 V8',
  link: 'M9 15L15 9 M10 7L12 5A5 5 0 1 1 19 12L17 14 M14 17L12 19A5 5 0 1 1 5 12L7 10',
  unique: 'M12 3L21 12 12 21 3 12Z M9 12L11 14 15 10',
  key: 'M11 8 A5 5 0 1 1 16 13 L8 21 H3 V16 Z M16 6 L18 8',
  table: 'M4 3 H20 Q22 3 22 5 V19 Q22 21 20 21 H4 Q2 21 2 19 V5 Q2 3 4 3 M2 9 H22 M2 15 H22 M10 9 V21',
}
const escape = (v: any) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const cache = new Map<string, Path2D>()
export function path(d: string) {
  if (!cache.has(d)) {
    if (cache.size > 3500) cache.clear()
    cache.set(d, new Path2D(d))
  }
  return cache.get(d)!
}
const images = new Map<string, HTMLImageElement>()
export function picture(src: string, refresh?: () => void) {
  if (!images.has(src)) {
    if (images.size > 80) images.delete(images.keys().next().value)
    const i = new Image()
    images.set(src, i)
    i.src = src
  }
  const image = images.get(src)!
  if (!image.complete && refresh) image.onload = refresh
  return image
}
const measure = document.createElement('canvas').getContext('2d')!
const measures = new Map<string, number>()
const fonts = (s: number, w: number, style: Typography) => w + ' ' + s + 'px ' + fontStack(style)
export function width(label: string, s: number, w: number, style: Typography = 'Sans-serif') {
  const k = style + '-' + s + '-' + w + '-' + label
  if (measures.has(k)) return measures.get(k)!
  measure.font = fonts(s, w, style)
  const n = measure.measureText(label).width
  if (measures.size > 5000) measures.clear()
  measures.set(k, n)
  return n
}
export function wrap(label: string, max: number, s: number, w: number, style: Typography) {
  const lines: string[] = []
  for (const line of label.split('\n')) {
    let tmp = ''
    for (const word of line.split(' ')) {
      const line = tmp ? tmp + ' ' + word : word
      if (width(line, s, w, style) > max && tmp) {
        lines.push(tmp)
        tmp = word
      } else tmp = line
    }
    lines.push(tmp)
  }
  return lines
}
export function topicLines(o: Item, limit: number, style: Typography) {
  const measure = (text: string) => width(text, o.font, o.weight, o.typography ?? style)
  const result: string[] = []
  for (const line of wrap(o.label, limit, o.font, o.weight, o.typography ?? style)) {
    if (measure(line) <= limit) {
      result.push(line)
      continue
    }
    let part = ''
    for (const char of line) {
      if (part && measure(part + char) > limit) {
        result.push(part)
        part = ''
      }
      part += char
    }
    result.push(part)
  }
  return result
}
export function topicPadding(o: Item) {
  const pad = o.boxStyle === 'Pill' ? 18 : o.leaf ? 12 : o.parent && o.icon ? 9 : 14
  return { pad, icon: o.icon ? (o.parent ? 30 : 45) : 0, note: o.topicNote ? 24 : 0 }
}
export function sizeTopic(item: Item, style: Typography = 'Sans-serif') {
  const o = naturalTopic(item)
  const { pad, icon, note } = topicPadding(o)
  const max = Math.max(460, o.font * 2)
  const lines = topicLines(o, max, style)
  const text = lines.reduce((size, line) => Math.max(size, width(line, o.font, o.weight, o.typography ?? style)), 0)
  const w = Math.max(!o.parent ? 128 : o.leaf ? 62 : 84, Math.ceil(text) + pad * 2 + icon + note + 3)
  const h = Math.max(!o.parent ? 64 : o.leaf ? 34 : 48, Math.ceil(lines.length * o.font * 1.24) + (o.leaf ? 12 : 20))
  return { ...o, w, h, x: o.x + (o.w - w) / 2, y: o.y + (o.h - h) / 2 }
}
export function editingTopic(o: Item, label: string, style: Typography, mode: string) {
  if (o.label === label) return o
  const next = sizeTopic({ ...o, label }, style)
  if (!o.cellSize) {
    if (o.parent && mode !== 'Org chart')
      next.x = o.side === -1 && mode !== 'Timeline' ? o.x + o.w - next.w : o.x
    return next
  }
  const w = Math.max(o.w, next.w), h = Math.max(o.h, next.h)
  return { ...o, label, w, h, x: o.x + (o.w - w) / 2, y: o.y + (o.h - h) / 2 }
}
export function topicRadius(o: Item) {
  if (o.boxStyle === 'Rectangle') return 0
  if (o.boxStyle === 'Pill') return Math.min(o.w, o.h) / 2
  if (o.boxStyle === 'Rounded') return 12
  return o.cellSize ? 5 : o.radius
}
export function canvasTextLayout(o: Item, label: string, style: Typography) {
  const note = o.kind === 'note'
  const shape = isSymbol(o.kind) ? symbolText(o.kind, o.w, o.h) : undefined
  const pad = note ? Math.min(16, o.w * 0.09) : o.kind === 'text' ? 0 : shape?.pad ?? 8
  const rows = o.listStyle ? label.split('\n') : []
  const font = o.typography ?? style
  const spacing = o.font * (note ? 1.3 : 1.24)
  const gap = o.font * 0.35
  const bullet = o.listStyle === 'bullet'
  const gutter = o.listStyle ? Math.min(o.w * 0.4,
    width(bullet ? '•' : rows.length + '.', o.font, o.weight, font) + gap) : 0
  const available = Math.max(1, o.w - pad * 2 - gutter)
  const lines = o.listStyle ? [] : topicLines(label === o.label ? o : { ...o, label }, available, font)
  const markers: { row: number; text: string }[] = []
  rows.forEach((line, i) => {
    markers.push({ row: lines.length, text: bullet ? '•' : i + 1 + '.' })
    for (const part of topicLines({ ...o, label: line }, available, font)) lines.push(part)
  })
  const mid = shape?.mid ?? o.h * (o.kind === 'triangle' ? 0.63 : 0.5)
  const top = note ? Math.min(26, Math.max(12, o.h * 0.15)) : (mid - lines.length * spacing / 2)
  return { pad, gap, gutter, available, spacing, lines, markers, top }
}

export function fitCanvasText(o: Item, label: string, style: Typography, autoWidth = true) {
  let w = o.w
  if (o.kind === 'text' && !o.listStyle && autoWidth) {
    const max = label.split('\n').reduce((n, t) => Math.max(n, width(t, o.font, o.weight, o.typography ?? style)), 0)
    w = Math.max(12, Math.ceil(max) + 4)
  }
  const { lines, spacing, pad } = canvasTextLayout({ ...o, w }, label, style)
  const margin = o.kind === 'note' ? 26 + Math.min(22, w * 0.12) : 2 * pad + 6
  const h = Math.max(o.h, Math.ceil(lines.length * spacing + margin))
  return { ...o, label, w, h, y: o.kind === 'note' ? o.y : o.y + (o.h - h) / 2 }
}

function drawCanvasText(p: Paint, o: Item, ink: string, edit: boolean) {
  const layout = canvasTextLayout(o, o.label, p.typography)
  const { pad, gap, gutter, available, spacing, lines, markers, top } = layout
  const left = pad + gutter
  const x = left + (o.align === 'right' ? available : o.align === 'center' ? available / 2 : 0)
  const y = (i: number) => top + (i + 0.5) * spacing
  for (const { row, text } of markers)
    p.label(text, left - gap, y(row), ink, o.font, o.weight, 'right', Math.max(1, gutter - gap))
  if (!edit) lines.forEach((line, i) => p.label(line, x, y(i), ink, o.font, o.weight, o.align, available))
}

export function noteLayout(o: Item, label: string, style: Typography) {
  const pad = Math.min(16, o.w * 0.09)
  const top = Math.min(26, Math.max(12, o.h * 0.15))
  const available = Math.max(1, o.w - 2 * pad)
  const spacing = o.font * 1.3
  const lines: string[] = []
  const measure = (t: string) => width(t, o.font, o.weight, o.typography ?? style)
  for (const row of wrap(label, available, o.font, o.weight, o.typography ?? style)) {
    if (measure(row) <= available) {
      lines.push(row)
      continue
    }
    let part = ''
    for (const c of row) {
      if (part && measure(part + c) > available) {
        lines.push(part)
        part = ''
      }
      part += c
    }
    lines.push(part)
  }
  const h = Math.max(o.h, Math.ceil(26 + spacing * lines.length + Math.min(22, o.w * 0.12)))
  return { pad, top, available, spacing, lines, h }
}
type WireLayout = { path: string; pts: Pt[]; box?: Box; cut?: string }
export class Paint {
  wireLayouts?: WeakMap<Item, WireLayout>
  typography: Typography = 'Sans-serif'
  ctx: CanvasRenderingContext2D
  svg: string[] = []
  dark = false
  controls = false
  refresh?: () => void
  constructor(ctx?: CanvasRenderingContext2D, dark = false, refresh?: () => void) {
    this.ctx = ctx
    this.dark = dark
    this.refresh = refresh
  }
  begin(x = 0, y = 0, r = 0, scale = 1, opacity = 1) {
    const c = this.ctx
    if (c) {
      c.save()
      c.translate(x, y)
      if (r) c.rotate((r * Math.PI) / 180)
      if (scale !== 1) c.scale(scale, scale)
      c.globalAlpha *= opacity
    } else
      this.svg.push(
        '<g transform="translate(' +
          x +
          ' ' +
          y +
          ') rotate(' +
          r +
          ') scale(' +
          scale +
          ')" opacity="' +
          opacity +
          '">',
      )
  }
  end() {
    if (this.ctx) this.ctx.restore()
    else this.svg.push('</g>')
  }
  line(d: string, color: string, sw = 1, fill = 'none', dash: Dash = false, shadow = 0) {
    const pattern = strokePattern(dash, sw)
    const c = this.ctx
    if (c) {
      const p = path(d)
      if (fill && fill !== 'none') {
        if (shadow) {
          c.shadowColor = 'rgba(24,36,65,.13)'
          c.shadowBlur = shadow
          c.shadowOffsetY = shadow * 0.35
        }
        c.fillStyle = fill
        c.fill(p)
        if (shadow) {
          c.shadowColor = 'transparent'
          c.shadowBlur = c.shadowOffsetY = 0
        }
      }
      if (sw && color && color !== 'none') {
        if (pattern) c.setLineDash(pattern)
        c.strokeStyle = color
        c.lineWidth = sw
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.stroke(p)
        if (dash) c.setLineDash([])
      }
    } else
      this.svg.push(
        '<path d="' +
          escape(d) +
          '" fill="' +
          escape(fill) +
          '" stroke="' +
          escape(color) +
          '" stroke-width="' +
          sw +
          '" ' +
          (pattern ? 'stroke-dasharray="' + pattern.join(' ') + '"' : '') +
          '/>',
      )
  }
  label(t: string, x: number, y: number, color: string, s = 16, w = 500, align = 'center', max = Infinity) {
    const c = this.ctx
    if (c) {
      c.font = fonts(s, w, this.typography)
      c.textBaseline = 'middle'
      c.textAlign = align as CanvasTextAlign
      c.fillStyle = color
      if (isFinite(max)) c.fillText(t, x, y + 0.5, max)
      else c.fillText(t, x, y + 0.5)
    } else
      this.svg.push(
        '<text x="' +
          x +
          '" y="' +
          y +
          '" dominant-baseline="central" text-anchor="' +
          (align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle') +
          '" fill="' +
          escape(color) +
          '" font-family="' +
          escape(fontStack(this.typography)) +
          '" font-size="' +
          s +
          '" font-weight="' +
          w +
          '">' +
          escape(t) +
          '</text>',
      )
  }
  icon(name: string, x: number, y: number, size: number, color: string) {
    if (!icons[name]) return
    this.begin(x - size / 2, y - size / 2, 0, size / 24)
    this.line(icons[name], color, 1.9)
    this.end()
  }
}
export function rect(x: number, y: number, w: number, h: number, r = 0) {
  r = Math.max(0, Math.min(r, w / 2, h / 2))
  if (!r) return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + -w + 'Z'
  return (
    'M' +
    (x + r) +
    ' ' +
    y +
    'h' +
    (w - 2 * r) +
    'a' +
    r +
    ' ' +
    r +
    ' 0 0 1 ' +
    r +
    ' ' +
    r +
    'v' +
    (h - 2 * r) +
    'a' +
    r +
    ' ' +
    r +
    ' 0 0 1 ' +
    -r +
    ' ' +
    r +
    'h' +
    (2 * r - w) +
    'a' +
    r +
    ' ' +
    r +
    ' 0 0 1 ' +
    -r +
    ' ' +
    -r +
    'v' +
    (2 * r - h) +
    'a' +
    r +
    ' ' +
    r +
    ' 0 0 1 ' +
    r +
    ' ' +
    -r +
    'Z'
  )
}
const ellipse = (x: number, y: number, w: number, h = w) =>
  'M' +
  (x - w) +
  ' ' +
  y +
  'a' +
  w +
  ' ' +
  h +
  ' 0 1 0 ' +
  2 * w +
  ' 0a' +
  w +
  ' ' +
  h +
  ' 0 1 0 ' +
  -2 * w +
  ' 0'
const xy = (p: Pt) => p.x + ' ' + p.y
export function outline(o: Item) {
  const w = o.w,
    h = o.h
  if (o.kind === 'note') return sheet(o).outline
  if (o.kind === 'ellipse') return ellipse(w / 2, h / 2, w / 2, h / 2)
  if (o.kind === 'triangle') return 'M' + w / 2 + ' 0 L' + w + ' ' + h + ' H0Z'
  if (o.kind === 'diamond') return symbolOutline('decision', w, h)
  if (isSymbol(o.kind)) return symbolOutline(o.kind, w, h)
  if (o.kind === 'polygon')
    return (
      'M' +
      polygonPoints(o.sides)
        .map((p) => p.x * w + ' ' + p.y * h)
        .join('L') +
      'Z'
    )
  return rect(0, 0, w, h, o.radius)
}
export function connector(o: Item, map: Map<string, Item>) {
  return routeGeometry(o, map).path
}
export function labelBounds(o: Item, map: Map<string, Item>, style: Typography) {
  const { x, y } = labelPoint(o, map)
  const lines = o.label.split('\n')
  const w = Math.max(...lines.map(line => width(line, o.font, o.weight, o.typography ?? style))) + (o.labelPill ? Math.max(16, o.font * 1.25) : 14)
  const h = o.font * 1.2 * lines.length + (o.labelPill ? Math.max(6, o.font * .48) : 6)
  return { x: x - w / 2, y: y - h / 2, w, h }
}
export function wireLine(p: Paint, o: Item, map: Map<string, Item>, color: string, sw: number, dash: Dash) {
  let layout = p.wireLayouts?.get(o)
  if (!layout) {
    const { path, pts } = routeGeometry(o, map)
    layout = { path, pts }
    if (o.label) {
      const box = labelBounds(o, map, p.typography)
      const outer = expand(bounds([...pts.map(q => ({ ...q, w: 0, h: 0 })), box]), sw + 2)
      layout.box = box
      layout.cut = rect(outer.x, outer.y, outer.w, outer.h) + rect(box.x, box.y, box.w, box.h, o.labelPill ? box.h / 2 : 3)
    }
    p.wireLayouts?.set(o, layout)
  }
  const { path, pts, box, cut } = layout
  if (box) {
    if (p.ctx) {
      p.ctx.save()
      p.ctx.clip(new Path2D(cut), 'evenodd')
    } else {
      const id = 'label-gap-' + p.svg.length
      p.svg.push('<clipPath id="' + id + '"><path clip-rule="evenodd" d="' + cut + '"/></clipPath><g clip-path="url(#' + id + ')">')
    }
  }
  p.line(path, color, sw, 'none', dash)
  if (box) p.end()
  return { pts, box }
}
function drawWire(p: Paint, o: Item, map: Map<string, Item>, edit: boolean) {
  const c = o.color
  const { pts, box } = wireLine(p, o, map, c, o.sw, o.dash)
  const a = pts[0], b = pts.at(-1)
  function tip(a: Pt, b: Pt, arrow: string, optional = false, size = 100) {
    if (!arrow || arrow === 'None' || !o.sw || c === 'none') return
    const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
    const paper = surfaceDark(o, map, p.dark, a) ? '#191c22' : '#ffffff'
    if (arrow === 'many' || arrow === 'one') {
      p.begin(a.x, a.y, angle)
      p.line(arrow === 'many' ? 'M1 -7L14 0 1 7 M14 -7 V7' : 'M8 -7 V7' + (optional ? '' : ' M13 -7 V7'), c, o.sw)
      if (optional) p.line(ellipse(21, 0, 4), c, o.sw, paper)
    } else {
      const marker = markers[arrow]
      if (!marker?.path) return
      const scale = size / 100
      const stroke = Math.min(2.2, o.sw)
      p.begin(a.x, a.y, angle, scale)
      if (marker.offset) p.begin(-marker.offset, 0)
      p.line(marker.path, c, stroke, marker.fill === 'solid' ? c : marker.fill === 'hollow' ? paper : 'none')
      if (marker.detail) p.line(marker.detail, c, stroke)
      if (marker.offset) p.end()
    }
    p.end()
  }
  const arrow = connectorEnd(o, map)
  const first = pts.find(point => point.x !== a.x || point.y !== a.y) ?? b
  const last = pts.slice().reverse().find(point => point.x !== b.x || point.y !== b.y) ?? a
  if (arrow === 'Arrow' || arrow === 'Both' || arrow === 'None') {
    const [start, end] = tips(o)
    tip(a, first, start, false, o.startSize)
    tip(b, last, end, false, o.endSize)
  } else {
    tip(a, first, arrow.startsWith('Many') ? 'many' : 'one')
    tip(b, last, arrow.endsWith('many') ? 'many' : 'one', arrow.startsWith('Zero'))
  }
  if (box) {
    const { x, y } = center(box)
    const lines = o.label.split('\n')
    if (edit) return
    const dark = surfaceDark(o, map, p.dark, { x, y })
    if (o.labelPill) {
      p.line(rect(box.x, box.y, box.w, box.h, box.h / 2),
        dark ? '#505868' : '#d1d7e2', 1, dark ? '#282e39' : '#ffffff')
    }
    const ink = labelInk(o, dark)
    lines.forEach((line, i) => p.label(line, x, y + (i - (lines.length - 1) / 2) * o.font * 1.2, ink, o.font, o.weight))
  }
}
export function branch(p: Paint, o: Item, parent: Item, mode: string, previous?: Item) {
  if (mode === 'Tree table') return
  const vertical = mode === 'Org chart'
  const s = o.side || 1,
    u = center(parent),
    v = center(o)
  const a = turn(
    vertical ? pos(u.x, u.y + parent.h / 2 - 1) : pos(u.x + s * (parent.w / 2 - 1), u.y),
    u,
    parent.r,
  )
  const b = turn(vertical ? pos(v.x, v.y - o.h / 2) : pos(v.x - (s * o.w) / 2, v.y), v, o.r)
  const dx = b.x - a.x,
    dy = b.y - a.y
  const one = vertical ? pos(a.x, a.y + dy * 0.51) : pos(a.x + dx * 0.52, a.y),
    two = vertical ? pos(b.x, b.y - dy * 0.51) : pos(b.x - dx * 0.52, b.y)
  const color = o.color === 'none' ? o.branchColor ?? parent.color : o.color
  const tone = hues.find((h) => h[0] === color)?.[2] || color
  if (mode === 'Timeline' && !parent.parent) {
    const start = previous ? center(previous).x : parent.x + parent.w
    const y = s < 0 ? o.y + o.h : o.y
    p.line('M' + start + ' ' + u.y + 'H' + v.x, p.dark ? '#8295b8' : '#889ab8', 2.4)
    p.line('M' + v.x + ' ' + u.y + 'V' + y, tone, 2.4)
    p.line(ellipse(v.x, u.y, 6), p.dark ? '#202534' : '#fff', 2, color)
    return
  }
  if (mode === 'Tree chart' || mode === 'Timeline') {
    const x = parent.x + 16
    const y = mode === 'Timeline' && s < 0 ? parent.y : parent.y + parent.h
    p.line('M' + x + ' ' + y + 'V' + v.y + 'H' + o.x, tone, 2)
    return
  }
  if (vertical) {
    p.line('M' + xy(a) + 'V' + ((a.y + b.y) / 2) + 'H' + b.x + 'V' + b.y, tone, 2)
    return
  }
  p.line('M' + xy(a) + ' C' + xy(one) + ' ' + xy(two) + ' ' + xy(b), tone, o.leaf ? 2 : 3.2)
  if (o.leaf) p.line(ellipse(b.x, b.y, 3.4), 'none', 0, tone)
}
const strokePaths = new WeakMap<number[][], { w: number; h: number; path: Path2D }>()
export function drawStroke(p: Paint, points: number[][], o: Partial<Item>, w = 1, h = 1) {
  if (!points.length || !o.sw || !o.color || o.color === 'none') return
  const c = p.ctx
  if (c) {
    c.lineJoin = c.lineCap = 'round'
    c.strokeStyle = o.color
    c.lineWidth = o.sw
    const cached = o.points === points && strokePaths.get(points)
    if (cached && cached.w === w && cached.h === h) {
      c.stroke(cached.path)
      return
    }
  }
  const pressure = o.pressure && points.some((a) => a[2] !== 0.5)
  const x0 = points[0][0] * w, y0 = points[0][1] * h
  const curve = c && !pressure && o.points === points ? new Path2D() : undefined
  const pen = curve ?? c
  let d = ''
  if (pen) {
    if (!curve) c.beginPath()
    pen.moveTo(x0, y0)
    if (points.length === 1) pen.lineTo(x0 + 0.01, y0)
  } else d = 'M' + x0 + ' ' + y0 + (points.length === 1 ? 'l.01 0' : '')
  for (let i = 1; i < points.length; i++) {
    const x = points[i - 1][0] * w, y = points[i - 1][1] * h
    const next = points[i], last = i === points.length - 1
    const x1 = last ? next[0] * w : (x + next[0] * w) / 2
    const y1 = last ? next[1] * h : (y + next[1] * h) / 2
    if (pen) pen.quadraticCurveTo(x, y, x1, y1)
    else d += ' Q' + x + ' ' + y + ' ' + x1 + ' ' + y1
    if (!pressure) continue
    const thickness = o.sw * (0.4 + 1.2 * next[2])
    if (c) {
      c.lineWidth = thickness
      c.stroke()
      c.beginPath()
      c.moveTo(x1, y1)
    } else {
      p.line(d, o.color, thickness)
      d = 'M' + x1 + ' ' + y1
    }
  }
  if (pressure && points.length > 1) return
  if (curve) {
    strokePaths.set(points, { w, h, path: curve })
    c.stroke(curve)
  } else if (c) c.stroke()
  else p.line(d, o.color, o.sw)
}
function compactText(value: string, limit: number, size: number, weight: number, style: Typography) {
  if (width(value, size, weight, style) <= limit) return value
  const chars = Array.from(value)
  let lo = 0,
    hi = chars.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (width(chars.slice(0, mid).join('') + '…', size, weight, style) <= limit) lo = mid
    else hi = mid - 1
  }
  return chars.slice(0, lo).join('') + '…'
}
function entity(p: Paint, o: Item, focus?: string) {
  const w = o.w,
    h = o.h,
    sy = h / tableHeight(o.fields.length)
  const blank = o.fill === 'none'
  const surface = blank ? (p.dark ? '#171b22' : '#ffffff') : o.fill.toLowerCase()
  const dark = readable(surface) === '#ffffff'
  const tint = tone(surface, 100) === surface
  let body = tone(surface, dark ? 950 : 50) ?? surface
  if (blank) body = 'none'
  else if (surface === tone(surface, 200)) body = tone(surface, 100)
  else if (surface === tone(surface, 50)) body = '#ffffff'
  else if (surface === tone(surface, 950)) body = '#020617'
  const header = blank
    ? 'none'
    : tint
      ? tone(surface, 200)
      : surface === '#ffffff' && /^#[0-9a-f]{6}$/i.test(o.color)
        ? o.color + '20'
        : surface
  const divider = tone(surface, dark ? 800 : 200) ?? (dark ? '#ffffff38' : '#1e293b20')
  const ink = labelInk(o, p.dark)
  const accent = o.color !== 'none' && (readable(o.color) === '#ffffff') !== dark ? o.color : ink
  const inset = Math.min(o.sw / 2, w / 2, h / 2)
  const headerHeight = tableHeader * sy
  const radius = Math.min(o.radius, headerHeight, w / 2)
  const size = Math.max(6, Math.min(o.font, rowHeight * sy * 0.72))
  const typeSize = Math.max(6, size - 1.5)
  const titleSize = Math.max(7, Math.min(o.font + 1, headerHeight * 0.64))
  const muted = dark ? '#cbd5e1' : '#56647a'
  p.line(rect(0, 0, w, h, o.radius), o.color, o.sw, body, false, 5)
  p.line(
    `M${inset} ${headerHeight} V${radius} Q${inset} ${inset} ${radius} ${inset} H${w - radius} Q${w - inset} ${inset} ${w - inset} ${radius} V${headerHeight}Z`,
    'none',
    0,
    header,
  )
  // Keep the table hierarchy relative to the user-selected weight.
  const titleWeight = Math.min(900, o.weight + 50)
  const fieldWeight = Math.max(100, o.weight - 100)
  const typeWeight = Math.max(100, o.weight - 150)
  const hasIcon = Object.hasOwn(tableIcons, o.icon)
  const start = hasIcon ? 34 : 12
  if (hasIcon) p.icon(o.icon, 18, headerHeight / 2, 16, accent)
  p.label(
    compactText(o.label || 'Table', w - start - 12, titleSize, titleWeight, p.typography),
    start,
    headerHeight / 2,
    ink,
    titleSize,
    titleWeight,
    'left',
    Math.max(1, w - start - 10),
  )
  o.fields.forEach((f, i) => {
    const y = rowMid(i) * sy,
      top = y - (rowHeight * sy) / 2
    const selected = f.id === focus
    if (selected)
      p.line(rect(inset, top, w - inset * 2, rowHeight * sy), 'none', 0, dark ? '#8bb5ff36' : '#416aff1c')
    if (!i) p.line('M0 ' + top + 'h' + w, divider, 1)
    if (f.pk) p.icon('key', 18, y, 14, dark ? '#fcd34d' : '#b45309')
    else if (f.fk) p.icon('link', 18, y, 15, dark ? '#93c5fd' : '#2563b9')
    else if (f.unique) p.icon('unique', 18, y, 14, dark ? '#d8b4fe' : '#8152b8')
    const type = f.type.toLowerCase()
    const typeWidth = Math.max(12, Math.min(w * 0.44, width(type, typeSize, typeWeight, p.typography) + 2))
    const nameWidth = Math.max(1, w - typeWidth - 56)
    const suffix = (f.nullable ? '?' : '') + (f.unique && (f.fk || f.pk) ? ' •' : '')
    const name = compactText(
      f.name || 'Column name',
      nameWidth - width(suffix, size, fieldWeight, p.typography),
      size,
      fieldWeight,
      p.typography,
    )
    p.label(name + suffix, 34, y, f.name ? ink : muted, size, fieldWeight, 'left', nameWidth)
    p.label(
      compactText(type, typeWidth, typeSize, typeWeight, p.typography),
      w - 12,
      y,
      muted,
      typeSize,
      typeWeight,
      'right',
      typeWidth,
    )
  })
}
export function frameTitle(o: Item, style: Typography) {
  const name = frameName(o.label)
  const font = o.typography ?? style
  const measure = (text: string) => width(text, o.font, o.weight, font)
  const text = compactText(name, Math.max(72, o.w - 20), o.font, o.weight, font)
  const h = Math.max(26, Math.ceil(o.font * 1.25) + 8)
  return { x: o.x, y: o.y - h - 6, w: Math.ceil(measure(text)) + 20, h, text }
}
function frameExtent(o: Item, style: Typography) {
  const title = frameTitle(o, style)
  const c = turn(center(title), center(o), o.r)
  return bounds([
    rotated(o),
    rotated({ ...o, x: c.x - title.w / 2, y: c.y - title.h / 2, w: title.w, h: title.h }),
  ])
}

const frameCache = new WeakMap<Map<string, Item>, Item[]>()
export function surfaceDark(o: Item, map: Map<string, Item>, fallback: boolean, point?: Pt) {
  if (o.a) {
    if (!frameCache.has(map))
      frameCache.set(map, [...map.values()].filter(f => f.kind === 'frame' && f.fill !== 'none').sort((a,b) => a.w * a.h - b.w * b.h))
    const p = point ?? labelPoint(o, map)
    const frame = frameCache.get(map).find(f => inside(f.r ? turn(p, center(f), -f.r) : p, f))
    return frame ? readable(frame.fill) === '#ffffff' : fallback
  }
  const f = map.get(o.stackId ? map.get(o.stackId)?.frameId : o.frameId)
  return f?.kind === 'frame' && f.fill !== 'none' ? readable(f.fill) === '#ffffff' : fallback
}

export function labelInk(o: Item, dark: boolean) {
  if (!o.customInk && (o.boxStyle === 'Underline' || o.boxStyle === 'Text only')) return dark ? '#edf1fc' : '#262b38'
  return !o.customInk && dark && o.fill === 'none' && ['#262b38', '#202942'].includes(o.ink) ? '#eef0f7' : o.ink
}
function drawBoardItem(p: Paint, o: Item, dark: boolean, editing: boolean, owner?: Item) {
  if (o.customBoardFill && o.fill !== 'none') dark = readable(o.fill) === '#ffffff'
  const ink = dark ? '#f6f8fd' : '#1c273b'
  const muted = dark ? '#c1cada' : '#4b5a70'
  const { w, h } = o
  p.typography = o.typography ?? 'Sans-serif'
  if (o.kind === 'stack') {
    const tone = cardTone(o)
    const accent = dark ? tone.bright : tone.accent
    const count = String(o.count ?? 0)
    const size = Math.max(24, width(count, 12, 600) + 14)
    p.line(outline(o), o.color, o.sw, o.customBoardFill ? o.fill : dark ? tone.stackDark : tone.stackLight, false, 5)
    p.line(o.fold ? 'M18 18L23 23L18 28' : 'M15 21L20 26L25 21', accent, 1.9)
    if (!editing)
      p.label(compactText(o.label, w - size - 62, o.font, o.weight, p.typography), 36, 23, ink, o.font, o.weight, 'left')
    p.line(rect(w - 13 - size, 12, size, 22, 11), 'none', 0, accent + '26')
    p.label(count, w - 13 - size / 2, 23, dark ? accent : ink, 12, 600)
    if (!o.fold && p.controls && !o.lock) {
      p.line(rect(12, h - 38, w - 24, 28, 6), 'none', 0, dark ? '#ffffff0b' : '#ffffff66')
      p.line('M96 ' + (h - 24) + 'h10m-5 -5v10', muted, 1.6)
      p.label('Add card', 113, h - 24, muted, 13, 550, 'left')
    }
    return
  }
  const tone = cardTone(o, owner)
  const accent = dark ? tone.bright : tone.accent
  const content = cardLayout(o, width)
  p.line(outline(o), o.color, o.sw, o.customBoardFill ? o.fill : dark ? tone.dark : tone.light, false, 8)
  p.line(rect(0, 9, 4, h - 18, 2), 'none', 0, accent)
  if (!editing)
    content.title.forEach((t, i) =>
      p.label(t, 18, content.title.length === 1 && h === 54 ? 27 : 15 + (i + .5) * content.spacing, ink, o.font, o.weight, 'left'),
    )
  if (content.description.length) p.icon('document', w - 22, 25, 15, accent)
  content.description.forEach((t, i) => p.label(t, 18, content.descY + 9 + i * 18, muted, 13, 400, 'left'))
  for (const chip of content.chips) {
    const color = dark ? chip.tone.bright : chip.tone.accent
    p.line(rect(chip.x, content.chipY, chip.w, 20, 6), 'none', 0, dark ? '#12162680' : '#ffffffc4')
    p.line(ellipse(chip.x + 9, content.chipY + 10, 3), 'none', 0, color)
    p.label(chip.label, chip.x + 16, content.chipY + 10, ink, 11, 600, 'left')
  }
  if (content.more) p.label('+' + content.more, content.x + 2, content.chipY + 10, muted, 11, 600, 'left')
}
export function drawItem(
  p: Paint,
  o: Item,
  map: Map<string, Item>,
  edit = false,
  style: Typography = 'Sans-serif',
  focus?: string,
) {
  p.typography = o.typography ?? style
  if (o.a) {
    p.begin(0, 0, 0, 1, o.alpha)
    drawWire(p, o, map, edit)
    p.end()
    return
  }
  const c = center(o),
    w = o.w,
    h = o.h,
    k = o.kind,
    dark = surfaceDark(o, map, p.dark)
  p.begin(c.x, c.y, o.r, 1, o.alpha)
  p.begin(-w / 2, -h / 2)
  if (k === 'stroke')
    drawStroke(
      p,
      o.points,
      dark && ['#293550', '#434857', '#414d67', '#343b51'].includes(o.color) ? { ...o, color: '#dbe4fe' } : o,
      w, h,
    )
  else if (k === 'image') {
    if (p.ctx) {
      const i = picture(o.src, p.refresh)
      if (i.naturalWidth) p.ctx.drawImage(i, 0, 0, w, h)
    } else
      p.svg.push(
        '<image width="' +
          w +
          '" height="' +
          h +
          '" preserveAspectRatio="none" href="' +
          escape(o.src) +
          '"/>',
      )
  } else if (k === 'frame') {
    const title = frameTitle(o, p.typography)
    const y = title.y - o.y,
      mid = y + title.h / 2
    const ink = labelInk(o, dark)
    p.line(outline(o), o.color, o.sw, o.fill)
    if (!edit) {
      p.line(rect(0, y, title.w, title.h, 6), o.color, Math.min(1, o.sw), o.fill)
      p.label(title.text, 10, mid, ink, o.font, o.weight, 'left')
    }
  } else if (k === 'card' || k === 'stack') {
    drawBoardItem(p, o, dark, edit, map.get(o.stackId))
  } else if (k === 'note') {
    drawPaper(p, o, path)
    if (o.listStyle) drawCanvasText(p, o, labelInk(o, dark), edit)
    else if (!edit && o.label) {
      const { pad, top, available, lines, spacing } = noteLayout(o, o.label, p.typography)
      const x = o.align === 'left' ? pad : o.align === 'right' ? w - pad : w / 2
      const shown = Math.max(1, Math.floor((h - top - Math.min(10, h * 0.08)) / spacing))
      const ink = labelInk(o, dark)
      lines.slice(0, shown).forEach((line, i) => {
        const text =
          i === shown - 1 && shown < lines.length
            ? compactText(line, Math.max(1, available - o.font), o.font, o.weight, p.typography).replace(
                /…$/,
                '',
              ) + '…'
            : line
        p.label(text, x, top + (i + 0.5) * spacing, ink, o.font, o.weight, o.align, available)
      })
    }
  } else if (k === 'entity') entity(p, o, focus)
  else {
    const mind = k === 'mind',
      primary = mind && o.parent && !o.leaf,
      main = mind && !o.parent && !o.leaf
    const hue = hues.find((v) => v[0] === o.color)
    const bare = mind && (o.boxStyle === 'Underline' || o.boxStyle === 'Text only')
    const edge = o.color === 'none' ? o.branchColor || '#7791cc' : o.color
    const framed = mind && (o.cellSize || (o.boxStyle && o.boxStyle !== 'Auto'))
    const ink = labelInk(o, dark)
    if (edit && k === 'text') {
      if (o.listStyle) drawCanvasText(p, o, ink, true)
      p.end()
      p.end()
      return
    }
    if (bare) {
      if (o.boxStyle === 'Underline') p.line('M0 ' + (h - 1) + 'H' + w, edge, Math.max(1.6, o.sw))
    } else if (framed) {
      const fill = o.fill === 'none' ? (dark ? '#252d3b' : '#f7f9fe') : o.fill
      p.line(rect(0, 0, w, h, topicRadius(o)), hue?.[2] ?? edge, o.sw, fill)
    } else p.line(outline(o), primary ? hue?.[2] || o.color : o.color, o.sw, o.fill, false, main ? 10 : 0)
    if (mind && o.topicNote) {
      p.icon('document', w - 21, h / 2, 17, ink)
    }
    if (isSymbol(k)) {
      const detail = symbolDetails(k, w, h)
      if (detail) p.line(detail, o.color, o.sw)
    }
    if (!mind && o.listStyle) drawCanvasText(p, o, ink, edit)
    else if ((!edit && o.label) || (edit && mind && o.icon)) {
      const geometry = isSymbol(k) ? symbolText(k, w, h) : undefined
      const inset = mind ? topicPadding(o) : undefined
      const pad = geometry ? geometry.pad : k === 'text' ? 0 : inset?.pad ?? 8
      const iw = o.icon ? (main ? 45 : 30) : 0
      const content = w - (inset?.note ?? 0)
      const max = content - pad * 2 - iw
      const lines = mind || k === 'text' ? topicLines(o, Math.max(12, max), p.typography)
        : wrap(o.label, Math.max(12, max), o.font, o.weight, p.typography)
      const spacing = o.font * 1.24,
        base =
          (geometry?.mid ?? h / 2) - ((lines.length - 1) * spacing) / 2 + (k === 'triangle' ? h * 0.13 : 0)
      const len = Math.min(max, Math.max(...lines.map((t) => width(t, o.font, o.weight, p.typography))))
      const left = o.align === 'left' ? pad : o.align === 'right' ? content - pad - iw - len : (content - iw - len) / 2
      if (iw)
        p.icon(
          o.icon,
          left + (main ? 15 : 10),
          h / 2,
          main ? 30 : 21,
          main ? ink : hue?.[3] || (o.color === 'none' ? ink : o.color),
        )
      if (!edit)
        lines.forEach((t, i) =>
          p.label(
            t,
            o.align === 'left'
              ? pad + iw
              : o.align === 'right'
                ? content - pad
                : main && iw
                  ? left + iw
                  : (content + iw) / 2,
            base + i * spacing,
            ink,
            o.font,
            o.weight,
            main && iw ? 'left' : o.align,
            Math.max(1, max),
          ),
        )
    }
    if (o.fold) {
      p.line(ellipse(o.side === -1 ? 0 : w, h / 2, 9), '#ffffff', 1.5, edge)
      p.label('+', o.side === -1 ? 0 : w, h / 2, '#ffffff', 14, 600)
    }
  }
  p.end()
  p.end()
}
export class Scene {
  typography: Typography
  focus?: { id: string; field?: string }
  items: Item[]
  map: Map<string, Item>
  children: Map<string, Item[]>
  visible: Item[]
  extents = new Map<string, Box>()
  modes = new Map<string, string>()
  previousMilestone = new Map<string, string>()
  buckets = new Map<string, number[]>()
  giant: number[] = []
  private changing: Item[] = []
  // Only stable scenes can reuse geometry. Drag previews and reflows mutate endpoints in place.
  private wireLayouts?: WeakMap<Item, WireLayout>
  constructor(
    items: Item[],
    typography: Typography = 'Sans-serif',
    from?: Scene,
    drag?: { base: Scene; ids: Set<string> },
  ) {
    if (!from && !drag) this.wireLayouts = new WeakMap()
    this.typography = typography
    this.items = items
    const g = graph(items)
    this.map = g.byId
    this.children = g.children
    if (drag) {
      const { base, ids } = drag
      this.modes = base.modes
      this.previousMilestone = base.previousMilestone
      this.buckets = base.buckets
      this.giant = base.giant.slice()
      this.extents = new Map(base.extents)
      this.visible = base.visible.map((original, i) => {
        const o = this.map.get(original.id)!
        if (ids.has(o.id) || (o.a && (ids.has(o.a.id) || ids.has(o.b.id))) || ids.has(o.parent)) {
          this.changing.push(o)
          this.giant.push(i)
        }
        return o
      })
      return
    }
    const hidden = new Set<string>()
    const walk = (o: Item, mode: string, hide = false) => {
      if (hide) hidden.add(o.id)
      this.modes.set(o.id, mode)
      let previous: string
      for (const child of g.children.get(o.id) || []) {
        if (mode === 'Timeline' && !o.parent && previous) this.previousMilestone.set(child.id, previous)
        previous = child.id
        walk(child, mode, hide || o.fold)
      }
    }
    for (const o of items) if (o.kind === 'mind' && !o.parent) walk(o, layoutName(o.layout))
    for (const o of items) if (o.stackId && g.byId.get(o.stackId)?.fold) hidden.add(o.id)
    this.visible = items.filter(
      (o) => !hidden.has(o.id) && (!o.a || (!hidden.has(o.a.id) && !hidden.has(o.b.id))),
    )
    this.visible.forEach((o, index) => {
      let b = this.measure(o)
      if (from && (o.a || o.kind === 'mind') && from.extents.has(o.id))
        b = bounds([b, from.extents.get(o.id)])
      this.extents.set(o.id, b)
      if (items.length < 300) return
      if (o.parent && this.map.has(o.parent)) {
        const parent = this.map.get(o.parent)
        b = bounds([b, parent, from?.map.get(o.parent) ?? parent])
      }
      if (
        !this.cells(expand(b, 24), (key) => {
          const bucket = this.buckets.get(key)
          if (bucket) bucket.push(index)
          else this.buckets.set(key, [index])
        })
      )
        this.giant.push(index)
    })
  }
  private measure(o: Item) {
    const b = o.kind === 'frame' ? frameExtent(o, this.typography) : extent(o, this.map)
    if (!o.a) return b
    const boxes = [b]
    if (o.label) boxes.push(labelBounds(o, this.map, this.typography))
    if (o.startSize || o.endSize) {
      const pts = routeGeometry(o, this.map).pts
      const styles = tips(o)
      for (const i of [0, 1]) {
        const size = i ? o.endSize : o.startSize
        if (!size || styles[i] === 'None') continue
        const point = i ? pts.at(-1) : pts[0]
        boxes.push(expand({x:point.x,y:point.y,w:0,h:0}, 11 * size / 100))
      }
    }
    return boxes.length === 1 ? b : bounds(boxes)
  }
  transformPreview(ids: Set<string>) {
    const items = this.items.map(o => ids.has(o.id) ? { ...o } : o)
    return new Scene(items, this.typography, undefined, { base: this, ids })
  }
  updateGeometry(changes: Item[]) {
    this.wireLayouts = undefined
    for (const item of changes) {
      Object.assign(this.map.get(item.id)!, item)
      if (item.kind === 'frame') frameCache.delete(this.map)
    }
    for (const o of this.changing) this.extents.set(o.id, this.measure(o))
  }
  cells(b: Box, visit: (key: string) => void) {
    if ((b.w / 512 + 1) * (b.h / 512 + 1) > 4000) return false
    for (let i = Math.floor(b.x / 512); i <= Math.floor((b.x + b.w) / 512); i++)
      for (let j = Math.floor(b.y / 512); j <= Math.floor((b.y + b.h) / 512); j++) visit(i + ',' + j)
    return true
  }
  candidates(b: Box) {
    if (!this.buckets.size) return this.visible
    const indices = new Set(this.giant)
    const add = (i: number) => indices.add(i)
    if (!this.cells(b, (key) => this.buckets.get(key)?.forEach(add))) return this.visible
    if (indices.size === this.visible.length) return this.visible
    if (indices.size > this.visible.length / 4) return this.visible.filter((_, i) => indices.has(i))
    return Array.from(indices).sort((a, b) => a - b).map(i => this.visible[i])
  }
  area(list = this.visible) {
    return bounds(list.map((o) => expand(this.extents.get(o.id) || o, Math.max(1, o.sw / 2))))
  }
  paint(p: Paint, viewport?: Box, edit?: string, zoom = 1, draftLabel?: string) {
    p.wireLayouts = viewport && p.ctx ? this.wireLayouts : undefined
    p.controls = !!viewport
    const items = viewport ? this.candidates(viewport) : this.visible
    const view = viewport && expand(viewport, 22)
    const seen = view ? items.filter((o) => intersects(view, this.extents.get(o.id))) : items
    const frames = seen.filter((o) => o.kind === 'frame').sort((a, b) => b.w * b.h - a.w * a.h)
    for (const o of frames) drawItem(p, o, this.map, edit === o.id, this.typography)
    for (const o of seen) if (o.kind === 'stack') drawItem(p, o, this.map, edit === o.id, this.typography)
    for (const o of items)
      if (o.parent && this.map.has(o.parent))
        branch(p, o, this.map.get(o.parent), this.modes.get(o.id), this.map.get(this.previousMilestone.get(o.id)))
    const ctx = p.ctx,
      simple = ctx && seen.length > 350 && zoom < 0.3
    for (const o of seen) {
      if (o.kind === 'frame' || o.kind === 'stack') continue
      if (
        simple &&
        !o.r &&
        o.alpha === 1 &&
        o.font * zoom < 4.8 &&
        (o.kind === 'rect' || o.kind === 'rounded') &&
        o.fill !== 'none'
      ) {
        ctx.fillStyle = o.fill
        ctx.fillRect(o.x, o.y, o.w, o.h)
        if (o.sw * zoom > 0.4 && o.color !== 'none') {
          ctx.lineWidth = o.sw
          ctx.strokeStyle = o.color
          ctx.strokeRect(o.x, o.y, o.w, o.h)
        }
      } else {
        let item = o
        if (edit === o.id && draftLabel !== undefined) {
          if (o.a) item = { ...o, label: draftLabel || '  ', labelPill: false }
          if (o.kind === 'mind') item = editingTopic(o, draftLabel, this.typography, this.modes.get(o.id))
          if (o.listStyle) item = fitCanvasText(o, draftLabel, this.typography)
          else if (o.kind === 'note') item = { ...o, h: noteLayout(o, draftLabel, this.typography).h }
        }
        drawItem(
          p,
          item,
          this.map,
          edit === o.id,
          this.typography,
          this.focus?.id === o.id ? this.focus.field : undefined,
        )
      }
    }
    p.wireLayouts = undefined
    return seen
  }
}
export function fit(b: Box, w: number, h: number, pad = 40, limit = 1.4): Camera {
  const z = clamp(Math.min((w - pad * 2) / b.w, (h - pad * 2) / b.h, limit), 0.05, 16)
  return { ...center(b), z }
}
export { background } from './grid.ts'
export function raster(page: Page, thumb = false, refresh?: () => void) {
  const scene = new Scene(page.items, page.typography),
    b = expand(scene.area(), thumb ? 32 : 24)
  const canvas = document.createElement('canvas')
  const z = thumb
    ? Math.min(480 / b.w, 290 / b.h, 2)
    : Math.min(2, 8192 / Math.max(b.w, b.h), Math.sqrt(28000000 / (b.w * b.h)))
  canvas.width = thumb ? 512 : Math.max(1, Math.ceil(b.w * z))
  canvas.height = thumb ? 320 : Math.max(1, Math.ceil(b.h * z))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = page.paper === 'auto' ? '#fbfbfa' : page.paper
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.scale(z, z)
  ctx.translate(-center(b).x, -center(b).y)
  scene.paint(new Paint(ctx, page.paper !== 'auto' && readable(page.paper) === '#ffffff', refresh), undefined, undefined, thumb ? z : 1)
  return canvas
}
export function vector(page: Page, styles = '') {
  const scene = new Scene(page.items, page.typography),
    b = expand(scene.area(), 24),
    p = new Paint()
  scene.paint(p)
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    [b.x, b.y, b.w, b.h].join(' ') +
    '" width="' +
    b.w +
    '" height="' +
    b.h +
    '" stroke-linecap="round" stroke-linejoin="round" font-family="Arial,sans-serif">' +
    styles +
    p.svg.join('') +
    '</svg>'
  )
}
