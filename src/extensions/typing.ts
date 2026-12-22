import { Extension } from '@tiptap/core'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import type { ResolvedPos } from '@tiptap/pm/model'
import { settings } from '../composables/useSettings'

function isCodeContext($pos: ResolvedPos): boolean {
  if ($pos.parent.type.name === 'codeBlock' || $pos.parent.type.name === 'mermaidBlock') return true
  for (const mark of $pos.marks()) {
    if (mark.type.name === 'code') return true
  }
  return false
}

const PAIRS: Record<string, string> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '`': '`',
}
const CLOSERS = [')', ']', '}', '`']

export const SmartTyping = Extension.create({
  name: 'smartTyping',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('smartTyping'),
        props: {
          handleTextInput(view, from, to, text) {
            if (text.length !== 1) return false
            const { state } = view
            const $from = state.doc.resolve(from)
            if (isCodeContext($from)) return false
            const prevChar = from > 0 ? state.doc.textBetween(Math.max(0, from - 1), from) : ''
            const nextChar =
              to < state.doc.content.size
                ? state.doc.textBetween(to, Math.min(state.doc.content.size, to + 1))
                : ''

            if (settings.autoPair && CLOSERS.includes(text) && nextChar === text) {
              view.dispatch(
                state.tr.setSelection(TextSelection.create(state.doc, to + 1)),
              )
              return true
            }

            if (settings.autoPair && PAIRS[text]) {
              if (text === '`' && /\w/.test(prevChar)) return false
              const tr = state.tr.insertText(text + PAIRS[text], from, to)
              tr.setSelection(TextSelection.create(tr.doc, from + 1))
              view.dispatch(tr)
              return true
            }

            if (text === '"' || text === "'") {
              const closing = text === '"' ? '”' : '’'
              const opening = text === '"' ? '“' : '‘'
              if (settings.autoPair && nextChar === closing) {
                view.dispatch(
                  state.tr.setSelection(TextSelection.create(state.doc, to + 1)),
                )
                return true
              }
              const atBoundary =
                /\s/.test(prevChar) || prevChar === '' || /[(\[{\u3000-\u303f]/.test(prevChar)
              if (settings.autoPair && atBoundary) {
                if (settings.smartPunctuation) {
                  const tr = state.tr.insertText(opening + closing, from, to)
                  tr.setSelection(TextSelection.create(tr.doc, from + 1))
                  view.dispatch(tr)
                  return true
                }
                const tr = state.tr.insertText(text + text, from, to)
                tr.setSelection(TextSelection.create(tr.doc, from + 1))
                view.dispatch(tr)
                return true
              }
              if (settings.smartPunctuation) {
                const next = atBoundary ? opening : closing
                view.dispatch(state.tr.insertText(next, from, to))
                return true
              }
              return false
            }

            if (settings.smartPunctuation) {
              if (text === '-') {
                if (prevChar === '-') {
                  const tr = state.tr.delete(from - 1, from).insertText('—', from - 1)
                  view.dispatch(tr)
                  return true
                }
              }
              if (text === '.') {
                if (prevChar === '.' && from >= 2) {
                  const before = state.doc.textBetween(from - 2, from)
                  if (before === '..') {
                    const tr = state.tr.delete(from - 2, from).insertText('…', from - 2)
                    view.dispatch(tr)
                    return true
                  }
                }
              }
            }
            return false
          },
        },
      }),
    ]
  },
})
