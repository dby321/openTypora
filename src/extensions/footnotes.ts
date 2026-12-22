import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import FootnoteRefView from '../components/FootnoteRefView.vue'
import { findLineOutsideFences } from './markdownUtils'

function findFootnoteRefStart(src: string): number {
  for (let i = 0; i < src.length - 2; i++) {
    if (src[i] !== '[' || src[i + 1] !== '^') continue
    if (i > 0 && src[i - 1] === '\\') continue
    const close = src.indexOf(']', i + 2)
    if (close === -1) continue
    if (src[close + 1] === ':') continue
    return i
  }
  return -1
}

export const FootnoteReference = Node.create({
  name: 'footnoteReference',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      label: {
        default: '',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-label') ?? element.textContent ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-label': String(attributes.label ?? ''),
        }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'sup[data-footnote-ref]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'sup',
      mergeAttributes(HTMLAttributes, {
        'data-footnote-ref': node.attrs.label || '',
        class: 'footnote-ref',
      }),
      `[${node.attrs.label || ''}]`,
    ]
  },
  markdownTokenName: 'footnoteReference',
  parseMarkdown(token, helpers) {
    return helpers.createNode('footnoteReference', { label: token.text || '' })
  },
  renderMarkdown(node) {
    return `[^${node.attrs?.label ?? ''}]`
  },
  markdownTokenizer: {
    name: 'footnoteReference',
    level: 'inline',
    start: findFootnoteRefStart,
    tokenize(src) {
      const match = /^\[\^([^\]\s]+)\]/.exec(src)
      if (!match) return
      return {
        type: 'footnoteReference',
        raw: match[0],
        text: match[1],
      }
    },
  },
  addNodeView() {
    return VueNodeViewRenderer(FootnoteRefView)
  },
})

export const FootnoteDefinition = Node.create({
  name: 'footnoteDefinition',
  group: 'block',
  content: 'inline*',
  defining: true,
  addAttributes() {
    return {
      label: {
        default: '',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-footnote-definition') ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-footnote-definition': String(attributes.label ?? ''),
        }),
      },
    }
  },
  parseHTML() {
    return [
      {
        tag: 'div[data-footnote-definition]',
        contentElement: '[data-footnote-content]',
      },
    ]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: 'footnote-definition',
      }),
      ['sup', { class: 'footnote-label' }, node.attrs.label || ''],
      ' ',
      ['span', { class: 'footnote-content', 'data-footnote-content': '' }, 0],
    ]
  },
  markdownTokenName: 'footnoteDefinition',
  parseMarkdown(token, helpers) {
    return helpers.createNode(
      'footnoteDefinition',
      { label: token.label || '' },
      helpers.parseInline(token.tokens || []),
    )
  },
  renderMarkdown(node, helpers) {
    const label = node.attrs?.label ?? ''
    return `[^${label}]: ${helpers.renderChildren(node.content ?? [])}`
  },
  markdownTokenizer: {
    name: 'footnoteDefinition',
    level: 'block',
    start: (src: string) =>
      findLineOutsideFences(src, (line) => /^\[\^[^\]\s]+\]:/.test(line)),
    tokenize(src, _tokens, lexer) {
      const match =
        /^\[\^([^\]\s]+)\]:[ \t]*([^\r\n]*(?:\r?\n(?![ \t]*\r?\n)[ \t]+[^\r\n]*)*)/.exec(
          src,
        )
      if (!match) return
      const content = match[2]
        .split(/\r?\n/)
        .map((line, index) => (index === 0 ? line : line.replace(/^[ \t]+/, '')))
        .join('\n')
        .trim()
      return {
        type: 'footnoteDefinition',
        raw: match[0],
        label: match[1],
        text: content,
        tokens: lexer.inlineTokens(content),
      }
    },
  },
})
