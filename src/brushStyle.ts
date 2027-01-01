import { brushes, type Item } from './model.ts'

export type BrushStyle = Required<Pick<Item,'color' | 'sw' | 'alpha' | 'smooth' | 'pressure'>>
export const brushKeys = ['color','sw','alpha','smooth','pressure'] as const

export function brushSettings(base: BrushStyle, patch: Partial<BrushStyle>): BrushStyle {
  const valid = (v: number | undefined, min: number, max: number, fallback: number) =>
    typeof v === 'number' && v >= min && v <= max ? v : fallback
  return {
    color: typeof patch.color === 'string' && /^#[a-f0-9]{6}$/i.test(patch.color) ? patch.color : base.color,
    sw: valid(patch.sw,1,56,base.sw),
    alpha: valid(patch.alpha,.05,1,base.alpha),
    smooth: valid(patch.smooth,0,1,base.smooth),
    pressure: typeof patch.pressure === 'boolean' ? patch.pressure : base.pressure,
  }
}

export function loadBrushes(read?: (name:string) => string): Record<string,BrushStyle> {
  const result: Record<string,BrushStyle> = {
    pen: { sw: 1, color: '#293550', alpha: 1, smooth: 0.45, pressure: true },
    pencil: { sw: 1, color: '#434857', alpha: 0.84, smooth: 0.2, pressure: true },
    marker: { sw: 1, color: '#4474dd', alpha: 0.88, smooth: 0.55, pressure: true },
    highlighter: { sw: 1, color: '#ffd21b', alpha: 0.42, smooth: 0.32, pressure: false },
  }
  if (read) for (const name of brushes) {
    const raw = read(name)
    if (!raw) continue
    try { result[name] = brushSettings(result[name], JSON.parse(raw)) }
    catch { /* Keep defaults for this brush if its preference was corrupted. */ }
  }
  return result
}

export const brushStops = [3, 7, 14, 24]
export function snapBrushWidth(width: number) {
  if (width > 24) return width
  return brushStops.find(stop => Math.abs(stop - width) <= 1) ?? width
}
