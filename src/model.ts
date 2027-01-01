import { arrangeOutline, arrangeTable, arrangeTimeline, layoutName, naturalTopic, type TopicBox } from './mind.ts'
export { layouts } from './mind.ts'
import { copyPages as duplicatePages, mapReferences, referenceText } from './references.ts'
import { polygonAnchor } from './polygon.ts'
export const uid = () => crypto.randomUUID()
export type Pt = { x: number; y: number }
export type Box = Pt & { w: number; h: number }
export type Camera = Pt & { z: number }
export type Field = {
  id: string
  name: string
  type: string
  pk?: boolean
  fk?: boolean
  unique?: boolean
  nullable?: boolean
}
export type End = Pt & { id?: string; field?: string; side?: string }
export type Item = Box & {
  id: string
  kind: string
  label: string
  r: number
  fill: string
  color: string
  ink: string
  customInk?: boolean
  sw: number
  alpha: number
  radius: number
  sides?: number
  typography?: Typography
  font: number
  weight: number
  align: string
  listStyle?: 'bullet' | 'number'
  group?: string
  frameId?: string | null
  stackId?: string
  rank?: number
  count?: number
  customBoardFill?: boolean
  tone?: string
  customCardTone?: boolean
  description?: string
  labels?: string[]
  lock?: boolean
  icon?: string
  parent?: string
  layout?: string
  topicNote?: string
  boxStyle?: TopicBox
  childStyle?: TopicBox
  cellSize?: { w: number; h: number }
  side?: number
  fold?: boolean
  leaf?: boolean
  branchColor?: string
  a?: End
  b?: End
  bend?: Pt
  tracks?: { axis: 'x' | 'y'; offset: number }[]
  corner?: string
  startTip?: string
  endTip?: string
  startSize?: number
  endSize?: number
  labelAt?: number
  labelOffset?: Pt
  route?: string
  dash?: import('./lineStyles.ts').Dash
  labelPill?: boolean
  arrow?: string
  fields?: Field[]
  src?: string
  points?: number[][]
  smooth?: number
  pressure?: boolean
  brush?: string
}
export type Page = {
  tabIcon?: TabIcon
  iconColor?: string
  typography?: Typography
  id: string
  name: string
  items: Item[]
  camera?: Camera
  bg: string
  paper: string
  gridColor?: string
  gap: number
  divisions?: number
}
export type Doc = {
  id: string
  name: string
  pages: Page[]
  current: string
  created: number
  modified: number
  opened: number
  folder: string
  star?: boolean
  trash?: boolean
  thumb?: string
}
export type Template = { name: string; cat: string; desc: string; pages: Page[]; id?: string }
export const fontStacks = {
  'Sans-serif': '-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif',
  Serif: 'Georgia,"Times New Roman",serif',
  Slab: '"Roboto Slab",Rockwell,serif',
  Handwriting: '"Shantell Sans","Segoe Print",cursive',
  Mono: '"JetBrains Mono",monospace',
}
export type Typography = keyof typeof fontStacks
export const typefaces = Object.keys(fontStacks) as Typography[]
export const fontStack = (style: Typography = 'Sans-serif') => fontStacks[style]
export const tabIcons = {
  file: 'Page',
  brainstorm: 'Brainstorm',
  flow: 'Flow',
  entity: 'Database',
  architecture: 'Architecture',
  wireframe: 'Wireframe',
  sketch: 'Sketch',
  note: 'Note',
  image: 'Image',
  grid: 'Grid',
  layers: 'Layers',
  box: 'Box',
  star: 'Star',
  done: 'Done',
  activity: 'Activity',
  branch: 'Branch',
  svg: 'Code',
  palette: 'Palette',
}
export type TabIcon = keyof typeof tabIcons
const automaticIcons = new Map<string, TabIcon>([
  ['Brainstorm', 'brainstorm'],
  ['User Flow', 'flow'],
  ['Database ERD', 'entity'],
  ['System Architecture', 'architecture'],
  ['Wireframe', 'wireframe'],
  ['Sketchbook', 'sketch'],
])
export const pageIcon = (page: Pick<Page, 'name' | 'tabIcon'>) =>
  page.tabIcon ?? automaticIcons.get(page.name) ?? 'file'

