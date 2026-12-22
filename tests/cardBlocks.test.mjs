import test from 'node:test'
import assert from 'node:assert/strict'
import { getSchema } from '@tiptap/core'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { history, undo, redo } from '@tiptap/pm/history'
import { extensions, markdown, readMarkdown } from '../src/cardDocument.ts'
import { dropTarget, moveBlock, afterBlock, unwrapCallout } from '../src/cardBlocks.ts'
import { tokens } from '../src/codeColors.ts'

const schema = getSchema(extensions)
const read = (value) => schema.nodeFromJSON(readMarkdown(value))
const doc = read(
  '## Delivery\n\n- [x] Ready\n- [ ] Next\n\n~~~ts\nconst name = "order"\n~~~\n\n| Item | Price |\n|---|---|\n|Box|2|\n\nLast',
)

test('Reordering preserves nested content and the selection, undo and redo each take one step', () => {
  let state = EditorState.create({ doc, selection: TextSelection.create(doc, 6, 2), plugins: [history()] })
  const run = (tr) => {
    state = state.apply(tr)
  }
  run(moveBlock(state, 0, 4))
  state.doc.check()
  assert.equal(state.doc.lastChild, doc.firstChild)
  assert.equal(state.selection.anchor - state.selection.head, 4)
  assert.equal(state.doc.textBetween(state.selection.from, state.selection.to), 'eliv')
  assert.ok(undo(state, run))
  assert.ok(doc.eq(state.doc))
  assert.ok(redo(state, run))
  assert.equal(state.doc.lastChild.type.name, 'heading')
  run(moveBlock(state, 2, 0))
  assert.equal(state.doc.firstChild.type.name, 'table')
  assert.equal(state.doc.child(1).firstChild.attrs.checked, true)
  const saved = read(markdown.serialize(state.doc.toJSON()))
  saved.check()
  assert.ok(saved.eq(state.doc))
  assert.ok(undo(state, run))
  assert.equal(state.doc.firstChild.type.name, 'taskList')
})
test('Dropping on the current block and moving past a boundary do not write to history', () => {
  const state = EditorState.create({ doc })
  for (const pair of [
    [0, -1],
    [2, 2],
    [4, 5],
    [7, 0],
  ])
    assert.equal(moveBlock(state, ...pair), undefined)
  const rects = [
    { top: 40, bottom: 62 },
    { top: 72, bottom: 232 },
    { top: 240, bottom: 260 },
  ]
  assert.deepEqual(dropTarget(rects, 0, 400), { to: 2, line: 264 })
  assert.deepEqual(dropTarget(rects, 2, 60), { to: 1, line: 67 })
  assert.deepEqual(dropTarget(rects, 2, 35), { to: 0, line: 36 })
  for (const y of [80, 165, 220]) assert.equal(dropTarget(rects, 1, y).to, 1)
})
test('Syntax highlighting keeps fence language and code unchanged and leaves other languages alone', () => {
  for (const [lang, src, kinds] of [
    ['ts', 'const name = "order"', ['keyword', 'string']],
    ['sql', 'SELECT * FROM cart WHERE id = 4 -- item', ['keyword', 'keyword', 'keyword', 'value', 'comment']],
    ['python', 'def run(): # hi', ['keyword', 'function', 'comment']],
    ['json', '{"active":true}', ['property', 'value']],
    ['html', '<b>OK</b>', ['keyword', 'keyword']],
    ['css', 'p { color: #abc }', ['property', 'value']],
    ['sh', 'echo "abc"', ['keyword', 'string']],
    ['other', '1 = 1', []],
  ]) {
    const node = read('~~~' + lang + '\n' + src + '\n~~~').firstChild
    assert.deepEqual(
      tokens(node).map((x) => x.kind),
      kinds,
    )
    assert.equal(node.textContent, src)
    assert.equal(node.attrs.language, lang)
    assert.ok(tokens(node).every(({ from, to }) => from >= 0 && to <= src.length && to > from))
  }
})

test('Exit table reaches the next paragraph and inserts one only when needed', () => {
  const table = '| Item | Price |\n|---|---|\n|Box|2|'
  for (const suffix of ['', '\n\nFollow-up', '\n\n## Heading']) {
    const document = read(table + suffix)
    const state = EditorState.create({ doc: document })
    const updated = state.apply(afterBlock(state, 'table'))
    assert.equal(updated.selection.$from.parent.type.name, 'paragraph')
    assert.equal(updated.doc.childCount, suffix.includes('#') ? 3 : 2)
    assert.equal(updated.doc.firstChild, document.firstChild)
    assert.equal(afterBlock(updated, 'table'), undefined)
    assert.equal(updated.doc.textContent, document.textContent)
    updated.doc.check()
  }
})

test('Exiting, moving and unwrapping a multi-block callout keeps its body and supports undo', () => {
  const document = read('> [!WARNING]\n> **Save** first.\n>\n> - One\n> - Two\n\nContinue')
  let state = EditorState.create({ doc: document, plugins: [history()] })
  const apply = tr => { state = state.apply(tr) }
  const exit = state.apply(afterBlock(state, 'blockquote'))
  assert.equal(exit.selection.$from.parent.textContent, 'Continue')
  assert.equal(exit.doc.childCount, 2)
  assert.equal(unwrapCallout(exit), undefined)
  apply(moveBlock(state, 0, 1))
  assert.equal(state.doc.lastChild.attrs.callout, 'warning')
  const next = state.apply(afterBlock(state, 'blockquote'))
  assert.equal(next.doc.childCount, 3)
  assert.equal(next.selection.$from.depth, 1)
  apply(unwrapCallout(state))
  state.doc.check()
  assert.equal(state.doc.childCount, 3)
  assert.equal(state.doc.child(1).firstChild.marks[0].type.name, 'bold')
  assert.equal(state.doc.child(2).type.name, 'bulletList')
  assert.ok(undo(state, apply))
  assert.ok(state.doc.lastChild.eq(document.firstChild))
  assert.ok(redo(state, apply))
  assert.ok(read(markdown.serialize(state.doc.toJSON())).eq(state.doc))
})
