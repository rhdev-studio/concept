import type { Item, Page } from './model.ts'

export type Reference = { pageId: string; itemId: string; label: string }
export type ReadingPosition = { caret: number; scroll: number; expanded: boolean }
const pattern = /\[@([^\]\n]*)\]\(concept:([\w.%-]+)\/([\w.%-]+)\)/
const atStart = new RegExp('^' + pattern.source)
const encode = (value: string) => encodeURIComponent(value).replace(/[!'()*~]/g, c => '%' + c.charCodeAt(0).toString(16))
const decode = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
export function referenceText({ pageId, itemId, label }: Reference) {
  const name = label.replace(/\s+/g, ' ').replace(/[&[\]\\|<>*_\x60~]/g, c => '&#' + c.charCodeAt(0) + ';')
  return '[@' + name + '](concept:' + encode(pageId) + '/' + encode(itemId) + ')'
}
function attrs(name: string, page: string, item: string): Reference {
  return {
    label: name.replace(/&#(\d{1,3});/g, (_, code) => String.fromCharCode(+code)),
    pageId: decode(page),
    itemId: decode(item),
  }
}
export function parseReference(source: string) {
  const match = atStart.exec(source)
  if (match) return { raw: match[0], type: 'canvasReference', attrs: attrs(match[1], match[2], match[3]) }
}
export function mapReferences(text: string, transform: (ref: Reference) => string | undefined) {
  if (!text.includes('](concept:')) return text
  return text.replace(new RegExp(pattern.source, 'g'), (raw, name, page, item) =>
    transform(attrs(name, page, item)) ?? raw,
  )
}
export function copyPages(pages: Page[], newId: () => string) {
  const ids = new Map(pages.map(p => [p.id, newId()]))
  return structuredClone(pages).map(page => {
    page.id = ids.get(page.id)
    for (const item of page.items) {
      if (item.kind !== 'card' || !item.description) continue
      item.description = mapReferences(item.description, ref =>
        ids.has(ref.pageId) ? referenceText({ ...ref, pageId: ids.get(ref.pageId) }) : undefined,
      )
    }
    return page
  })
}
export function referenceTitle(item: Item) {
  return item.label.trim().replace(/\s+/g, ' ') || 'Untitled ' + item.kind
}