export const clamp = (n: number, l: number, h: number) => Math.max(l, Math.min(h, n))
export const pos = (x: number, y: number) => ({ x, y })
export const center = (o: Box) => pos(o.x + o.w / 2, o.y + o.h / 2)
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
export const box = (a: Pt, b: Pt) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x),
  h: Math.abs(a.y - b.y),
})
export const expand = (b: Box, n: number) => ({ x: b.x - n, y: b.y - n, w: b.w + n * 2, h: b.h + n * 2 })
export const intersects = (a: Box, b: Box) =>
  a.x <= b.x + b.w && a.y <= b.y + b.h && b.x <= a.x + a.w && b.y <= a.y + a.h
export const inside = (p: Pt, b: Box) => p.x >= b.x && p.y >= b.y && p.x <= b.x + b.w && p.y <= b.y + b.h
export const turn = (p: Pt, c: Pt, r: number) => {
  const t = (r * Math.PI) / 180,
    s = Math.sin(t),
    k = Math.cos(t)
  return pos(c.x + (p.x - c.x) * k - (p.y - c.y) * s, c.y + (p.y - c.y) * k + (p.x - c.x) * s)
}
export function bounds(items: Box[]): Box {
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const i of items) {
    x = Math.min(i.x, x)
    y = Math.min(i.y, y)
    right = Math.max(right, i.x + i.w)
    bottom = Math.max(bottom, i.y + i.h)
  }
  return items.length ? { x, y, w: right - x, h: bottom - y } : { x: 0, y: 0, w: 1, h: 1 }
}
export function rotated(o: Item) {
  if (!o.r) return { x: o.x, y: o.y, w: o.w, h: o.h }
  const c = center(o),
    v = Math.abs(Math.cos((o.r * Math.PI) / 180)),
    u = Math.abs(Math.sin((o.r * Math.PI) / 180))
  const w = o.w * v + o.h * u,
    h = o.h * v + o.w * u
  return { x: c.x - w / 2, y: c.y - h / 2, w, h }
}
export function make(
  kind: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label = '',
  opts: Partial<Item> = {},
): Item {
  return {
    id: uid(),
    kind,
    x,
    y,
    w,
    h,
    label,
    r: 0,
    fill: '#dbeafe',
    color: '#1e3a8a',
    ink: '#202942',
    sw: 1,
    alpha: 1,
    radius: kind === 'rounded' ? 12 : 0,
    font: 16,
    weight: 500,
    align: 'center',
    ...opts,
  }
}
export function page(name: string, items: Item[] = [], bg = 'Dots'): Page {
  return { id: uid(), name, items, bg, paper: 'auto', gap: 20, divisions: 5 }
}
export function documentOf(name: string, pages = [page('Page 1')], folder = ''): Doc {
  const now = Date.now()
  return { id: uid(), name, pages, current: pages[0].id, folder, created: now, modified: now, opened: now }
}
export function move(o: Item, dx: number, dy: number) {
  const step = (e: End) => ({ ...e, x: e.x + dx, y: e.y + dy })
  return { ...o, ...pos(o.x + dx, o.y + dy), ...(o.a ? { a: step(o.a), b: step(o.b!) } : {}) }
}
export function cloneItems(items: Item[], dx = 0, dy = 0, fromPage?: string, toPage = fromPage) {
  const ids = new Map(items.map((o) => [o.id, uid() as string]))
  const groups = new Map(items.filter((o) => o.group).map((o) => [o.group, uid()]))
  const end = (p: End) => ({ ...p, id: ids.get(p.id) })
  return items.map((o) => ({
    ...move(
      {
        ...o,
        parent: ids.get(o.parent),
        ...(o.kind === 'mind' && o.parent && !ids.has(o.parent) ? { layout: 'Balanced', leaf: false } : {}),
        stackId: ids.get(o.stackId),
        rank: ids.has(o.stackId) ? o.rank : undefined,
        ...(o.labels ? { labels: [...o.labels] } : {}),
        group: groups.get(o.group),
        frameId: ids.get(o.frameId) ?? (o.kind === 'frame' ? null : undefined),
        id: ids.get(o.id)!,
        ...(o.kind === 'card' && o.description && fromPage ? {
          description: mapReferences(o.description, ref =>
            ref.pageId === fromPage && ids.has(ref.itemId)
              ? referenceText({ ...ref, pageId: toPage, itemId: ids.get(ref.itemId) })
              : undefined,
          ),
        } : {}),
        ...(o.a ? { a: end(o.a), b: end(o.b!) } : {}),
      },
      dx,
      dy,
    ),
  }))
}
export const copyPages = (pages: Page[]) => duplicatePages(pages, uid)
export const copyPage = (p: Page) => copyPages([p])[0]
export const field = (name: string, type = 'UUID', props: Partial<Field> = {}): Field => ({
  id: uid(),
  name,
  type,
  ...props,
})
export const tableHeader = 36
export const rowHeight = 26
export const tableHeight = (count: number) => tableHeader + count * rowHeight + 4
export const rowMid = (i: number) => tableHeader + rowHeight * (i + 0.5)
export const newFields = () => [field('id', 'UUID', { pk: true })]
export const table = (name: string, x: number, y: number, fields = newFields(), color = '#4e71e0') =>
  make('entity', x, y, 252, tableHeight(fields.length), name, {
    fields,
    fill: '#ffffff',
    color,
    sw: 1,
    radius: 8,
    align: 'left',
    font: 14,
    weight: 600,
  })
