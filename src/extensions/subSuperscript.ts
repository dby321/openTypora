import { markInputRule, markPasteRule } from '@tiptap/core'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import { findSingleDelimiter } from './markdownUtils'

const subInputRegex = /(?:^|\s)(~(?!~)((?:[^~\s][^~]*?))~(?!~))$/
const subPasteRegex = /(?:^|\s)(~(?!~)((?:[^~\s][^~]*?))~(?!~))/g
const supInputRegex = /(?:^|\s)(\^(?!\^)((?:[^\^\s][^\^]*?))\^(?!\^))$/
const supPasteRegex = /(?:^|\s)(\^(?!\^)((?:[^\^\s][^\^]*?))\^(?!\^))/g

export const CustomSubscript = Subscript.extend({
  markdownTokenName: 'subscript',
  parseMarkdown(token, helpers) {
    return helpers.applyMark('subscript', helpers.parseInline(token.tokens || []))
  },
  renderMarkdown(node, helpers) {
    return `~${helpers.renderChildren(node)}~`
  },
  markdownTokenizer: {
    name: 'subscript',
    level: 'inline',
    start: (src: string) => findSingleDelimiter(src, '~'),
    tokenize(src, _tokens, helpers) {
      const match = /^~(?!~)([^\s~](?:[^~\n]*?[^\s~])?)~(?![~])/.exec(src)
      if (!match) return
      const inner = match[1]
      return {
        type: 'subscript',
        raw: match[0],
        text: inner,
        tokens: helpers.inlineTokens(inner),
      }
    },
  },
  addInputRules() {
    return [markInputRule({ find: subInputRegex, type: this.type })]
  },
  addPasteRules() {
    return [markPasteRule({ find: subPasteRegex, type: this.type })]
  },
})

export const CustomSuperscript = Superscript.extend({
  markdownTokenName: 'superscript',
  parseMarkdown(token, helpers) {
    return helpers.applyMark('superscript', helpers.parseInline(token.tokens || []))
  },
  renderMarkdown(node, helpers) {
    return `^${helpers.renderChildren(node)}^`
  },
  markdownTokenizer: {
    name: 'superscript',
    level: 'inline',
    start: (src: string) => findSingleDelimiter(src, '^'),
    tokenize(src, _tokens, helpers) {
      const match = /^\^(?!\^)([^\s^](?:[^\^\n]*?[^\s^])?)\^(?!\^)/.exec(src)
      if (!match) return
      const inner = match[1]
      return {
        type: 'superscript',
        raw: match[0],
        text: inner,
        tokens: helpers.inlineTokens(inner),
      }
    },
  },
  addInputRules() {
    return [markInputRule({ find: supInputRegex, type: this.type })]
  },
  addPasteRules() {
    return [markPasteRule({ find: supPasteRegex, type: this.type })]
  },
})
