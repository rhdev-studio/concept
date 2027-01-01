// A marker points left. Its shaft continues to the right along the local x axis.
// The offset locates the attachment point within the drawing, independent of rotation.
export type Marker = {
  path: string
  offset: number
  join: number
  fill: 'solid' | 'hollow' | 'none'
  detail?: string
}
function mark(path: string, join = 0, fill: Marker['fill'] = 'none', offset = 0, detail?: string): Marker {
  return {path, join, fill, offset, detail}
}
const ring = (x: number, r = 5) => 'M' + (x-r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + 2*r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + (-2*r) + ' 0Z'
const classic = 'M0 0L12 -6L9 0L12 6Z'
const triangle = 'M0 0L12 -6V6Z'
const narrow = 'M0 0L14 -4V4Z'
const diamond = 'M0 0L8 -5L16 0L8 5Z'
const wide = 'M0 0L10 -4L20 0L10 4Z'
const square = 'M0 -5H10V5H0Z'
const crow = 'M0 -6L11 0L0 6'
const double = 'M0 0L9 -6V6ZM9 0L18 -6V6Z'
export const markers: Record<string, Marker> = {
  None: mark(''),
  Arrow: mark('M10 -5L0 0 10 5'),
  'Slim arrow': mark('M14 -3L0 0 14 3'),
  'Wide arrow': mark('M7 -7L0 0 7 7'),
  Classic: mark(classic, 9, 'solid'),
  'Half arrow': mark('M0 0L12 -6V0Z', 12, 'solid'),

  Triangle: mark(triangle, 12, 'solid'),
  'Slim triangle': mark(narrow, 14, 'solid'),
  'Open triangle': mark(triangle, 12, 'hollow'),
  'Open slim': mark(narrow, 14, 'hollow'),
  'Open classic': mark(classic, 9, 'hollow'),
  'Open half': mark('M0 0L12 -6V0Z', 12, 'hollow'),

  Dot: mark(ring(5), 10, 'solid', 5),
  Diamond: mark(diamond, 16, 'solid', 8),
  'Long diamond': mark(wide, 20, 'solid', 10),
  Square: mark(square, 10, 'solid', 5),
  'Double tip': mark(double, 18, 'solid'),
  'Double open': mark(double, 18, 'hollow'),

  Circle: mark(ring(5), 10, 'hollow', 5),
  'Open diamond': mark(diamond, 16, 'hollow', 8),
  'Open long': mark(wide, 20, 'hollow', 10),
  'Open square': mark(square, 10, 'hollow', 5),
  Target: mark(ring(6,6), 12, 'hollow', 6, 'M2 0H10M6 -4V4'),
  Socket: mark('M0 -6A6 6 0 0 1 0 6', 6),

  Bar: mark('M0 -7V7'),
  Slash: mark('M0 -6L10 6', 5, 'none', 5),
  Cross: mark('M0 -5L10 5M0 5L10 -5', 5, 'none', 5),
  'Single bar': mark('M6 -6V6'),
  'Double bar': mark('M5 -6V6M10 -6V6'),
  Plus: mark('M0 0H10M5 -5V5', 10, 'none', 5),

  Many: mark(crow),
  'One or more': mark(crow + 'M14 -6V6'),
  'Zero or more': mark(ring(17,4), 21, 'hollow', 0, crow + 'M0 0H13'),
  'Zero or one': mark(ring(13,4), 17, 'hollow', 0, 'M0 0H9M4 -6V6'),
  Chevron: mark('M9 -6L0 0 9 6M16 -6L7 0 16 6'),
  'Arrow bar': mark('M10 -5L0 0 10 5M13 -6V6'),
}
export const tipStyles = Object.keys(markers)
export const patterns = ['Solid','Dashed','Dotted']
export const widths = ['0.5','1','1.5','2','3','4','6','8']
export type Dash = boolean | 'dotted'
export const patternName = (dash?: Dash) => dash === 'dotted' ? 'Dotted' : dash ? 'Dashed' : 'Solid'
export const patternValue = (v: string): Dash => v === 'Dotted' ? 'dotted' : v === 'Dashed'
export function strokePattern(dash: Dash, width: number) {
  if (!dash) return undefined
  return dash === 'dotted' ? [0, Math.max(3, width * 2.6)] : [Math.max(7, width * 2.5), Math.max(5, width * 2)]
}
