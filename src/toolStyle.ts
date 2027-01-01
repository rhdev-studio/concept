import { shapes, typefaces, type Item, type Typography } from './model.ts'
import { symbolKeys } from './flowchart.ts'

export const styleTools = new Set([...shapes, ...symbolKeys, 'text', 'note', 'frame', 'entity', 'mind', 'card', 'stack'])
export function toolStyle(o: Item, pageFont: Typography = 'Sans-serif') {
  return {
    ...(o.tone && typeof o.tone === 'string' ? {tone:o.tone} : {}),
    ...(o.customBoardFill === true ? {customBoardFill:true} : {}),
    fill: o.fill, color: o.color, sw: o.sw, radius: o.radius,
    typography: o.typography ?? (o.kind === 'card' || o.kind === 'stack' ? 'Sans-serif' : pageFont), font: o.font, weight: o.weight,
    ink: o.ink, customInk: !!o.customInk,
  }
}
export type ToolStyle = ReturnType<typeof toolStyle>

export function loadToolStyles(raw: string) {
  const result = new Map<string, ToolStyle>()
  if (!raw) return result
  try {
    const data = JSON.parse(raw)
    for (const key of styleTools) {
      const s = data?.[key]
      if (!s || ![s.fill,s.color,s.ink].every(v => typeof v === 'string' && /^(none|#[a-f0-9]{3}|#[a-f0-9]{6})$/i.test(v))) continue
      if (![s.sw,s.radius,s.font,s.weight].every(Number.isFinite) || s.sw < 0 || s.radius < 0 ||
          s.font <= 0 || s.weight <= 0 || !typefaces.includes(s.typography)) continue
      result.set(key, toolStyle(s))
    }
  } catch { /* Ignore unreadable preferences. */ }
  return result
}
