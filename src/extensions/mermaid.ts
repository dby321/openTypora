import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import MermaidView from '../components/MermaidView.vue'
import CodeBlockView from '../components/CodeBlockView.vue'

export const CodeBlockWithMermaid = CodeBlockLowlight.extend({
  addNodeView() {
    return VueNodeViewRenderer(CodeBlockView)
  },
  parseMarkdown(token, helpers) {
    if ((token.lang || '').toLowerCase() === 'mermaid') {
      return helpers.createNode('mermaidBlock', { code: token.text || '' })
    }
    if (
      token.raw?.startsWith('\`\`\`') === false &&
      token.raw?.startsWith('~~~') === false &&
      token.codeBlockStyle !== 'indented'
    ) {
      return []
    }
    return helpers.createNode(
      'codeBlock',
      { language: token.lang || null },
      token.text ? [helpers.createTextNode(token.text)] : [],
    )
  },
})

export const MermaidBlock = Node.create({
  name: 'mermaidBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      code: {
        default: '',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-code') ?? element.textContent ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-code': String(attributes.code ?? ''),
        }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-mermaid]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'pre',
      mergeAttributes(HTMLAttributes, { 'data-mermaid': '', class: 'mermaid-source' }),
      node.attrs.code || '',
    ]
  },
  renderMarkdown(node) {
    return `\`\`\`mermaid\n${node.attrs?.code ?? ''}\n\`\`\``
  },
  addNodeView() {
    return VueNodeViewRenderer(MermaidView)
  },
})
