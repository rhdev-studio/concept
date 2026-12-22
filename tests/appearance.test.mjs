import { sticky } from '../src/templates.ts'
import { sheet } from '../src/paper.ts'
import { palette, paperColors } from '../src/colors.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyPage, make, table, page, pageIcon, typefaces } from '../src/model.ts'

const measured = {
  measureText(text) {
    return { width: text.length * (this.font.includes('Shantell Sans') ? 6 : 8) }
  },
}
globalThis.document = { createElement: () => ({ getContext: () => measured }) }
const { vector, width, noteLayout } = await import('../src/render.ts')
const { load, importData } = await import('../src/storage.ts')
delete globalThis.document

test('Automatic tab icons follow page names and custom icons survive rename and duplication', () => {
  const p = page('Brainstorm')
  assert.equal(pageIcon(p), 'brainstorm')
  p.tabIcon = 'star'
  p.name = 'Database ERD'
  const duplicate = copyPage(p)
  assert.equal(pageIcon(duplicate), 'star')
  p.tabIcon = undefined
  assert.equal(pageIcon(p), 'entity')
  assert.equal(pageIcon(duplicate), 'star')
  assert.equal(pageIcon(page('constructor')), 'file')
})

test('Page typography and individual label styles survive JSON and SVG export', () => {
  const p = page('Notes', [make('text', 0, 0, 140, 40, 'Notes'), make('text', 0, 50, 140, 40, 'Text')])
  assert.deepEqual(typefaces, ['Sans-serif', 'Serif', 'Slab', 'Handwriting', 'Mono'])
  assert.match(vector(p), /<text [^>]*font-family="[^"]*sans-serif"/)
  p.typography = 'Slab'
  p.items[1].typography = 'Handwriting'
  const svg = vector(JSON.parse(JSON.stringify(p)))
  assert.match(svg, /<text [^>]*Roboto Slab[^>]*>Notes<\/text>/)
  assert.match(svg, /<text [^>]*Shantell Sans[^>]*>Text<\/text>/)
  p.items[1].typography = 'Mono'
  assert.match(vector(JSON.parse(JSON.stringify(p))), /JetBrains Mono/)
  p.typography = 'Serif'
  assert.match(vector(p), /<text [^>]*Georgia[^>]*>Notes<\/text>/)
  assert.notEqual(width('Title', 16, 400, 'Slab'), width('Title', 16, 400, 'Handwriting'))
})

test('Imported templates preserve valid appearance and reject unsupported style and icon names', async () => {
  const p = page('Test', [make('note', 0, 0, 100, 100, 'A')])
  p.tabIcon = 'layers'
  p.iconColor = '#06b6d4'
  p.typography = 'Serif'
  p.items[0].typography = 'Slab'
  const read = () =>
    importData(
      new Blob([
        JSON.stringify({
          format: 'concept-library',
          version: 1,
          docs: [],
          folders: [],
          templates: [{ name: 'Test', pages: [p] }],
        }),
      ]),
    )
  assert.deepEqual((await read()).templates[0].pages[0], p)
  p.iconColor = 'invalid'
  await assert.rejects(read)
  delete p.iconColor
  p.tabIcon = 'toString'
  await assert.rejects(read)
  delete p.tabIcon
  p.typography = 'unrecognized'
  await assert.rejects(read)
  delete p.typography
  p.items[0].typography = 'other'
  await assert.rejects(read)
})

test('Entity header and body use fill shades independently of the stroke in exports', () => {
  const users = table('users', 0, 0)
  users.fill = '#cffafe'
  users.color = '#7f1d1d'
  const p = page('ERD', [users])
  const svg = vector(p)
  assert.match(svg, /fill="#ecfeff" stroke="#7f1d1d"/)
  assert.match(svg, /fill="#a5f3fc"/)
  users.fill = '#22d3ee'
  assert.match(vector(p), /fill="#22d3ee"/)
  users.fill = '#164e63'
  assert.match(vector(p), /fill="#164e63"/)
  users.color = 'none'
  assert.doesNotMatch(vector(p), /none20/)
})