export const wire = (a: End, b: End, opts: Partial<Item> = {}) =>
  make('connector', 0, 0, 1, 1, '', {
    a,
    b,
    color: '#71809c',
    route: 'Elbow',
    arrow: 'Arrow',
    fill: 'none',
    font: 14,
    ...opts,
  })
export const connect = (a: Item, b: Item, opts: Partial<Item> = {}, first?: string, second?: string) => {
  const end = (o: Item, name?: string) => ({
    ...center(o),
    id: o.id,
    field: o.fields?.find((f) => f.name === name)?.id,
  })
  return wire(end(a, first), end(b, second), opts)
}
export const hues = [
  ['#8c64df', '#eee6ff', '#b197f5', '#7040c9'],
  ['#ee9241', '#ffead7', '#f4ae6e', '#d87522'],
  ['#20ad8b', '#d8f6eb', '#69cfb1', '#0b9576'],
  ['#508df2', '#e0edff', '#88b6f9', '#3478df'],
  ['#e16d9e', '#ffe4ef', '#f19bbb', '#cf477d'],
  ['#d6a11d', '#fff2c9', '#e8bf56', '#bc850b'],
]
export const root = (label: string, x: number, y: number) =>
  make('mind', x - 107, y - 39, 214, 78, label, {
    layout: 'Balanced',
    fill: '#4468e9',
    color: '#375ada',
    ink: '#ffffff',
    radius: 16,
    sw: 1,
    font: 21,
    weight: 650,
  })
