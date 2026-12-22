import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gridDivisions, paperColor, background } from '../src/grid.ts'
import { page, copyPage } from '../src/model.ts'

test('Grid divisions default to five and persist independently on each page', () => {
  const a = page('A', [], 'Squares')
  assert.equal(gridDivisions(undefined), 5)
  assert.equal(a.divisions, 5)
  a.divisions = 8
  const b = copyPage(a)
  a.divisions = 1
  assert.equal(JSON.parse(JSON.stringify(b)).divisions, 8)
  assert.equal(gridDivisions(a.divisions), 1)
  assert.equal(gridDivisions(0), 1)
  assert.equal(gridDivisions(21), 20)
})

test('Custom paper stays unchanged across themes', () => {
  const p = page('Paper')
  assert.notEqual(paperColor(p, true), paperColor(p, false))
  p.paper = '#1d4067'
  assert.equal(paperColor(p, false), p.paper)
  assert.equal(paperColor(p, true), p.paper)
})

test('Major lines stay anchored to the canvas origin across pans and zooms', () => {
  const p = page('Grid', [], 'Squares')
  p.divisions = 4
  const original = globalThis.Path2D
  globalThis.Path2D = class {
    starts = []
    moveTo(x, y) { this.starts.push([x,y]) }
    lineTo() {}
  }
  try {
    function lines(x, z) {
      const layers = []
      background({
        fillRect() {},
        getTransform: () => ({ a: 1 }),
        stroke(path) { layers.push(path.starts.filter(([, y]) => y === 0).map(([x]) => x)) },
      }, p, { x, y: 0, z }, 400, 300, false)
      return layers[1]
    }
    assert.deepEqual(lines(0, 1), [40.5, 120.5, 200.5, 280.5, 360.5])
    assert.deepEqual(lines(20, 1), [20.5, 100.5, 180.5, 260.5, 340.5])
    assert.deepEqual(lines(-10, 2), [60.5, 220.5, 380.5])
    p.divisions = 1
    assert.deepEqual(lines(0, 1), [])
  } finally {
    if (original) globalThis.Path2D = original
    else delete globalThis.Path2D
  }
})

test('Custom grid hue is page specific and keeps major and minor grid levels distinct', () => {
  const original = globalThis.Path2D
  globalThis.Path2D = class {
    moveTo() {}
    lineTo() {}
    arc() {}
  }
  try {
    for (const style of ['Squares', 'Ruled', 'Dots', 'Isometric', 'Blank']) {
      const p = page('Custom', [], style)
      p.gridColor = '#ff0055'
      const copy = copyPage(p)
      delete p.gridColor
      const colors = []
      background({
        fillRect() {},
        getTransform: () => ({ a: 1 }),
        fill() { colors.push(this.fillStyle) },
        stroke() { colors.push(this.strokeStyle) },
      }, copy, { x: 0, y: 0, z: 1 }, 300, 200, true)
      if (style === 'Blank') assert.deepEqual(colors, [])
      else {
        assert.equal(new Set(colors).size, 2)
        assert.ok(colors.every(c => c.startsWith('#ff0055')))
      }
    }
  } finally {
    if (original) globalThis.Path2D = original
    else delete globalThis.Path2D
  }
})
