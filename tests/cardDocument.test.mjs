import test from 'node:test'
import assert from 'node:assert/strict'
import { card, cardLayout } from '../src/cards.ts'
import { getSchema } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'
import { extensions, readMarkdown, markdown, webAddress, hasMarkdown, slashQuery } from '../src/cardDocument.ts'
const schema = getSchema(extensions)
const valid = (source) => {
  const doc = readMarkdown(source)
  schema.nodeFromJSON(doc).check()
  return doc
}
test('Card descriptions preserve headings, marks, quotes, tasks and tables on a Markdown round trip', () => {
  const source = [
    '## Plan',
    '**Bold** *em* ~~gone~~ [ref](https://example.org) \x60text\x60',
    '> Quote',
    '- [x] Test\n- [ ] Ship',
    '1. One\n2. Two',
    '- A\n- B',
    '---',
    '\x60\x60\x60ts\nlet a = 3\n\x60\x60\x60',
    '| Key | Name |\n| --- | --- |\n| 1 | A |',
  ].join('\n\n')
  const doc = valid(source)
  assert.deepEqual(
    doc.content.map((v) => v.type),
    [
      'heading',
      'paragraph',
      'blockquote',
      'taskList',
      'orderedList',
      'bulletList',
      'horizontalRule',
      'codeBlock',
      'table',
    ],
  )
  const next = valid(markdown.serialize(doc))
  assert.deepEqual(
    next.content.map((v) => v.type),
    doc.content.map((v) => v.type),
  )
  assert.deepEqual(
    next.content[3].content.map((n) => n.attrs.checked),
    [true, false],
  )
  assert.deepEqual(
    next.content[1].content.flatMap((n) => n.marks?.map((v) => v.type) || []),
    ['bold', 'italic', 'strike', 'link', 'code'],
  )
  assert.equal(next.content[8].content.length, 2)
})
test('Blank descriptions, inline and standalone Markdown images produce valid writing surfaces', () => {
  assert.equal(valid('').content[0].type, 'paragraph')
  for (const text of ['![Alt](https://example.org/img)', 'See ![Alt](https://example.org/img)']) {
    const doc = valid(text)
    assert.ok(markdown.serialize(doc).includes('![Alt](https://example.org/img)'))
  }
})
test('Editor detects formatted text and validates web addresses for links and images', () => {
  assert.equal(hasMarkdown('Hello\n\n- [ ] check'), true)
  assert.equal(hasMarkdown('Plain text'), false)
  assert.equal(webAddress('https://example.org/a b'), 'https://example.org/a%20b')
  for (const input of ['javascript:alert(1)', 'data:text/html,hello', 'not a url'])
    assert.equal(webAddress(input), '')
})

test('Slash commands accept paragraph prefixes and ignore links, paths, code, and selections', () => {
  const query = (source, select = false) => {
    const doc = schema.nodeFromJSON(readMarkdown(source))
    const end = TextSelection.atEnd(doc)
    return slashQuery(select ? TextSelection.create(doc, 1, end.from) : end)
  }
  assert.equal(query('/'), '')
  assert.equal(query('/H2'), 'h2')
  assert.equal(query('First\n\n/code block'), 'code block')
  assert.equal(query('/todo', true), undefined)
  for (const text of ['https://example.org/', 'Open /todo', '/src/app', '~~~ts\n/table\n~~~', '- /todo']) {
    assert.equal(query(text), undefined)
  }
})

test('Callouts preserve their kind, formatting and references when reopened', () => {
  const kinds = ['note', 'tip', 'warning', 'danger']
  const source = kinds.map(kind =>
    '> [!' + kind + ']\n> **Review** [@Orders](concept:page/target)\n>\n> - [x] Done\n> - [ ] More'
  ).join('\n\n')
  assert(hasMarkdown(source))
  const document = schema.nodeFromJSON(valid(source))
  assert.equal(document.childCount, 4)
  const saved = markdown.serialize(document.toJSON())
  document.forEach((block, _, i) => {
    assert.equal(block.type.name, 'blockquote')
    assert.equal(block.attrs.callout, kinds[i])
    assert.equal(block.firstChild.firstChild.marks[0].type.name, 'bold')
    assert.equal(block.firstChild.lastChild.type.name, 'canvasReference')
    assert.equal(block.lastChild.type.name, 'taskList')
    assert(saved.includes('> [!' + kinds[i].toUpperCase() + ']\n> **Review**'))
  })
  assert.ok(schema.nodeFromJSON(valid(saved)).eq(document))
})

test('Empty callouts remain editable and ordinary quotes and code stay unchanged', () => {
  for (const source of ['> [!NOTE]', '> [!TIP]\n>', '> [!WARNING]\r\n> ', '> [!DANGER]']) {
    const document = schema.nodeFromJSON(valid(source))
    assert(document.firstChild.attrs.callout)
    assert.equal(document.firstChild.firstChild.type.name, 'paragraph')
    assert.ok(schema.nodeFromJSON(valid(markdown.serialize(document.toJSON()))).eq(document))
  }
  const literal = ['> Just a quote', '> [!MISC]\n> Still quoted', '> A [!TIP]', '[!WARNING]', '~~~md\n> [!DANGER]\n~~~']
  for (const source of literal) {
    const document = schema.nodeFromJSON(valid(source))
    assert(!document.firstChild.attrs.callout)
    assert.ok(schema.nodeFromJSON(valid(markdown.serialize(document.toJSON()))).eq(document))
  }
})

test('Canvas previews show a readable label without editing the stored Markdown', () => {
  const source = '> [!WARNING]\n> **Save** your work.'
  const note = card(0, 0, 'Plan', 'Blue', source)
  assert.equal(cardLayout(note, s => s.length * 7).description.join(' '), 'Warning · Save your work.')
  assert.equal(note.description, source)
})
