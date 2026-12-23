import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSvgSize } from '../src/utils/svgSize.ts'

test('parseSvgSize prefers numeric viewBox', () => {
  assert.deepEqual(parseSvgSize('<svg viewBox="-10 0 1200 640"></svg>'), { width: 1200, height: 640 })
})

test('parseSvgSize handles width/height px and pt when viewBox missing', () => {
  assert.deepEqual(parseSvgSize('<svg width="800px" height="450"></svg>'), { width: 800, height: 450 })
  assert.deepEqual(parseSvgSize('<svg width="600pt" height="450pt"></svg>'), { width: 800, height: 600 })
})

test('parseSvgSize falls back on percentages or invalid input', () => {
  assert.deepEqual(parseSvgSize('<svg width="100%" height="100%"></svg>'), { width: 800, height: 450 })
  assert.deepEqual(parseSvgSize('not svg'), { width: 800, height: 450 })
})