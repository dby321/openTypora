import test from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { useEditorStore } from '../src/stores/editor.ts'

test('editor store tracks monotonically increasing content version on equal-length edits', () => {
  setActivePinia(createPinia())
  const store = useEditorStore()
  const tab = store.newTab()
  assert.equal(tab.version, 0)
  store.updateContent(tab.id, 'abc')
  assert.equal(store.tabs[0].version, 1)
  store.updateContent(tab.id, 'abd')
  assert.equal(store.tabs[0].version, 2)
  assert.equal(store.tabs[0].content, 'abd')
})

test('openTab and openDraftTab initialize version to zero and drafts stay dirty', () => {
  setActivePinia(createPinia())
  const store = useEditorStore()
  const opened = store.openTab('a.md', '/tmp/a.md', 'hello')
  assert.equal(opened.version, 0)
  const draft = store.openDraftTab('draft.md', 'x')
  assert.equal(draft.version, 0)
  assert.equal(draft.dirty, true)
})