test('All eleven shades in each swatch column produce distinct entity fills', () => {
  const entity = table('Table', 0, 0)
  const p = page('Page', [entity])
  for (const hue of palette) {
    const output = new Set(
      hue.tones.map((value) => {
        entity.fill = value
        return [...vector(p).matchAll(/<path [^>]*fill="([^"]+)"/g)]
          .slice(0, 2)
          .map((m) => m[1])
          .join('/')
      }),
    )
    assert.equal(output.size, 11, hue.name)
  }
})

test('Colored notes share the SVG paper effects while keeping separate fills and selectable text', () => {
  const lemon = sticky(20, 20, 'A & B')
  const rose = sticky(260, 20, 'Review', 4)
  assert.equal(lemon.fill, paperColors[0][1])
  assert.equal(rose.fill, paperColors[3][1])
  const result = vector(page('Notes', [lemon, rose]))
  assert.equal(result.match(/id="paper-tone"/g)?.length, 1)
  assert.equal(result.match(/url\(#paper-curl\)/g)?.length, 2)
  assert.equal(result.match(/url\(#paper-shadow\)/g)?.length, 2)
  assert.ok(result.includes(sheet(lemon).fold))
  assert.ok(result.includes(lemon.fill) && result.includes(rose.fill))
  assert.match(result, />A &amp; B<\/text>/)
  assert.doesNotMatch(result, /NaN|undefined/)
  const plain = vector(page('Notes', [{ ...lemon, fill: 'none' }]))
  assert.doesNotMatch(plain, /paper-shadow|paper-tone|paper-curl/)
})

test('Sticky notes wrap long unbroken text, keep explicit blank lines, and grow to fit', () => {
  const note = sticky(0, 0, '')
  const word = 'inventory'.repeat(20)
  const layout = noteLayout(note, 'Checkout\n\n' + word, 'Sans-serif')
  assert.deepEqual(layout.lines.slice(0, 2), ['Checkout', ''])
  assert.equal(layout.lines.slice(2).join(''), word)
  assert.ok(layout.lines.every((line) => line.length * 8 <= layout.available))
  assert.ok(layout.h > note.h)
  assert.equal(noteLayout(note, 'Short', 'Sans-serif').h, note.h)
})

test('A table starts without a glyph and preset icons survive JSON and SVG export', async () => {
  const { icons, tableIcons } = await import('../src/render.ts')
  const users = table('users', 20, 20)
  const p = page('Schema', [users])
  const blank = vector(p)
  assert.ok(!blank.includes(icons.table))
  for (const name of Object.keys(tableIcons)) {
    users.icon = name
    assert.ok(vector(JSON.parse(JSON.stringify(p))).includes(icons[name]))
  }
  users.icon = undefined
  assert.equal(vector(p), blank)
})

test('The welcome chooser is limited to new workspaces and never seeds a sample', async t => {
  const original = globalThis.indexedDB
  t.after(() => {
    if (original) globalThis.indexedDB = original
    else delete globalThis.indexedDB
  })
  let docs = [], meta
  const request = result => {
    const req = { result }
    queueMicrotask(() => req.onsuccess())
    return req
  }
  globalThis.indexedDB = {
    open: () => request({
      transaction(names, mode) {
        assert.equal(mode, 'readonly')
        return {
          objectStore: name => name === 'documents' ? { getAll: () => request(docs) } : { get: () => request(meta) },
        }
      },
    }),
  }
  assert.equal(await load(), null)
  docs = [{ id: 'draft', name: 'Untitled document', pages: [page('Page 1')] }]
  assert.deepEqual(await load(), { docs, folders: [], templates: [] })
  docs[0].trash = true
  assert.deepEqual((await load()).docs, docs)
  docs = []
  meta = { folders: ['Work'], templates: [] }
  assert.deepEqual(await load(), { docs, ...meta })
})
