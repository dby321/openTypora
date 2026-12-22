import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import MathView from '../components/MathView.vue'
import { findLineOutsideFences } from './markdownUtils'

function findInlineMathStart(src: string): number {
  for (let i = 0; i < src.length; i++) {
    if (src[i] !== '$' || (i > 0 && src[i - 1] === '\\')) continue
    if (src[i + 1] === '$') {
      i++
      continue
    }
    for (let j = i + 1; j < src.length; j++) {
      if (src[j] === '\n') break
      if (src[j] === '$' && src[j - 1] !== '\\') {
        if (src[j + 1] === '$') break
        return i
      }
    }
  }
  return -1
}

const mathAttrs = {
  latex: {
    default: '',
    parseHTML: (element: HTMLElement) =>
      element.getAttribute('data-latex') ?? element.textContent ?? '',
    renderHTML: (attributes: Record<string, unknown>) => ({
      'data-latex': String(attributes.latex ?? ''),
    }),
  },
}

export const MathInline = Node.create({
  name: 'mathInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return mathAttrs
  },
  parseHTML() {
    return [{ tag: 'span[data-math-inline]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-math-inline': '', class: 'math-inline' }),
      node.attrs.latex || '',
    ]
  },
  markdownTokenName: 'inlineMath',
  parseMarkdown(token, helpers) {
    return helpers.createNode('mathInline', { latex: token.text || '' })
  },
  renderMarkdown(node) {
    return `$${node.attrs?.latex ?? ''}$`
  },
  markdownTokenizer: {
    name: 'inlineMath',
    level: 'inline',
    start: findInlineMathStart,
    tokenize(src) {
      if (src.startsWith('$$')) return
      const match = /^\$(?!\$)([^\s$](?:[^$\\\n]|\\.)*?)(?<!\s)\$(?!\$)/.exec(src)
      if (!match) return
      return {
        type: 'inlineMath',
        raw: match[0],
        text: match[1].trim(),
      }
    },
  },
  addNodeView() {
    return VueNodeViewRenderer(MathView)
  },
})

export const MathBlock = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return mathAttrs
  },
  parseHTML() {
    return [{ tag: 'div[data-math-block]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-math-block': '', class: 'math-block' }),
      node.attrs.latex || '',
    ]
  },
  markdownTokenName: 'mathBlock',
  parseMarkdown(token, helpers) {
    return helpers.createNode('mathBlock', { latex: token.text || '' })
  },
  renderMarkdown(node) {
    return `$$\n${node.attrs?.latex ?? ''}\n$$`
  },
  markdownTokenizer: {
    name: 'mathBlock',
    level: 'block',
    start: (src: string) =>
      findLineOutsideFences(src, (line) => /^[ \t]*\$\$(?!\$)/.test(line)),
    tokenize(src) {
      const match =
        /^[ \t]*\$\$[ \t]*(?:\r?\n)?([\s\S]*?)\r?\n?[ \t]*\$\$[ \t]*(?=\r?\n|$)/.exec(
          src,
        )
      if (!match) return
      const text = match[1].trim()
      if (!text) return
      return {
        type: 'mathBlock',
        raw: match[0],
        text,
      }
    },
  },
  addNodeView() {
    return VueNodeViewRenderer(MathView)
  },
})
