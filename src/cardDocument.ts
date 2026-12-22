import { CanvasReference } from './cardReferences.ts'
import { CodeColors } from './codeColors.ts'
import { Extension } from '@tiptap/core'
import type { Selection } from '@tiptap/pm/state'
import { Blockquote } from '@tiptap/extension-blockquote'
import StarterKit from '@tiptap/starter-kit'
import { MarkdownManager } from '@tiptap/markdown'
import { TableKit } from '@tiptap/extension-table'
import { TaskList, TaskItem } from '@tiptap/extension-list'
import Image from '@tiptap/extension-image'

export function webAddress(value: string) {
  try {
    const url = new URL(value.trim())
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  } catch {}
  return ''
}
const WebImage = Image.extend({
  renderHTML({ HTMLAttributes }) {
    const src = webAddress(HTMLAttributes.src)
    if (!src) return ['span', String(HTMLAttributes.alt || 'Image')]
    return [
      'img',
      {
        src,
        alt: HTMLAttributes.alt || '',
        title: HTMLAttributes.title,
        referrerpolicy: 'no-referrer',
        loading: 'lazy',
      },
    ]
  },
})
export function paragraphPrefix(selection: Selection) {
  const { empty, $from } = selection
  if (!empty || $from.depth !== 1 || $from.parent.type.name !== 'paragraph' || $from.parentOffset > 48) return
  return $from.parent.textBetween(0, $from.parentOffset, '', '\ufffc')
}
export function slashQuery(selection: Selection) {
  const prefix = paragraphPrefix(selection)
  if (!prefix?.startsWith('/') || !/^\/[a-z0-9 -]*$/i.test(prefix)) return
  return prefix.slice(1).toLowerCase()
}
const FencedCode = Extension.create({
  name: 'fencedCode',
  priority: 110,
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const selection = editor.state.selection
        const prefix = paragraphPrefix(selection)
        if (!prefix || selection.$from.parentOffset !== selection.$from.parent.content.size) return false
        const marker = /^(?:\x60{3}|~~~)([\w+#.-]*)$/.exec(prefix)
        if (!marker) return false
        return editor
          .chain()
          .deleteRange({ from: selection.$from.start(), to: selection.from })
          .setCodeBlock({ language: marker[1] || null })
          .run()
      },
    }
  },
})
export const callouts = {
  note: { name: 'Note', path: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v5 M12 7.5v.1' },
  tip: { name: 'Tip', path: 'M9 17c0-3-4-3.5-4-8a7 7 0 1 1 14 0c0 4.5-4 5-4 8Z M10 21h4 M12 17v-6' },
  warning: { name: 'Warning', path: 'M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3Z M12 9v4 M12 17v.1' },
  danger: { name: 'Danger', path: 'M8 2h8l6 6v8l-6 6H8l-6-6V8Z M12 7v6 M12 17v.1' },
}
export type CalloutKind = keyof typeof callouts
function calloutKind(value?: string): CalloutKind | null {
  const key = value?.toLowerCase()
  return Object.hasOwn(callouts, key) ? key as CalloutKind : null
}
const marker = /^\[!(\w+)\][ \t]*(?:\n|$)/
const CardQuote = Blockquote.extend({
  addAttributes() {
    return {
      callout: {
        default: null,
        rendered: false,
        parseHTML: element => calloutKind(element.dataset.callout),
      },
    }
  },
  parseHTML() {
    return [{
      tag: 'blockquote',
      contentElement: element => element.querySelector<HTMLElement>(':scope > .callout-content') ?? element,
    }]
  },
  renderHTML({ node }) {
    const kind = calloutKind(node.attrs.callout)
    if (!kind) return ['blockquote', 0]
    const { name, path } = callouts[kind]
    return ['blockquote', { 'data-callout': kind, role: 'note' },
      ['div', { class: 'callout-title', contenteditable: 'false' },
        ['http://www.w3.org/2000/svg svg', {
          viewBox: '0 0 24 24', height: 17, width: 17, 'aria-hidden': 'true', fill: 'none',
          stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        }, ['path', { d: path }]],
        name,
      ],
      ['div', { class: 'callout-content' }, 0],
    ]
  },
  parseMarkdown(token, helpers) {
    const match = marker.exec(token.text ?? '')
    const kind = calloutKind(match?.[1])
    if (!kind) return this.parent(token, helpers)
    const body = readMarkdown(token.text.slice(match[0].length))
    return helpers.createNode('blockquote', { callout: kind }, body.content)
  },
  renderMarkdown(node, helpers, context) {
    const kind = calloutKind(node.attrs?.callout)
    const body = this.parent(node, helpers, context)
    return kind ? '> [!' + kind.toUpperCase() + ']\n' + body : body
  },
  addKeyboardShortcuts() {
    return {
      ...this.parent(),
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection
        if (!empty || $from.depth !== 2 || $from.index(1) || $from.parent.type.name !== 'paragraph' ||
          $from.node(1).type.name !== 'blockquote' || $from.node(1).attrs.callout ||
          $from.parentOffset !== $from.parent.content.size || $from.parentOffset > 16) return false
        const kind = calloutKind(marker.exec($from.parent.textContent)?.[1])
        if (!kind) return false
        return editor.chain().deleteRange({ from: $from.start(), to: $from.pos })
          .updateAttributes('blockquote', { callout: kind }).run()
      },
    }
  },
})
export const extensions = [
  CanvasReference,
  CodeColors,
  FencedCode,
  CardQuote,
  StarterKit.configure({
    blockquote: false,
    link: { openOnClick: false, defaultProtocol: 'https', markdownLinks: true },
    codeBlock: { enableTabIndentation: true, tabSize: 2 },
    trailingNode: false,
    underline: false,
  }),
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit,
  WebImage.configure({ inline: true }),
]
export const hasMarkdown = (text: string) =>
  /^(?:#{1,6} |>\s|[-+*] |\d+[.)] |\x60{3}|~{3}|\|.*\|)|\*\*.+?\*\*|~~.+?~~|\[.+?\]\(.+?\)/m.test(text)

export const markdown = new MarkdownManager({ extensions })
export function readMarkdown(value: string) {
  const document = markdown.parse(value)
  if (!document.content?.length) document.content = [{ type: 'paragraph' }]
  document.content = document.content.map((n) =>
    n.type === 'image' ? { type: 'paragraph', content: [n] } : n,
  )
  return document
}
