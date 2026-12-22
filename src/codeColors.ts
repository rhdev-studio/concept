import { Extension } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { Plugin } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export const languages = {
  js: 'JavaScript',
  ts: 'TypeScript',
  py: 'Python',
  sql: 'SQL',
  json: 'JSON',
  css: 'CSS',
  html: 'HTML',
  sh: 'Shell',
}
const aliases = new Map(
  Object.entries({
    javascript: 'js',
    jsx: 'js',
    typescript: 'ts',
    tsx: 'ts',
    python: 'py',
    postgresql: 'sql',
    postgres: 'sql',
    bash: 'sh',
    shell: 'sh',
    xml: 'html',
  }),
)
const keywords = {
  js: 'as async await break case catch class const continue debugger default delete do else enum export extends finally for from function get if implements import in instanceof interface let new of private protected public return set static super switch this throw try typeof var void while with yield',
  ts: 'abstract any boolean declare infer is keyof never number readonly satisfies string type unknown',
  py: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield',
  sql: 'add all alter and as asc begin bigint boolean by case cast check column constraint count create cross date decimal default delete desc distinct drop else end exists foreign from full group having in index inner insert int integer into is join key left like limit not offset on or order outer primary references returning right select set table text then timestamp union unique update uuid values varchar when where with',
  sh: 'case do done echo elif else esac export fi for function if in local return then until while',
}
const words = Object.fromEntries(
  Object.entries(keywords).map(([key, list]) => [key, new Set(list.split(' '))]),
)
const codeTokens =
  /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\x60(?:\\.|[^\x60\\])*\x60|\b(?:0x[\da-f]+|\d+(?:\.\d+)?)\b|[a-z_$][\w$]*/gi
const scriptTokens = /#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b\d+(?:\.\d+)?\b|[a-z_][\w]*/gi
const sqlTokens = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:""|[^"])*"|\b\d+(?:\.\d+)?\b|[a-z_][\w$]*/gi
const htmlTokens = /<!--[\s\S]*?-->|<\/?[a-z][\w-]*|"[^"]*"|'[^']*'|[\w-]+(?=\s*=)/gi
const cssTokens = /\/\*[\s\S]*?\*\/|"[^"]*"|'[^']*'|#[\da-f]{3,8}\b|[-\w]+(?=\s*:)|\b\d+(?:\.\d+)?(?:%|\w*)/gi
type Token = { from: number; to: number; kind: string }
const cache = new WeakMap<Node, Token[]>()
export function tokens(node: Node) {
  if (cache.has(node)) return cache.get(node)
  const source = node.textContent
  const name = (node.attrs.language || '').toLowerCase()
  const lang = aliases.get(name) || name
  const marks: Token[] = []
  if (!Object.hasOwn(languages, lang)) return marks
  const pattern =
    lang === 'sql'
      ? sqlTokens
      : lang === 'py' || lang === 'sh'
        ? scriptTokens
        : lang === 'html'
          ? htmlTokens
          : lang === 'css'
            ? cssTokens
            : codeTokens
  for (const { 0: text, index: from } of source.matchAll(pattern)) {
    const to = from + text.length
    const word = lang === 'sql' ? text.toLowerCase() : text
    let kind: string
    if (/^(?:\/\*|\/\/|<!--|--)/.test(text) || (text.startsWith('#') && lang !== 'css')) kind = 'comment'
    else if (/^['"\x60]/.test(text)) kind = /^\s*:/.test(source.slice(to)) ? 'property' : 'string'
    else if (/^[\d#]/.test(text) || /^(?:true|false|null|None|True|False|undefined)$/.test(word))
      kind = 'value'
    else if (lang === 'css' || (lang === 'html' && text[0] !== '<')) kind = 'property'
    else if (lang === 'html' || words[lang]?.has(word) || (lang === 'ts' && words.js.has(word)))
      kind = 'keyword'
    else if (source[to] === '(') kind = 'function'
    if (kind) marks.push({ from, to, kind })
  }
  cache.set(node, marks)
  return marks
}

export const CodeColors = Extension.create({
  name: 'codeColors',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        state: {
          init: (_, state) => decorate(state.doc),
          apply: (tr, old) => (tr.docChanged ? decorate(tr.doc) : old),
        },
        props: {
          decorations(state) {
            return this.getState(state)
          },
        },
      }),
    ]
  },
})

function decorate(doc: Node) {
  const spans: Decoration[] = []
  doc.descendants((node, pos) => {
    if (node.type.name !== 'codeBlock') return !node.isTextblock
    for (const { from, to, kind } of tokens(node)) {
      spans.push(Decoration.inline(pos + 1 + from, pos + 1 + to, { class: 'syntax-' + kind }))
    }
    return false
  })
  return DecorationSet.create(doc, spans)
}
