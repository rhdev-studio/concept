import { type Typography, type Page } from './model.ts'
import { mapReferences, referenceTitle } from './references.ts'
import { type Item, type Pt, make, center, inside, turn, pos, rotated, intersects, expand } from './model.ts'

export const cardColors = [
  {
    name: 'Slate',
    stackLight: '#e2e7ef',
    stackDark: '#272c36',
    light: '#f8fafc',
    dark: '#353c49',
    accent: '#64748b',
    bright: '#b0bdcf',
  },
  {
    name: 'Blue',
    stackLight: '#d4e4fc',
    stackDark: '#1c2d49',
    light: '#edf4ff',
    dark: '#273c5c',
    accent: '#3569d6',
    bright: '#85b6ff',
  },
  {
    name: 'Violet',
    stackLight: '#e2daf9',
    stackDark: '#302648',
    light: '#f3efff',
    dark: '#3e335d',
    accent: '#7952cd',
    bright: '#c2a5ff',
  },
  {
    name: 'Cyan',
    stackLight: '#c9eef1',
    stackDark: '#17343c',
    light: '#e3f9fa',
    dark: '#1e414b',
    accent: '#088392',
    bright: '#71d8e4',
  },
  {
    name: 'Green',
    stackLight: '#ccecdc',
    stackDark: '#18372d',
    light: '#e7f8ef',
    dark: '#214539',
    accent: '#118456',
    bright: '#74d8ac',
  },
  {
    name: 'Amber',
    stackLight: '#f6e8bd',
    stackDark: '#3b301c',
    light: '#fff6db',
    dark: '#493e27',
    accent: '#b5790c',
    bright: '#f3c660',
  },
  {
    name: 'Rose',
    stackLight: '#f8d6e0',
    stackDark: '#412432',
    light: '#ffeff3',
    dark: '#532f40',
    accent: '#cd456d',
    bright: '#ffa1ba',
  },
  {
    name: 'Orange',
    stackLight: '#f9dfcb',
    stackDark: '#40281e',
    light: '#fff0e5',
    dark: '#503628',
    accent: '#c55b21',
    bright: '#ffae78',
  },
]
export const isBoardItem = (o: Item) => o?.kind === 'card' || o?.kind === 'stack'
export const cardWidth = 240,
  stackWidth = 264,
  stackHeader = 46,
  stackFoot = 48,
  stackGap = 8
export const card = (
  x: number,
  y: number,
  label = 'Untitled card',
  tone = 'Blue',
  description = '',
  labels: string[] = [],
) =>
  make('card', x, y, cardWidth, 54, label, {
    tone,
    description,
    labels,
    sw: 0,
    radius: 8,
    align: 'left',
    weight: 650,
    font: 15,
  })
export const stack = (x: number, y: number, label = 'New stack') =>
  make('stack', x, y, stackWidth, stackHeader + stackFoot, label, {
    sw: 0,
    radius: 12,
    align: 'left',
    weight: 650,
    font: 15,
  })
