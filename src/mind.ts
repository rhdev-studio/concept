import type { Item } from './model.ts'

export const layouts = ['Balanced', 'Right tree', 'Left tree', 'Org chart', 'Tree chart', 'Timeline', 'Tree table']
export const topicBoxes = ['Auto', 'Rounded', 'Rectangle', 'Pill', 'Underline', 'Text only'] as const
export type TopicBox = typeof topicBoxes[number]

export function layoutName(value?: string) {
  if (value === 'Left to right') return 'Right tree'
  if (value === 'Right to left') return 'Left tree'
  if (value === 'Top down') return 'Org chart'
  return layouts.includes(value) ? value : 'Balanced'
}

export function naturalTopic(o: Item): Item {
  if (!o.cellSize) return o
  const { cellSize, ...topic } = o
  const { w, h } = cellSize
  return { ...topic, x: o.x + (o.w - w) / 2, y: o.y + (o.h - h) / 2, w, h }
}

export function arrangeOutline(main: Item, children: (o: Item) => Item[], out: Map<string, Item>) {
  let y = main.y + main.h
  function visit(p: Item) {
    for (const item of children(p)) {
      y += p.parent ? 12 : 20
      const node = { ...item, x: p.x + 40, y, side: 1, align: 'left' }
      out.set(node.id, node)
      y += node.h
      visit(node)
    }
  }
  visit(main)
}

export function arrangeTimeline(main: Item, children: (o: Item) => Item[], out: Map<string, Item>) {
  let x = main.x + main.w + 42
  const axis = main.y + main.h / 2
  children(main).forEach((milestone, i) => {
    const side = i % 2 ? 1 : -1
    let edge = x
    let y = axis + side * 46
    function visit(o: Item, left: number) {
      const node = { ...o, side, x: left, y: y - (side < 0 ? o.h : 0), align: o === milestone ? 'center' : 'left' }
      out.set(o.id, node)
      edge = Math.max(edge, left + o.w)
      y += side * (o.h + 14)
      for (const item of children(o)) visit(item, left + 32)
    }
    visit(milestone, x)
    x = edge + 42
  })
}

export function arrangeTable(main: Item, children: (o: Item) => Item[], out: Map<string, Item>) {
  const columns: number[] = []
  const heights = new Map<string, number>()
  const gap = 4
  function measure(o: Item, depth: number) {
    columns[depth] = Math.max(columns[depth] || 0, o.w, 120)
    const list = children(o)
    const sum = list.reduce((n, child) => n + measure(child, depth + 1), 0)
    const h = Math.max(42, o.h, sum + gap * (list.length - 1))
    heights.set(o.id, h)
    return h
  }
  function place(o: Item, depth: number, x: number, y: number, h: number) {
    const w = columns[depth]
    const node = { ...o, x, y, w, h, side: 1, align: 'center', cellSize: { w: o.w, h: o.h } }
    out.set(o.id, node)
    const list = children(o)
    const sum = list.reduce((n, child) => n + heights.get(child.id), 0)
    const extra = list.length ? (h - sum - gap * (list.length - 1)) / list.length : 0
    for (const child of list) {
      const height = heights.get(child.id) + extra
      place(child, depth + 1, x + w + gap, y, height)
      y += height + gap
    }
  }
  const h = measure(main, 0)
  place(main, 0, main.x + (main.w - columns[0]) / 2, main.y + (main.h - h) / 2, h)
}
