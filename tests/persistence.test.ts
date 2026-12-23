import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDraftWatchSignature, buildSessionWatchSignature } from '../src/utils/persistenceHelpers.ts'

test('draft watch signature changes on equal-length version bump and ignores clean saved tabs', () => {
  const a = [{ id: '1', title: 'd.md', content: 'aaaa', version: 1, dirty: true, path: null }]
  const b = [{ id: '1', title: 'd.md', content: 'bbbb', version: 2, dirty: true, path: null }]
  assert.notEqual(buildDraftWatchSignature(a), buildDraftWatchSignature(b))
  const saved = [{ id: '2', title: 's.md', content: 'x', version: 9, dirty: true, path: '/s.md' }]
  assert.equal(buildDraftWatchSignature([...a, ...saved]), buildDraftWatchSignature(a))
})

test('session watch signature tracks activeId and paths but never file content', () => {
  const tabs = [{ path: '/a.md' as string | null }, { path: null as string | null }]
  assert.equal(buildSessionWatchSignature('t1', tabs), buildSessionWatchSignature('t1', [{ path: '/a.md' }, { path: null }]))
  assert.notEqual(buildSessionWatchSignature('t1', tabs), buildSessionWatchSignature('t2', tabs))
  assert.notEqual(buildSessionWatchSignature('t1', tabs), buildSessionWatchSignature('t1', [{ path: '/a.md' }, { path: '/b.md' }]))
})