export function cardTone(o: Item, owner?: Item) {
  const name = owner?.tone && !o.customCardTone ? owner.tone : o.tone
  return cardColors.find((t) => t.name === name) ?? cardColors[o.kind === 'stack' ? 0 : 1]
}
export const parseLabels = (text: string) => [
  ...new Set(
    text
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
  ),
]
export function labelTone(s: string) {
  let h = 0
  for (const c of s.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return cardColors[h % cardColors.length]
}
type Measure = (s: string, size: number, weight: number, family?: Typography) => number
function preview(value: string, limit: number, n: number, size: number, weight: number, measure: Measure) {
  const lines: string[] = []
  let rest = value.trim().slice(0, 1024).replace(/\s+/g, ' ')
  const fits = (s: string) => measure(s, size, weight) <= limit
  while (rest && lines.length < n) {
    if (fits(rest)) {
      lines.push(rest)
      break
    }
    const chars = Array.from(rest)
    const last = lines.length === n - 1
    let lo = 0,
      hi = chars.length
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2)
      if (fits(chars.slice(0, mid).join('') + (last ? '…' : ''))) lo = mid
      else hi = mid - 1
    }
    const space = chars.lastIndexOf(' ', lo)
    const end = !last && space > 0 ? space : Math.max(1, lo)
    lines.push(chars.slice(0, end).join('').trimEnd() + (last ? '…' : ''))
    rest = chars.slice(end).join('').trimStart()
  }
  return lines
}
const layouts = new WeakMap<Item, { measure: Measure; layout: ReturnType<typeof measureCard> }>()
export function cardLayout(o: Item, measure: Measure) {
  const cached = layouts.get(o)
  if (cached?.measure === measure) return cached.layout
  const layout = measureCard(o, measure)
  layouts.set(o, { measure, layout })
  return layout
}
const previewLabel = Symbol()
type PreviewCard = Item & { [previewLabel]?: string }
const itemMaps = new WeakMap<Item[], Map<string, Item>>()
export function updatePreviews(items: Item[], current: string, pages: Page[]) {
  let sources: Map<string, Item[]>
  let updated: Item[]
  items.forEach((item: PreviewCard, index) => {
    if (item.kind !== 'card') return
    const text = item.description?.slice(0, 2048) || ''
    const display = !item.description?.includes('](concept:') ? undefined : mapReferences(text, ref => {
      if (!sources) {
        sources = new Map(pages.map(page => [page.id, page.items]))
        sources.set(current, items)
      }
      const list = sources.get(ref.pageId)
      if (!list) return '@' + ref.label
      let map = itemMaps.get(list)
      if (!map) {
        map = new Map(list.map(o => [o.id, o]))
        itemMaps.set(list, map)
      }
      const target = map.get(ref.itemId)
      return '@' + (target ? referenceTitle(target) : ref.label)
    })
    if (display === item[previewLabel]) return
    updated ??= items.slice()
    const next: PreviewCard = { ...item, [previewLabel]: display }
    updated[index] = next
  })
  return updated ?? items
}
function excerpt(text: string) {
  return text
    .slice(0, 2048)
    .replace(/^ {0,3}>[ \t]*\[!(note|tip|warning|danger)\][ \t]*\r?$/gim,
      (_, kind: string) => kind[0].toUpperCase() + kind.slice(1).toLowerCase() + ' ·')
    .replace(/^[ \t]*(?:\x60{3,}.*|~{3,}.*|(?:[-*_][ \t]*){3,}|\|?[ \t:|-]{3,}\|?)$/gm, ' ')
    .replace(/^[ \t]*(?:#{1,6}\s+|>+\s*|(?:[-*+]|\d+[.)])\s+(?:\[[xX ]\]\s+)?)/gm, '')
    .replace(/!\[\]\([^)]+\)/g, 'Image')
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/^\s*\|(.+)\|\s*$/gm, (_, row: string) => row.replaceAll('|', ' '))
    .replace(/(\*{1,3}|__|~~|\x60+)(\S[^\n]*?)\1/g, '$2')
    .replace(/(^|\s)_([^\n]+?)_(?=\s|$)/g, '$1$2')
    .replace(/\\([\\*#_!\x60~>[\]])/g, '$1')
}
export function linkedPreview(o: PreviewCard) {
  return o[previewLabel] === undefined ? undefined : excerpt(o[previewLabel]).trim()
}
function measureCard(o: PreviewCard, metric: Measure) {
  const measure: Measure = (s, size, weight) => metric(s, size, weight, o.typography)
  const spacing = Math.ceil(o.font * 4 / 3)
  const description = preview(linkedPreview(o) ?? excerpt(o.description ?? ''), 207, 3, 13, 400, measure)
  const title = preview(o.label || 'Untitled card', description.length ? 185 : 207, 2, o.font, o.weight, measure)
  const labels = o.labels || []
  const chips: { label: string; x: number; w: number; tone: (typeof cardColors)[number] }[] = []
  let x = 18
  for (const label of labels) {
    const text = preview(label, 138, 1, 11, 600, measure)[0] || ''
    const w = Math.ceil(measure(text, 11, 600)) + 24
    if (x + w > 226 - (chips.length < labels.length - 1 ? 40 : 0)) break
    chips.push({ label: text, x, w, tone: labelTone(label) })
    x += w + 5
  }
  const more = labels.length - chips.length
  const descY = 15 + title.length * spacing + 5
  const chipY = descY + (description.length ? description.length * 18 : -5) + 11
  const h = labels.length ? chipY + 20 + 14 : Math.max(54, chipY + 4)
  return { spacing, title, description, chips, more, x, descY, chipY, h }
}
export const stackCards = (items: Item[], id: string) =>
  items.filter((o) => o.kind === 'card' && o.stackId === id).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
export function stackAction(o: Item, p: Pt) {
  if (o.kind !== 'stack' || o.lock) return
  const q = turn(p, center(o), -o.r)
  if (!inside(q, o)) return
  if (q.y < o.y + stackHeader && q.x < o.x + 38) return 'fold'
  if (!o.fold && q.y >= o.y + o.h - stackFoot) return 'add'
}
export function stackDrop(items: Item[], p: Pt, exclude?: string) {
  let target: Item
  for (let i = items.length - 1; i >= 0; i--) {
    const o = items[i]
    if (o.kind === 'stack' && !o.lock && inside(turn(p, center(o), -o.r), o)) {
      target = o
      break
    }
  }
  if (!target) return
  const cards = stackCards(items, target.id).filter((o) => o.id !== exclude)
  const y = turn(p, center(target), -target.r).y
  const before = target.fold ? undefined : cards.find((o) => turn(center(o), center(target), -target.r).y > y)
  const index = before ? cards.indexOf(before) : cards.length
  const line = before
    ? turn(center(before), center(target), -target.r).y - before.h / 2 - 4
    : target.y + target.h - (target.fold ? 4 : stackFoot - 4)
  return { target, index, line }
}
export function detachPosition(items: Item[], o: Item, owner: Item) {
  const base = rotated(owner)
  const obstacles = items
    .filter((t) => t.id !== o.id && !t.stackId && !t.a && t.kind !== 'frame')
    .map((t) => expand(rotated(t), 8))
  const choices = [
    { ...o, x: base.x + base.w + 24, r: 0 },
    { ...o, x: base.x - o.w - 24, r: 0 },
    { ...o, x: base.x + 12, y: base.y + base.h + 24, r: 0 },
  ]
  const free = choices.find((c) => !obstacles.some((b) => intersects(b, c)))
  if (free) return free
  const below = choices[2]
  for (const b of obstacles.sort((a, b) => a.y - b.y)) if (intersects(b, below)) below.y = b.y + b.h + 16
  return below
}
export function placeCard(items: Item[], id: string, target?: Item, index = Infinity) {
  const source = items.find((o) => o.id === id)
  if (!source || source.kind !== 'card' || source.lock || target?.lock) return items
  const ranks = new Map<string, number>()
  if (target) {
    const list = stackCards(items, target.id).filter((o) => o !== source)
    list.splice(Math.max(0, index), 0, source)
    list.forEach((o, i) => ranks.set(o.id, i))
  }
  return items.map((o) => {
    if (o === source)
      return {
        ...o,
        stackId: target?.id,
        customCardTone: o.stackId === target?.id ? o.customCardTone : undefined,
        rank: ranks.get(id),
        frameId: undefined,
        group: undefined,
      }
    if (o === target && o.fold) return { ...o, fold: false }
    if (ranks.has(o.id) && ranks.get(o.id) !== o.rank) return { ...o, rank: ranks.get(o.id) }
    return o
  })
}
export function arrangeCards(items: Item[], measure: Measure) {
  if (!items.some(isBoardItem)) return items
  const stacks = new Map<string, Item[]>()
  const changes = new Map<string, Item>()
  const update = (o: Item, data: Partial<Item>) => {
    if (Object.keys(data).some((k) => o[k] !== data[k])) changes.set(o.id, { ...o, ...data })
  }
  for (const o of items) if (o.kind === 'stack') stacks.set(o.id, [])
  for (const o of items)
    if (o.kind === 'card') {
      const h = cardLayout(o, measure).h
      const group = stacks.get(o.stackId)
      if (group) group.push({ ...o, h })
      else update(o, { h, w: cardWidth, stackId: undefined, rank: undefined })
    }
  const originals = new Map(items.map((o) => [o.id, o]))
  for (const [id, list] of stacks) {
    const s = originals.get(id)
    list.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    const full =
      stackHeader + stackFoot + list.reduce((v, o) => v + o.h + stackGap, 0) - (list.length ? stackGap : 0)
    const size = { w: stackWidth, h: s.fold ? stackHeader : full, count: list.length }
    const pivot = center({ ...s, ...size })
    update(s, size)
    let y = s.y + stackHeader
    list.forEach((o, rank) => {
      const c = turn(pos(pivot.x, y + o.h / 2), pivot, s.r)
      update(originals.get(o.id), {
        x: c.x - cardWidth / 2,
        y: c.y - o.h / 2,
        w: cardWidth,
        h: o.h,
        r: s.r,
        rank,
        frameId: null,
      })
      y += o.h + stackGap
    })
  }
  return changes.size ? items.map((o) => changes.get(o.id) ?? o) : items
}
