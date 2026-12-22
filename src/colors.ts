export const paperColors = [
  ['Lemon', '#ffef91'],
  ['Honey', '#ffda80'],
  ['Peach', '#ffb996'],
  ['Rose', '#ffb6ca'],
  ['Lilac', '#d8c1ff'],
  ['Sky', '#abdaff'],
  ['Ice', '#a2edf1'],
  ['Mint', '#a6efd1'],
  ['Lime', '#d6ef9d'],
  ['Ivory', '#fff9e6'],
]
export const shades = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
const colors = {
  Red: 'fef2f2 fee2e2 fecaca fca5a5 f87171 ef4444 dc2626 b91c1c 991b1b 7f1d1d 450a0a',
  Orange: 'fff7ed ffedd5 fed7aa fdba74 fb923c f97316 ea580c c2410c 9a3412 7c2d12 431407',
  Amber: 'fffbeb fef3c7 fde68a fcd34d fbbf24 f59e0b d97706 b45309 92400e 78350f 451a03',
  Green: 'f0fdf4 dcfce7 bbf7d0 86efac 4ade80 22c55e 16a34a 15803d 166534 14532d 052e16',
  Teal: 'f0fdfa ccfbf1 99f6e4 5eead4 2dd4bf 14b8a6 0d9488 0f766e 115e59 134e4a 042f2e',
  Cyan: 'ecfeff cffafe a5f3fc 67e8f9 22d3ee 06b6d4 0891b2 0e7490 155e75 164e63 083344',
  Blue: 'eff6ff dbeafe bfdbfe 93c5fd 60a5fa 3b82f6 2563eb 1d4ed8 1e40af 1e3a8a 172554',
  Violet: 'f5f3ff ede9fe ddd6fe c4b5fd a78bfa 8b5cf6 7c3aed 6d28d9 5b21b6 4c1d95 2e1065',
  Pink: 'fdf2f8 fce7f3 fbcfe8 f9a8d4 f472b6 ec4899 db2777 be185d 9d174d 831843 500724',
  Slate: 'f8fafc f1f5f9 e2e8f0 cbd5e1 94a3b8 64748b 475569 334155 1e293b 0f172a 020617',
}
export const palette = Object.entries(colors).map(([name, values]) => ({
  name,
  tones: values.split(' ').map((code) => '#' + code),
}))
export const colorPairs = palette.map(({ name, tones }) => ({
  name,
  fill: tones[shades.indexOf(100)],
  color: tones[shades.indexOf(400)],
}))
const byTone = new Map(palette.flatMap(({ tones }) => tones.map((value) => [value, tones] as const)))
export function tone(value: string, shade: number) {
  return byTone.get(value.toLowerCase())?.[shades.indexOf(shade)]
}
export function readable(fill: string) {
  if (!/^#[0-9a-f]{6}$/i.test(fill)) return '#202942'
  const [r, g, b] = [1, 3, 5].map((i) => {
    const x = parseInt(fill.slice(i, i + 2), 16) / 255
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  })
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return l < 0.18 ? '#ffffff' : l < 0.29 ? '#000000' : '#202942'
}

export function parseHex(input: string) {
  let value = input.trim().replace(/^#/, '').toLowerCase()
  if (/^[a-f0-9]{3}$/.test(value)) value = [...value].map(c => c + c).join('')
  return /^[a-f0-9]{6}$/.test(value) ? '#' + value : undefined
}

export function toHSV(hex: string, previousHue = 0) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const v = Math.max(r, g, b)
  const d = v - Math.min(r, g, b)
  if (!d) return { h: previousHue, s: 0, v }
  const sector = v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: (sector * 60 + 360) % 360, s: d / v, v }
}

export function fromHSV(h: number, s: number, v: number) {
  const channel = (offset: number) => {
    const k = (offset + h / 60) % 6
    const intensity = v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))
    return Math.round(intensity * 255).toString(16).padStart(2, '0')
  }
  return '#' + channel(5) + channel(3) + channel(1)
}
