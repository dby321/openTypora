import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import TocView from '../components/TocView.vue'
import { findLineOutsideFences } from './markdownUtils'

export const TocBlock = Node.create({
  name: 'tocBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  parseHTML() {
    return [{ tag: 'div[data-toc]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-toc': '', class: 'toc-block' }),
      '[TOC]',
    ]
  },
  markdownTokenName: 'toc',
  parseMarkdown(_token, helpers) {
    return helpers.createNode('tocBlock')
  },
  renderMarkdown() {
    return '[toc]'
  },
  markdownTokenizer: {
    name: 'toc',
    level: 'block',
    start: (src: string) =>
      findLineOutsideFences(src, (line) => /^[ \t]*\[toc\][ \t]*$/i.test(line)),
    tokenize(src) {
      const match = /^[ \t]*\[toc\][ \t]*(?:\r?\n|$)/i.exec(src)
      if (!match) return
      return { type: 'toc', raw: match[0], text: '[toc]' }
    },
  },
  addNodeView() {
    return VueNodeViewRenderer(TocView)
  },
})
