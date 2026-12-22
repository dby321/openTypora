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
  index: number
  matches: SearchMatch[]
  decorations: DecorationSet
}

export interface SearchMeta {
  query: string
  caseSensitive: boolean
  index: number
  matches?: SearchMatch[]
}

export const searchPluginKey = new PluginKey<SearchPluginState>('searchHighlight')

export function findMatchesInDoc(
  doc: PMNode,
  query: string,
  caseSensitive: boolean,
): SearchMatch[] {
  const matches: SearchMatch[] = []
  if (!query) return matches
  const needle = caseSensitive ? query : query.toLowerCase()
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return
    const haystack = caseSensitive ? node.text : node.text.toLowerCase()
    let index = haystack.indexOf(needle)
    while (index !== -1) {
      matches.push({ from: pos + index, to: pos + index + needle.length })
      index = haystack.indexOf(needle, index + Math.max(needle.length, 1))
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
            index: 0,
            matches: [],
            decorations: DecorationSet.empty,
          }),
          apply(tr, previous, _oldState, newState) {
            const meta = tr.getMeta(searchPluginKey) as SearchMeta | undefined
            if (meta) {
              const matches =
                meta.matches ?? findMatchesInDoc(newState.doc, meta.query, meta.caseSensitive)
              const index =
                matches.length === 0
                  ? 0
                  : Math.max(0, Math.min(meta.index, matches.length - 1))
              return {
                query: meta.query,
                caseSensitive: meta.caseSensitive,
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
              )
              const index =
                matches.length === 0
                  ? 0
                  : Math.max(0, Math.min(previous.index, matches.length - 1))
              return {
                query: previous.query,
                caseSensitive: previous.caseSensitive,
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
