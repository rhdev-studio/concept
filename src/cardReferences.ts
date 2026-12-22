import { Node } from '@tiptap/core'
import type { Editor } from '@tiptap/core'
import { isSymbol } from './flowchart.ts'
import { shapes, type Page } from './model.ts'
import { tools } from './toolkit.ts'
import { parseReference, referenceText, referenceTitle, type Reference } from './references.ts'

export type Target = Reference & {
  icon: string
  kind: string
  location: string
  search: string
  name: string
}
export function canvasIndex(pages: Page[], current: string, source: string) {
  const targets: Target[] = []
  const lookup = new Map<string, Map<string, Target>>()
  const types = new Map([['mind', 'Mind map topic'], ['entity', 'Database entity'], ['card', 'Card'], ['frame', 'Frame']])
  for (const page of [...pages.filter(p => p.id === current), ...pages.filter(p => p.id !== current)]) {
    const byId = new Map(page.items.map(o => [o.id, o]))
    const items = new Map<string, Target>()
    lookup.set(page.id, items)
    for (const item of page.items) {
      const icon = item.kind
      const kind = types.get(icon) ?? (isSymbol(icon) ? 'Flowchart' : shapes.includes(icon) ? 'Shape' : '')
      if (!kind) continue
      const parent = byId.get(item.stackId || item.parent || item.frameId)
      const location = [page.name, parent?.label].filter(Boolean).join(' / ')
      const label = referenceTitle(item)
      const name = label.toLowerCase()
      const search = [name, location, kind, tools[icon]?.[0]].join(' ').toLowerCase()
      const target = { pageId: page.id, itemId: item.id, icon, kind, location, label, name, search }
      items.set(item.id, target)
      if (page.id !== current || item.id !== source) targets.push(target)
    }
  }
  function find(query: string) {
    const text = query.trim().toLowerCase()
    if (!text) return targets
    const words = text.split(/\s+/)
    const starts: Target[] = [], contains: Target[] = [], other: Target[] = []
    for (const item of targets) {
      if (item.name.startsWith(text)) starts.push(item)
      else if (item.name.includes(text)) contains.push(item)
      else if (words.every(word => item.search.includes(word))) other.push(item)
    }
    return starts.concat(contains, other)
  }
  return { find, resolve: (pageId: string, itemId: string) => lookup.get(pageId)?.get(itemId) }
}

export function referenceQuery(editor: Editor) {
  const { empty, $from, from } = editor.state.selection
  if (!empty || !$from.parent.inlineContent || editor.isActive('codeBlock') || editor.isActive('code') || editor.isActive('link')) return
  const prefix = $from.parent.textBetween(Math.max(0, $from.parentOffset - 98), $from.parentOffset, '', '\ufffc')
  const match = /(?:^|[\s([{])@([^@\n\ufffc]{0,96})$/.exec(prefix)
  if (!match) return
  return { query: match[1], from: from - match[1].length - 1, to: from }
}

export const CanvasReference = Node.create<{ resolve: ReturnType<typeof canvasIndex>['resolve'] }>({
  name: 'canvasReference',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  addOptions() {
    return { resolve: () => undefined }
  },
  addAttributes() {
    return { pageId: { default: '' }, itemId: { default: '' }, label: { default: '' } }
  },
  parseHTML() {
    return [{
      tag: 'span[data-concept-page][data-concept-item]',
      getAttrs: element => ({
        pageId: element.dataset.conceptPage,
        itemId: element.dataset.conceptItem,
        label: element.dataset.conceptLabel || 'Reference',
      }),
    }]
  },
  renderHTML({ node }) {
    const { pageId, itemId, label } = node.attrs
    const target = this.options.resolve(pageId, itemId)
    const name = target?.label || label
    const title = target ? 'Go to ' + name + ' · ' + target.location : 'Missing reference · ' + name
    return ['span', {
      class: 'canvas-reference' + (target ? '' : ' missing'),
      role: 'link',
      tabindex: '0',
      contenteditable: 'false',
      title,
      'aria-label': title,
      'data-concept-page': pageId,
      'data-concept-item': itemId,
      'data-concept-label': name,
    }, '@' + name]
  },
  renderText({ node }) {
    return '@' + node.attrs.label
  },
  markdownTokenizer: { name: 'canvasReference', level: 'inline', start: '[@', tokenize: parseReference },
  parseMarkdown: (token, helpers) => helpers.createNode('canvasReference', token.attrs),
  renderMarkdown: node => referenceText(node.attrs as Reference),
})
