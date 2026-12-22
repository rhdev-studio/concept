import type { Item } from './model.ts'
import { tone } from './colors.ts'

export const symbols = {
  terminator: { name: 'Terminator', label: 'Start', w: 154, h: 60, fill: '#ccfbf1' },
  process: { name: 'Process', label: 'Process', w: 166, h: 76, fill: '#dbeafe' },
  decision: { name: 'Decision', label: 'Decision?', w: 176, h: 118, fill: '#fef3c7' },
  dataIO: { name: 'Input / output', label: 'Input / output', w: 188, h: 76, fill: '#cffafe' },
  documentShape: { name: 'Document', label: 'Document', w: 166, h: 96, fill: '#f1f5f9' },
  database: { name: 'Database', label: 'Database', w: 146, h: 114, fill: '#ede9fe' },
  subprocess: { name: 'Predefined process', label: 'Subprocess', w: 182, h: 76, fill: '#dbeafe' },
  junction: { name: 'On-page connector', label: 'A', w: 52, h: 52, fill: '#f1f5f9' },
}
export type SymbolKind = keyof typeof symbols
export const symbolKeys = Object.keys(symbols) as SymbolKind[]
export const isSymbol = (kind: string): kind is SymbolKind => Object.hasOwn(symbols, kind)
export function symbolStyle(kind: SymbolKind): Partial<Item> {
  const { fill } = symbols[kind]
  return { fill, color: tone(fill, 900), weight: 600, font: 15 }
}
export function symbolOutline(kind: SymbolKind, w: number, h: number) {
  const r = Math.min(w, h) / 2
  switch (kind) {
    case 'terminator':
      return `M${r} 0 H${w - r} A${r} ${r} 0 0 1 ${w} ${r} V${h - r} A${r} ${r} 0 0 1 ${w - r} ${h} H${r} A${r} ${r} 0 0 1 0 ${h - r} V${r} A${r} ${r} 0 0 1 ${r} 0Z`
    case 'process':
    case 'subprocess':
      return `M0 0H${w}V${h}H0Z`
    case 'decision':
      return `M${w / 2} 0 L${w} ${h / 2} ${w / 2} ${h} 0 ${h / 2}Z`
    case 'dataIO':
      return `M${0.18 * w} 0H${w}L${0.82 * w} ${h}H0Z`
    case 'documentShape':
      return `M0 0H${w}V${h * 0.9}C${w * 0.66} ${h * 0.6} ${w * 0.34} ${h * 1.2} 0 ${h * 0.9}Z`
    case 'database':
      return `M0 ${h * 0.14} A${w / 2} ${h * 0.14} 0 0 1 ${w} ${h * 0.14} V${h * 0.86} A${w / 2} ${h * 0.14} 0 0 1 0 ${h * 0.86}Z`
    case 'junction':
      return `M0 ${h / 2}a${w / 2} ${h / 2} 0 1 0 ${w} 0a${w / 2} ${h / 2} 0 1 0 ${-w} 0Z`
  }
}
export function symbolDetails(kind: SymbolKind, w: number, h: number) {
  if (kind === 'database') return `M0 ${h * 0.14} A${w / 2} ${h * 0.14} 0 0 0 ${w} ${h * 0.14}`
  if (kind === 'subprocess') return `M${w * 0.11} 0V${h} M${w * 0.89} 0V${h}`
  return ''
}
export function symbolText(kind: SymbolKind, w: number, h: number) {
  const inset =
    { decision: 0.215, dataIO: 0.16, subprocess: 0.15, terminator: 0.12, junction: 0.17 }[kind] ?? 0.07
  const y = kind === 'documentShape' ? 0.42 : kind === 'database' ? 0.57 : 0.5
  return { pad: w * inset, mid: h * y }
}
