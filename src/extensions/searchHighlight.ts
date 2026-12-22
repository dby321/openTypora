import { Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export interface SearchMatch {
  from: number
  to: number
}

interface SearchPluginState {
  query: string
  caseSensitive: boolean
  wholeWord: boolean
  useRegex: boolean
  index: number
  matches: SearchMatch[]
  decorations: DecorationSet
}

export interface SearchMeta {
  query: string
  caseSensitive: boolean
  wholeWord?: boolean
  useRegex?: boolean
  index: number
  matches?: SearchMatch[]
}

export const searchPluginKey = new PluginKey<SearchPluginState>('searchHighlight')

export interface FindTextOptions {
  caseSensitive: boolean
  wholeWord?: boolean
  useRegex?: boolean
}

function isWordChar(char: string | undefined): boolean {
  return !!char && /[\p{L}\p{N}_]/u.test(char)
}

export function findTextRanges(text: string, query: string, options: FindTextOptions): Array<{ from: number; to: number }> {
  const ranges: Array<{ from: number; to: number }> = []
  if (!query) return ranges
  if (options.useRegex) {
    try {
      const regex = new RegExp(query, options.caseSensitive ? 'g' : 'gi')
      let match: RegExpExecArray | null
      while ((match = regex.exec(text)) !== null) {
        if (match[0].length === 0) {
          regex.lastIndex++
          if (regex.lastIndex > text.length) break
          continue
        }
        ranges.push({ from: match.index, to: match.index + match[0].length })
      }
    } catch {
      return []
    }
    return ranges
  }
  const haystack = options.caseSensitive ? text : text.toLowerCase()
  const needle = options.caseSensitive ? query : query.toLowerCase()
  if (!needle) return ranges
  let index = haystack.indexOf(needle)
  while (index !== -1) {
    const from = index
    const to = index + needle.length
    const wholeOk =
      !options.wholeWord ||
      (!isWordChar(text[from - 1]) && !isWordChar(text[to]))
    if (wholeOk) ranges.push({ from, to })
    index = haystack.indexOf(needle, index + Math.max(needle.length, 1))
  }
  return ranges
}

export function findMatchesInDoc(
  doc: PMNode,
  query: string,
  caseSensitive: boolean,
  wholeWord = false,
  useRegex = false,
): SearchMatch[] {
  const matches: SearchMatch[] = []
  if (!query) return matches
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return
    const ranges = findTextRanges(node.text, query, { caseSensitive, wholeWord, useRegex })
    for (const range of ranges) {
      matches.push({ from: pos + range.from, to: pos + range.to })
    }
  })
  return matches
}

function buildDecorations(
  doc: PMNode,
  matches: SearchMatch[],
  index: number,
): DecorationSet {
  if (matches.length === 0) return DecorationSet.empty
  return DecorationSet.create(
    doc,
    matches.map((match, i) =>
      Decoration.inline(match.from, match.to, {
        class: i === index ? 'search-match search-match-current' : 'search-match',
      }),
    ),
  )
}

export const SearchHighlight = Extension.create({
  name: 'searchHighlight',
  addProseMirrorPlugins() {
    return [
      new Plugin<SearchPluginState>({
        key: searchPluginKey,
        state: {
          init: () => ({
            query: '',
            caseSensitive: false,
            wholeWord: false,
            useRegex: false,
            index: 0,
            matches: [],
            decorations: DecorationSet.empty,
          }),
          apply(tr, previous, _oldState, newState) {
            const meta = tr.getMeta(searchPluginKey) as SearchMeta | undefined
            if (meta) {
              const wholeWord = meta.wholeWord ?? false
              const useRegex = meta.useRegex ?? false
              const matches =
                meta.matches ??
                findMatchesInDoc(
                  newState.doc,
                  meta.query,
                  meta.caseSensitive,
                  wholeWord,
                  useRegex,
                )
              const index =
                matches.length === 0
                  ? 0
                  : Math.max(0, Math.min(meta.index, matches.length - 1))
              return {
                query: meta.query,
                caseSensitive: meta.caseSensitive,
                wholeWord,
                useRegex,
                index,
                matches,
                decorations: buildDecorations(newState.doc, matches, index),
              }
            }
            if (tr.docChanged && previous.query) {
              const matches = findMatchesInDoc(
                newState.doc,
                previous.query,
                previous.caseSensitive,
                previous.wholeWord,
                previous.useRegex,
              )
              const index =
                matches.length === 0
                  ? 0
                  : Math.max(0, Math.min(previous.index, matches.length - 1))
              return {
                query: previous.query,
                caseSensitive: previous.caseSensitive,
                wholeWord: previous.wholeWord,
                useRegex: previous.useRegex,
                index,
                matches,
                decorations: buildDecorations(newState.doc, matches, index),
              }
            }
            return previous
          },
        },
        props: {
          decorations(state) {
            return searchPluginKey.getState(state)?.decorations ?? DecorationSet.empty
          },
        },
      }),
    ]
  },
})
