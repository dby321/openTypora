import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import AnnotationView from '../components/AnnotationView.vue'

const ANNOTATION_TOKEN_RE = /^\{>>((?:\\[\s\S]|[^\\])*?)<<\}/

export function escapeAnnotationText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/<</g, '\\<\\<')
}

export function unescapeAnnotationText(text: string): string {
  return text.replace(/\\(.)/g, (_match, char: string) => char)
}

export function parseAnnotationPayload(inner: string): { comment: string; file: string } {
  const text = inner.trim()
  if (text.startsWith('@')) {
    return { comment: '', file: text.slice(1).trim() }
  }
  return { comment: unescapeAnnotationText(inner), file: '' }
}

export function serializeAnnotationPayload(comment: string, file: string): string {
  if (file.trim()) return `{>>@${file.trim()}<<}`
  return `{>>${escapeAnnotationText(comment)}<<}`
}

function findAnnotationStart(src: string): number {
  for (let i = 0; i < src.length - 2; i++) {
    if (src[i] !== '{' || src[i + 1] !== '>' || src[i + 2] !== '>') continue
    if (i > 0 && src[i - 1] === '\\') continue
    return i
  }
  return -1
}

export const Annotation = Node.create({
  name: 'annotation',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      comment: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-comment') ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-comment': String(attributes.comment ?? ''),
        }),
      },
      file: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-file') ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-file': String(attributes.file ?? ''),
        }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'span[data-annotation]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    const comment = String(node.attrs.comment ?? '')
    const file = String(node.attrs.file ?? '')
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-annotation': '',
        class: 'annotation-export',
        title: file ? file : comment,
      }),
      file ? `[批注：${file}]` : `[批注：${comment}]`,
    ]
  },
  markdownTokenName: 'annotation',
  parseMarkdown(token, helpers) {
    const payload = parseAnnotationPayload(String(token.text ?? ''))
    return helpers.createNode('annotation', payload)
  },
  renderMarkdown(node) {
    return serializeAnnotationPayload(
      String(node.attrs?.comment ?? ''),
      String(node.attrs?.file ?? ''),
    )
  },
  markdownTokenizer: {
    name: 'annotation',
    level: 'inline',
    start: findAnnotationStart,
    tokenize(src) {
      const match = ANNOTATION_TOKEN_RE.exec(src)
      if (!match) return
      return {
        type: 'annotation',
        raw: match[0],
        text: match[1],
      }
    },
  },
  addNodeView() {
    return VueNodeViewRenderer(AnnotationView)
  },
})
