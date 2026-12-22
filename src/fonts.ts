import slab from './fonts/roboto-slab-latin-wght-normal.woff2?inline'
import handwriting from './fonts/shantell-sans-latin-wght-normal.woff2?inline'
import mono from './fonts/jetbrains-mono-latin-wght-normal.woff2?inline'
import type { Page } from './model'

const faces = [
  { type: 'Slab', name: 'Roboto Slab', weight: '100 900', url: slab },
  { type: 'Handwriting', name: 'Shantell Sans', weight: '300 800', url: handwriting },
  { type: 'Mono', name: 'JetBrains Mono', weight: '100 800', url: mono },
] as const

export async function loadFonts() {
  await Promise.all(
    faces.map(async ({ name, weight, url }) => {
      const face = new FontFace(name, 'url(' + url + ')', { weight })
      document.fonts.add(await face.load())
    }),
  )
}

export function embeddedFonts(page: Page) {
  const used = new Set(page.items.map((o) => o.typography ?? page.typography))
  const css = faces
    .filter((f) => used.has(f.type))
    .map(
      (f) => `@font-face{font-family:"${f.name}";font-weight:${f.weight};src:url(${f.url}) format("woff2")}`,
    )
    .join('')
  return css ? '<style>' + css + '</style>' : ''
}
