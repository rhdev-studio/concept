import { tips, type Item } from './model.ts'
import { tipStyles } from './lineStyles.ts'

// Only visual defaults travel between drawings. Never copy endpoints, text or routing coordinates.
export function connectorStyle(o: Item) {
  const [startTip, endTip] = tips(o)
  return {
    color: o.color, sw: o.sw, dash: o.dash ?? false, alpha: o.alpha,
    startTip, endTip, startSize: o.startSize ?? 100, endSize: o.endSize ?? 100,
    corner: o.corner ?? 'Sharp', labelPill: !!o.labelPill,
  }
}
export type ConnectorStyle = ReturnType<typeof connectorStyle>

export function loadConnectorStyle(raw: string): ConnectorStyle | undefined {
  if (!raw) return
  try {
    const s = JSON.parse(raw)
    const range = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max
    if (typeof s.color !== 'string' || !/^(#[0-9a-f]{6}|none)$/i.test(s.color) ||
        !Number.isFinite(s.sw) || s.sw < 0 || !range(s.alpha,0,1) ||
        ![true,false,'dotted'].includes(s.dash) || typeof s.labelPill !== 'boolean' ||
        !['Sharp','Rounded','Curved'].includes(s.corner) ||
        !tipStyles.includes(s.startTip) || !tipStyles.includes(s.endTip) ||
        !range(s.startSize,25,300) || !range(s.endSize,25,300)) return
    return connectorStyle(s)
  } catch {
    return
  }
}
