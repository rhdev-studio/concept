import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseHex, toHSV, fromHSV, palette } from '../src/colors.ts'

test('Picker accepts short and full hex and rejects invalid colors', () => {
  assert.equal(parseHex(' #AbC '), '#aabbcc')
  assert.equal(parseHex('12A3DD'), '#12a3dd')
  for (const code of ['none', '#ffffff00', 'abx', '', '#abcd']) assert.equal(parseHex(code), undefined)
})

test('Picker preserves palette colors and hue at gray', () => {
  for (const hex of ['#12a3dd', '#000000', '#ffffff', ...palette.flatMap(row => row.tones)]) {
    const { h, s, v } = toHSV(hex, 158)
    assert.equal(fromHSV(h, s, v), hex)
  }
  assert.equal(toHSV('#888888', 158).h, 158)
  assert.equal(fromHSV(360, 1, 1), '#ff0000')
})
