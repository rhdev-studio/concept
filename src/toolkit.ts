import { brushes, shapes } from './model.ts'
import { symbolKeys, symbols } from './flowchart.ts'

export const routes = new Map([
  ['straight', 'Straight'],
  ['curve', 'Curve'],
  ['elbow', 'Elbow'],
])
export const tools: Record<string, string[]> = {
  select: ['Select', 'V'],
  hand: ['Pan', 'H'],
  laser: ['Laser pointer', 'Z'],
  pencil: ['Pencil', 'P'],
  marker: ['Marker', ''],
  highlighter: ['Highlighter', ''],
  pen: ['Pen', ''],
  eraser: ['Eraser', 'E'],
  rect: ['Rectangle', 'R'],
  rounded: ['Rounded rectangle', ''],
  ellipse: ['Ellipse', 'O'],
  triangle: ['Triangle', 'Shift+T'],
  diamond: ['Diamond', 'Shift+D'],
  polygon: ['Polygon', 'Shift+P'],
  connector: ['Connector', 'C'],
  ...Object.fromEntries([...routes].map(([id, name]) => [id, [name, '']])),
  text: ['Text', 'T'],
  note: ['Sticky note', 'N'],
  card: ['Add card', 'K'],
  stack: ['Add stack', 'Shift+K'],
  mind: ['Mind map', 'M'],
  entity: ['Database entity', 'D'],
  frame: ['Frame', 'F'],
  image: ['Image', 'I'],
  templates: ['Templates', ''],
  ...Object.fromEntries(symbolKeys.map((id) => [id, [symbols[id].name, '']])),
}
export const groups: Record<string, { title: string; options: string[]; initial: string }> = {
  cursor: { title: 'Cursor tools', options: ['select', 'hand', 'laser'], initial: 'select' },
  drawing: { title: 'Drawing tools', options: brushes, initial: 'pencil' },
  shapes: { title: 'Shapes', options: shapes, initial: 'rect' },
  paths: { title: 'Connector paths', options: [...routes.keys()], initial: 'connector' },
  cards: { title: 'Card mode', options: ['card', 'stack'], initial: 'card' },
  diagram: { title: 'Flowchart', options: symbolKeys, initial: 'flow' },
}
export const rail = [
  ['cursor'],
  ['drawing', 'eraser'],
  ['shapes', 'paths', 'text', 'note', 'cards'],
  ['diagram', 'mind', 'entity', 'frame', 'image'],
  ['templates'],
]
const bindings = new Map(
  Object.entries(tools)
    .filter(([, v]) => v[1])
    .map(([id, v]) => [v[1].toLowerCase(), id]),
)
bindings.set('l', 'connector')
export function toolShortcut(key: string, shift: boolean) {
  return bindings.get((shift ? 'shift+' : '') + key.toLowerCase())
}
export function groupFor(tool: string) {
  return Object.keys(groups).find((slot) => groups[slot].options.includes(tool))
}
export function preferredTool(slot: string, saved: string) {
  const group = groups[slot]
  return group.options.includes(saved) ? saved : group.initial
}
