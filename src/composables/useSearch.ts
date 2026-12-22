import { computed, nextTick, ref, watch } from 'vue'
import type { Transaction } from '@tiptap/pm/state'
import { TextSelection } from '@tiptap/pm/state'
import { editorRef, onSourceInput, sourceMode, sourceText } from './useEditor'
import {
  findMatchesInDoc,
  findTextRanges,
  searchPluginKey,
  type SearchMatch,
} from '../extensions/searchHighlight'
import { showToast } from './useToast'

export const findOpen = ref(false)
export const showReplace = ref(false)
export const searchQuery = ref('')
export const replaceText = ref('')
export const searchCaseSensitive = ref(false)
export const searchWholeWord = ref(false)
export const searchUseRegex = ref(false)
export const searchMatches = ref<SearchMatch[]>([])
export const searchCurrent = ref(0)

export const matchCount = computed(() => searchMatches.value.length)
export const currentDisplay = computed(() =>
  searchMatches.value.length === 0 ? 0 : searchCurrent.value + 1,
)

function collectSourceMatches(): SearchMatch[] {
  const query = searchQuery.value
  if (!query) return []
  return findTextRanges(sourceText.value, query, {
    caseSensitive: searchCaseSensitive.value,
    wholeWord: searchWholeWord.value,
    useRegex: searchUseRegex.value,
  })
}

function collectEditorMatches(): SearchMatch[] {
  const editor = editorRef.value
  if (!editor) return []
  return findMatchesInDoc(
    editor.state.doc,
    searchQuery.value,
    searchCaseSensitive.value,
    searchWholeWord.value,
    searchUseRegex.value,
  )
}

function dispatchEditorHighlight() {
  const editor = editorRef.value
  if (!editor) return
  const active = findOpen.value && !sourceMode.value
  const query = active ? searchQuery.value : ''
  const matches = active ? searchMatches.value : []
  const tr = editor.state.tr.setMeta(searchPluginKey, {
    query,
    caseSensitive: searchCaseSensitive.value,
    wholeWord: searchWholeWord.value,
    useRegex: searchUseRegex.value,
    index: active ? searchCurrent.value : 0,
    matches,
  })
  editor.view.dispatch(tr)
}

function selectCurrent() {
  const match = searchMatches.value[searchCurrent.value]
  if (!match) return
  if (sourceMode.value) {
    const textarea = document.getElementById('source-editor') as HTMLTextAreaElement | null
    if (!textarea) return
    textarea.setSelectionRange(match.from, match.to)
    const line = sourceText.value.slice(0, match.from).split('\n').length - 1
    const lineHeight = 24
    textarea.scrollTop = Math.max(
      0,
      line * lineHeight - textarea.clientHeight / 2 + lineHeight / 2,
    )
    return
  }
  const editor = editorRef.value
  if (!editor) return
  const tr = editor.state.tr
    .setSelection(TextSelection.create(editor.state.doc, match.from, match.to))
    .scrollIntoView()
  editor.view.dispatch(tr)
}

function recompute(select = false) {
  if (!findOpen.value) {
    dispatchEditorHighlight()
    return
  }
  searchMatches.value = sourceMode.value ? collectSourceMatches() : collectEditorMatches()
  if (searchMatches.value.length === 0) {
    searchCurrent.value = 0
  } else {
    const length = searchMatches.value.length
    searchCurrent.value = ((searchCurrent.value % length) + length) % length
  }
  dispatchEditorHighlight()
  if (select && searchMatches.value.length > 0) selectCurrent()
}

export function openFind(mode: 'find' | 'replace' = 'find') {
  if (mode === 'replace') showReplace.value = true
  if (!findOpen.value) {
    if (sourceMode.value) {
      const textarea = document.getElementById('source-editor') as HTMLTextAreaElement | null
      const selected = textarea
        ? textarea.value.slice(textarea.selectionStart, textarea.selectionEnd)
        : ''
      if (selected && !selected.includes('\n') && selected.length <= 120) {
        searchQuery.value = selected
      }
    } else {
      const editor = editorRef.value
      if (editor) {
        const { from, to } = editor.state.selection
        if (from !== to) {
          const selected = editor.state.doc.textBetween(from, to, '\n')
          if (selected && !selected.includes('\n') && selected.length <= 120) {
            searchQuery.value = selected
          }
        }
      }
    }
  }
  findOpen.value = true
  nextTick(() => recompute(true))
}

export function closeFind() {
  if (!findOpen.value) return
  findOpen.value = false
  searchMatches.value = []
  searchCurrent.value = 0
  dispatchEditorHighlight()
  if (!sourceMode.value) editorRef.value?.view.focus()
}

export function toggleCaseSensitive() {
  searchCaseSensitive.value = !searchCaseSensitive.value
  searchCurrent.value = 0
}

export function toggleWholeWord() {
  searchWholeWord.value = !searchWholeWord.value
  searchCurrent.value = 0
}

export function toggleUseRegex() {
  searchUseRegex.value = !searchUseRegex.value
  searchCurrent.value = 0
}

export function findNext() {
  if (searchMatches.value.length === 0) recompute()
  if (searchMatches.value.length === 0) return
  searchCurrent.value = (searchCurrent.value + 1) % searchMatches.value.length
  dispatchEditorHighlight()
  selectCurrent()
}

export function findPrevious() {
  if (searchMatches.value.length === 0) recompute()
  if (searchMatches.value.length === 0) return
  const length = searchMatches.value.length
  searchCurrent.value = (searchCurrent.value - 1 + length) % length
  dispatchEditorHighlight()
  selectCurrent()
}

export function replaceCurrent() {
  const match = searchMatches.value[searchCurrent.value]
  if (!match) return
  const replacement = replaceText.value
  if (sourceMode.value) {
    const next =
      sourceText.value.slice(0, match.from) + replacement + sourceText.value.slice(match.to)
    onSourceInput(next)
  } else {
    const editor = editorRef.value
    if (!editor) return
    const tr = editor.state.tr.insertText(replacement, match.from, match.to)
    editor.view.dispatch(tr)
  }
  nextTick(() => recompute(true))
}

export function replaceAll() {
  const matches = searchMatches.value
  if (matches.length === 0) return
  const count = matches.length
  const replacement = replaceText.value
  if (sourceMode.value) {
    let result = ''
    let last = 0
    for (const match of matches) {
      result += sourceText.value.slice(last, match.from) + replacement
      last = match.to
    }
    result += sourceText.value.slice(last)
    onSourceInput(result)
  } else {
    const editor = editorRef.value
    if (!editor) return
    const tr = editor.state.tr
    for (let i = matches.length - 1; i >= 0; i--) {
      tr.insertText(replacement, matches[i].from, matches[i].to)
    }
    editor.view.dispatch(tr)
  }
  searchCurrent.value = 0
  nextTick(() => recompute())
  showToast(`已替换 ${count} 处`, 'success')
}

function onTransaction({ transaction }: { transaction: Transaction }) {
  if (!findOpen.value) return
  if (transaction.getMeta(searchPluginKey)) return
  if (transaction.docChanged) recompute()
}

let bound = false

export function bindSearch() {
  if (bound) return
  bound = true
  editorRef.value?.on('transaction', onTransaction)
}

watch([searchQuery, searchCaseSensitive, searchWholeWord, searchUseRegex], () => {
  if (findOpen.value) {
    searchCurrent.value = 0
    recompute(true)
  }
})

watch([sourceMode, sourceText], () => {
  if (findOpen.value) recompute()
})