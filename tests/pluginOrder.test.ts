import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeEnabledOrder, reorderPluginIds } from '../src/utils/pluginOrder.ts'

test('normalizeEnabledOrder keeps only enabled registry plugins and respects saved order', () => {
  const ids = ['todo', 'novel', 'calendar']
  const enabled = { todo: true, novel: false, calendar: true, unknown: true }
  assert.deepEqual(normalizeEnabledOrder(ids, enabled, ['calendar', 'unknown', 'calendar']), ['calendar', 'todo'])
})

test('normalizeEnabledOrder appends newly enabled plugins missing from saved order', () => {
  assert.deepEqual(normalizeEnabledOrder(['todo', 'novel', 'calendar'], { todo: true, novel: true }, ['todo']), ['todo', 'novel'])
})

test('reorderPluginIds moves items before/after without mutating input', () => {
  const source = ['todo', 'novel', 'calendar']
  assert.deepEqual(reorderPluginIds(source, 'calendar', 'todo', 'before'), ['calendar', 'todo', 'novel'])
  assert.deepEqual(reorderPluginIds(source, 'todo', 'novel', 'after'), ['novel', 'todo', 'calendar'])
  assert.deepEqual(reorderPluginIds(source, 'todo', 'todo', 'after'), source)
  assert.deepEqual(source, ['todo', 'novel', 'calendar'])
})