export function topic(parent: Item, label: string, i: number, icon?: string) {
  const leaf = !!parent.parent
  const [color, fill] = hues[i % 6]
  return make('mind', 0, 0, leaf ? 160 : Math.max(166, label.length * 9 + 56), leaf ? 34 : 52, label, {
    parent: parent.id,
    typography: parent.typography,
    side: i % 2 ? 1 : -1,
    leaf,
    icon,
    fill: leaf ? 'none' : fill,
    ink: '#262b38',
    color: leaf ? 'none' : color,
    branchColor: leaf ? parent.branchColor ?? parent.color : undefined,
    font: leaf ? 16 : 17,
    radius: leaf ? 8 : 13,
    weight: leaf ? 450 : 600,
    sw: 1,
  })
}
export function graph(items: Item[]) {
  const children = new Map<string, Item[]>(),
    byId = new Map<string, Item>()
  for (const o of items) {
    byId.set(o.id, o)
    if (o.parent) {
      if (!children.has(o.parent)) children.set(o.parent, [])
      children.get(o.parent).push(o)
    }
  }
  return { children, byId }
}
export function family(id: string, g: ReturnType<typeof graph>) {
  const seen = new Set<string>()
  function visit(k: string) {
    if (seen.has(k)) return
    seen.add(k)
    for (const c of g.children.get(k) || []) visit(c.id)
  }
  visit(id)
  return seen
}
export function ancestor(o: Item, g: ReturnType<typeof graph>) {
  let p = o
  while (p.parent && g.byId.has(p.parent)) p = g.byId.get(p.parent)!
  return p
}
export function layout(items: Item[], id: string, compact = false) {
  return layoutMaps(items, [id], compact)
}
export function layoutMaps(items: Item[], ids: Iterable<string>, compact = false) {
  const g = graph(items)
  const out = new Map<string, Item>()
  const roots = new Set<Item>()
  for (const id of ids) {
    const start = g.byId.get(id)
    if (start?.kind === 'mind') roots.add(ancestor(start, g))
  }
  for (const root of roots) arrangeMap(root, g, out, compact)
  return out.size ? items.map(o => out.get(o.id) ?? o) : items
}
function arrangeMap(original: Item, g: ReturnType<typeof graph>, out: Map<string, Item>, compact: boolean) {
  const main = naturalTopic(original)
  const mode = layoutName(main.layout)
  const vertical = mode === 'Org chart'
  if (main !== original) out.set(main.id, main)
  const cross = (o: Item) => (vertical ? o.w : o.h)
  const along = (o: Item) => (vertical ? o.h : o.w)
  const kids = (o: Item) => {
    if (o.fold) return []
    const list = g.children.get(o.id) || []
    return list.some(child => child.cellSize) ? list.map(naturalTopic) : list
  }
  if (mode === 'Tree chart' || mode === 'Timeline' || mode === 'Tree table') {
    if (mode === 'Tree chart') arrangeOutline(main, kids, out)
    if (mode === 'Timeline') arrangeTimeline(main, kids, out)
    if (mode === 'Tree table') arrangeTable(main, kids, out)
    return
  }
  const gap = (o: Item) => (!o.parent ? (vertical ? 40 : compact ? 32 : 52) : vertical ? 22 : 16)
  const total = (p: Item, list: Item[]) =>
    list.reduce((v, k) => v + size(k), 0) + gap(p) * Math.max(0, list.length - 1)
  const cache = new Map<string, number>()
  function size(o: Item) {
    if (!cache.has(o.id)) cache.set(o.id, Math.max(cross(o), total(o, kids(o))))
    return cache.get(o.id)!
  }
  function place(p: Item, list: Item[], side: number) {
    const c = center(p),
      a = vertical ? c.y : c.x
    let t = (vertical ? c.x : c.y) - total(p, list) / 2
    for (const o of list) {
      const next = a + side * (along(p) / 2 + (vertical ? 72 : !p.parent ? 95 : 66) + along(o) / 2),
        b = t + size(o) / 2
      const node = {
        ...o,
        x: (vertical ? b : next) - o.w / 2,
        y: (vertical ? next : b) - o.h / 2,
        side,
        align: o.leaf && !vertical ? (side === 1 ? 'left' : 'right') : 'center',
      }
      out.set(node.id, node)
      place(node, kids(o), side)
      t += size(o) + gap(p)
    }
  }
  const list = kids(main)
  if (mode === 'Balanced') {
    for (const side of [-1, 1])
      place(
        main,
        list.filter((o, i) => (o.side || (i % 2 ? 1 : -1)) === side),
        side,
      )
  } else place(main, list, mode === 'Left tree' ? -1 : 1)
}
export function removeItems(items: Item[], ids: Set<string>) {
  const g = graph(items)
  const removed = new Set<string>()
  for (const id of ids) {
    const o = g.byId.get(id)
    if (!o || o.lock || removed.has(id)) continue
    if (o.kind === 'mind') family(id, g).forEach((k) => removed.add(k))
    else removed.add(id)
  }
  const kept = items.filter(
    (o) => !removed.has(o.id) && !(o.a && (removed.has(o.a.id) || removed.has(o.b.id))),
  )
  const changed = new Set<string>()
  const roots = new Map<string, Set<number>>()
  for (const id of removed) {
    let child = g.byId.get(id)
    if (child.kind !== 'mind' || !child.parent || removed.has(child.parent)) continue
    let parent = g.byId.get(child.parent)
    while (parent) {
      changed.add(parent.id)
      if (!parent.parent) {
        if (!roots.has(parent.id)) roots.set(parent.id, new Set())
        roots.get(parent.id).add(parent.layout === 'Balanced' ? child.side : 0)
        break
      }
      child = parent
      parent = g.byId.get(child.parent)
    }
  }
  if (!roots.size) return kept
  const positions = new Map<string, Item>()
  let remaining: ReturnType<typeof graph>
  for (const [id, sides] of roots) {
    const main = g.byId.get(id)
    const mode = layoutName(main.layout)
    if (['Tree chart', 'Timeline', 'Tree table'].includes(mode)) {
      remaining ??= graph(kept)
      arrangeMap(main, remaining, positions, false)
      continue
    }
    const vertical = mode === 'Org chart'
    const axis = vertical ? 'x' : 'y'
    const measure = vertical ? 'w' : 'h'
    const kids = (o: Item) => (g.children.get(o.id) || []).filter((c) => !removed.has(c.id))
    const offsets = new Map<string, number>()
    function pack(parent: Item, children: Item[]) {
      const spans = children.map(span)
      const gap = parent.parent ? (vertical ? 22 : 16) : vertical ? 40 : 52
      const total = spans.reduce((n, [a, b]) => n + b - a, 0) + gap * (children.length - 1)
      let cursor = center(parent)[axis] - total / 2
      children.forEach((c, i) => {
        const [a, b] = spans[i]
        offsets.set(c.id, cursor - a)
        cursor += b - a + gap
      })
    }
    function span(o: Item) {
      let min = o[axis],
        max = min + o[measure]
      if (!o.fold) {
        const children = kids(o)
        if (changed.has(o.id)) pack(o, children)
        for (const c of children) {
          const [a, b] = spanOf(c)
          const delta = offsets.get(c.id) || 0
          min = Math.min(min, a + delta)
          max = Math.max(max, b + delta)
        }
      }
      spans.set(o.id, [min, max])
      return [min, max]
    }
    const spans = new Map<string, number[]>()
    const spanOf = (o: Item) => spans.get(o.id) ?? span(o)
    function shift(o: Item, base: number) {
      const delta = base + (offsets.get(o.id) || 0)
      if (Math.abs(delta) > 0.001) positions.set(o.id, { ...o, [axis]: o[axis] + delta })
      for (const c of kids(o)) shift(c, delta)
    }
    if (main.fold) continue
    for (const side of sides) {
      const children = kids(main).filter((o) => !side || o.side === side)
      pack(main, children)
      for (const child of children) shift(child, 0)
    }
  }
  return kept.map((o) => positions.get(o.id) ?? o)
}
export function mindMap(name: string, branches: string[][], icons: string[] = []) {
  const r = root(name, 0, 0)
  r.icon = icons[0]
  const items = [r]
  branches.forEach(([name, ...labels], i) => {
    const child = topic(r, name, i, icons[i + 1])
    items.push(child, ...labels.map((s, j) => topic(child, s, j)))
  })
  return layout(items, r.id)
}
export function anchor(o: Item, other: Pt, e: End) {
  const c = center(o),
    p = turn(other, c, -o.r)
  const i = o.fields?.findIndex((f) => f.id === e.field) ?? -1
  const side =
    e.side ||
    (i >= 0 || Math.abs(p.x - c.x) * o.h >= Math.abs(p.y - c.y) * o.w
      ? p.x < c.x
        ? 'left'
        : 'right'
      : p.y < c.y
        ? 'top'
        : 'bottom')
  if (o.kind === 'polygon' || o.kind === 'triangle') {
    const point = polygonAnchor(o.kind === 'triangle' ? 3 : o.sides, side)
    return turn(pos(o.x + point.x * o.w, o.y + point.y * o.h), c, o.r)
  }
  const inset = o.kind === 'dataIO' ? o.w * 0.09 : 0
  const x = side === 'left' ? o.x + inset : side === 'right' ? o.x + o.w - inset : c.x
  const y =
    i >= 0 && side !== 'top' && side !== 'bottom'
      ? o.y + (rowMid(i) * o.h) / tableHeight(o.fields.length)
      : side === 'top'
        ? o.y
        : side === 'bottom'
          ? o.y + o.h * (o.kind === 'documentShape' ? 0.9 : 1)
          : c.y
  return turn(pos(x, y), c, o.r)
}
export function anchors(o: Item): End[] {
  const list: End[] = []
  for (const side of ['left', 'right', 'top', 'bottom']) {
    const add = (field?: string) =>
      list.push({ ...anchor(o, center(o), { x: 0, y: 0, side, field }), id: o.id, side, field })
    add()
    if (side === 'left' || side === 'right') o.fields?.forEach((f) => add(f.id))
  }
  return list
}
function ports(o: Item, map: Map<string, Item>) {
  const a = map.get(o.a.id), b = map.get(o.b.id)
  if (!a || !b || a === b || a.fields || b.fields || a.r || b.r) return [o.a, o.b]
  const dx = center(b).x - center(a).x, dy = center(b).y - center(a).y
  const gapX = Math.abs(dx) - (a.w + b.w) / 2
  const gapY = Math.abs(dy) - (a.h + b.h) / 2
  const horizontal = dx < 0 ? ['left', 'right'] : ['right', 'left']
  const vertical = dy < 0 ? ['top', 'bottom'] : ['bottom', 'top']
  const main = gapX >= gapY ? horizontal : vertical
  if (o.route === 'Elbow' && !o.a.side && !o.b.side && gapX > 30 && gapY > 30) {
    const second = main === horizontal ? vertical : horizontal
    return [{ ...o.a, side: main[0] }, { ...o.b, side: second[1] }]
  }
  return [o.a, o.b].map((e, i) => {
    const preferred = gapX > 12 && e.side === horizontal[i] || gapY > 12 && e.side === vertical[i]
    return { ...e, side: preferred ? e.side : main[i] }
  })
}
export function ends(o: Item, map: Map<string, Item>, [from, to] = ports(o, map)) {
  const a = map.get(o.a.id), b = map.get(o.b.id)
  return [a ? anchor(a, b ? center(b) : o.b, from) : o.a, b ? anchor(b, a ? center(a) : o.a, to) : o.b]
}
export { tipStyles } from './lineStyles.ts'
export function tips(o: Item) {
  return [o.startTip ?? (o.arrow === 'Both' ? 'Arrow' : 'None'), o.endTip ?? (o.arrow === 'None' ? 'None' : 'Arrow')]
}
export function swappedMarkers(o: Item): Partial<Item> {
  const [start, end] = tips(o)
  return { startTip: end, endTip: start, startSize: o.endSize, endSize: o.startSize }
}
export function isRelation(o: Item, map: Map<string, Item>) {
  return !!(o.a && map.get(o.a.id)?.fields && map.get(o.b.id)?.fields)
}
export const generalEnds = ['None', 'Arrow', 'Both']
export function connectorEnd(o: Item, map: Map<string, Item>) {
  const general = generalEnds.includes(o.arrow)
  return isRelation(o, map) ? (general ? 'One to many' : o.arrow) : (general ? o.arrow : 'Arrow')
}
export function linkPoints(o: Item, map: Map<string, Item>) {
  const pair = ports(o, map)
  const [a, b] = ends(o, map, pair),
    dx = b.x - a.x,
    dy = b.y - a.y
  const start = pair[0].side, end = pair[1].side
  const vertical = (side: string) => side === 'top' || side === 'bottom'
  if (o.route === 'Elbow' && o.tracks?.length) {
    const first = o.tracks[0], last = o.tracks.at(-1)
    if ((!start || vertical(start) === (first.axis === 'y')) &&
        (!end || vertical(end) === (last.axis === 'y'))) {
      const pts: Pt[] = [a]
      for (const { axis, offset } of o.tracks)
        pts.push({ ...pts.at(-1), [axis]: (a[axis] + b[axis]) / 2 + offset })
      pts.push({ ...b, [last.axis]: pts.at(-1)[last.axis] }, b)
      const outward = (p: Pt, q: Pt, side?: string) =>
        side === 'top' ? q.y < p.y : side === 'bottom' ? q.y > p.y :
        side === 'left' ? q.x < p.x : side === 'right' ? q.x > p.x : true
      if ((!o.a.id || outward(a, pts[1], start)) && (!o.b.id || outward(b, pts.at(-2), end))) return pts
    }
  }
  if (o.bend) {
    const x = a.x + dx / 2 + o.bend.x
    const y = a.y + dy / 2 + o.bend.y
    if (o.route === 'Curve') {
      const cx = 4 * o.bend.x / 3
      const cy = 4 * o.bend.y / 3
      return [a, pos(a.x + dx / 3 + cx, a.y + dy / 3 + cy), pos(b.x - dx / 3 + cx, b.y - dy / 3 + cy), b]
    }
    if (o.route === 'Straight') return [a, pos(x, y), b]
    const v = start ? vertical(start) : !o.a.field && Math.abs(dy) > Math.abs(dx)
    const endV = end ? vertical(end) : v
    const detour = v === endV && (v ? (x - a.x) * (x - b.x) > 0 : (y - a.y) * (y - b.y) > 0)
    function leg(point: Pt, upright: boolean) {
      if (!detour) return [upright ? pos(point.x, y) : pos(x, point.y)]
      const offset = clamp(upright ? y - point.y : x - point.x, -32, 32) / 2
      return upright
        ? [pos(point.x, point.y + offset), pos(x, point.y + offset)]
        : [pos(point.x + offset, point.y), pos(point.x + offset, y)]
    }
    return [a, ...leg(a, v), pos(x, y), ...leg(b, endV).reverse(), b]
  }
  const self = o.a.id && o.a.id === o.b.id ? map.get(o.a.id) : undefined
  if (self?.fields && !o.a.side && !o.b.side) {
    const reach = turn(pos(o.route === 'Curve' ? 64 : 44, 0), pos(0, 0), self.r)
    const offset = (p: Pt) => pos(p.x + reach.x, p.y + reach.y)
    return [a, offset(a), offset(b), b]
  }
  const v =
    vertical(start) || (!start && !o.a.field && Math.abs(dy) > Math.abs(dx))
  if (o.route === 'Straight') return [a, b]
  if (
    o.route === 'Elbow' &&
    start &&
    end &&
    ['top', 'bottom'].includes(start) !== ['top', 'bottom'].includes(end)
  ) {
    return [a, ['top', 'bottom'].includes(start) ? pos(a.x, b.y) : pos(b.x, a.y), b]
  }
  return v
    ? [a, pos(a.x, a.y + dy / 2), pos(b.x, a.y + dy / 2), b]
    : [a, pos(a.x + dx / 2, a.y), pos(a.x + dx / 2, b.y), b]
}
export function linkHandle(o: Item, map: Map<string, Item>) {
  const pts = linkPoints(o, map)
  const a = pts[0], b = pts.at(-1)
  if (o.bend) return pos((a.x + b.x) / 2 + o.bend.x, (a.y + b.y) / 2 + o.bend.y)
  if (pts.length === 3) return pts[1]
  if (pts.length === 2) return pos((a.x + b.x) / 2, (a.y + b.y) / 2)
  const middle = (p: number, q: number, r: number, s: number) =>
    o.route === 'Curve' ? (p + 3 * q + 3 * r + s) / 8 : (q + r) / 2
  return pos(middle(a.x, pts[1].x, pts[2].x, b.x), middle(a.y, pts[1].y, pts[2].y, b.y))
}
export function extent(o: Item, map: Map<string, Item>) {
  if (!o.a) return rotated(o)
  if (o.tracks || o.bend || (o.a.id && o.a.id === o.b.id && map.get(o.a.id)?.fields))
    return bounds(linkPoints(o, map).map((p) => ({ ...p, w: 0, h: 0 })))
  return box(...(ends(o, map) as [Pt, Pt]))
}
export const strokePoint = (o: Item, p: number[]) => pos(o.x + p[0] * o.w, o.y + p[1] * o.h)
export function stroke(points: number[][], opts: Partial<Item> = {}) {
  const b = bounds(points.map(([x, y]) => ({ x, y, w: 0, h: 0 })))
  b.w = Math.max(b.w, 1)
  b.h = Math.max(b.h, 1)
  return make('stroke', b.x, b.y, b.w, b.h, '', {
    color: '#343b51',
    fill: 'none',
    ...opts,
    points: points.map(([x, y, p]) => [(x - b.x) / b.w, (y - b.y) / b.h, p ?? 0.5]),
  })
}
export const shapes = ['rect', 'rounded', 'ellipse', 'triangle', 'diamond', 'polygon']
export const brushes = ['pencil', 'marker', 'highlighter', 'pen']
export const backgrounds = ['Blank', 'Dots', 'Squares', 'Ruled', 'Isometric']
export const types = [
  'UUID',
  'INTEGER',
  'BIGINT',
  'VARCHAR',
  'TEXT',
  'BOOLEAN',
  'DECIMAL',
  'DATE',
  'TIMESTAMP',
  'JSON',
]
export const arrows = [
  ...generalEnds,
  'One to one',
  'One to many',
  'Many to many',
  'Zero or one',
  'Zero or many',
]
export const snapName = (s: string) => s.trim() || 'Untitled'
