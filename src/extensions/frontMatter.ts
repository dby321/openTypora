import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import FrontMatterView from '../components/FrontMatterView.vue'

const FRONT_MATTER_RE = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?=\r?\n|$)/

export const FrontMatter = Node.create({
  name: 'frontMatter',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      value: {
        default: '',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-value') ?? element.textContent ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-value': String(attributes.value ?? ''),
        }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-front-matter]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'pre',
      mergeAttributes(HTMLAttributes, { 'data-front-matter': '', class: 'front-matter-source' }),
      `---\n${node.attrs.value || ''}\n---`,
    ]
  },
  markdownTokenName: 'frontMatter',
  parseMarkdown(token, helpers) {
    return helpers.createNode('frontMatter', { value: token.text || '' })
  },
  renderMarkdown(node) {
    const value = node.attrs?.value ?? ''
    return value === ''
      ? '---\n---'
      : `---\n${String(value)}\n---`
  },
  markdownTokenizer: {
    name: 'frontMatter',
    level: 'block',
    start: (src: string) => (FRONT_MATTER_RE.test(src) ? 0 : -1),
    tokenize(src) {
      const match = FRONT_MATTER_RE.exec(src)
      if (!match) return
      return {
        type: 'frontMatter',
        raw: match[0],
        text: (match[1] || '').replace(/\r\n/g, '\n'),
      }
    },
  },
  addNodeView() {
    return VueNodeViewRenderer(FrontMatterView)
  },
})
