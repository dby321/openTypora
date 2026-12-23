import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import XMindView from '../components/XMindView.vue'
import { findLineOutsideFences } from './markdownUtils'
import { isXmindPath } from '../mindmap/embed'

interface ParsedXmindLine {
  src: string
  alt: string
  syntax: 'image' | 'import'
}

function stripImageTitle(pathPart: string): string {
  const trimmed = pathPart.trim()
  const match = /^(.*?)\s+(?:"[^"]*"|'[^']*')\s*$/.exec(trimmed)
  return match ? match[1].trim() : trimmed
}

/** Parse a standalone line as an embedded .xmind reference (image syntax or @import). */
export function parseXmindLine(line: string): ParsedXmindLine | null {
  const clean = line.replace(/\r$/, '')
  const image = /^[ \t]*!\[([^\]]*)\]\(\s*(<[^>\r\n]+>|[^)\r\n]+?)\s*\)[ \t]*$/.exec(clean)
  if (image) {
    let target = image[2].trim()
    if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1).trim()
    else target = stripImageTitle(target)
    if (!isXmindPath(target)) return null
    return { src: target, alt: image[1].trim(), syntax: 'image' }
  }
  const imp = /^[ \t]*@import\s+(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s\r\n]+))[ \t]*$/.exec(clean)
  if (imp) {
    const target = (imp[1] || imp[2] || imp[3] || '').trim()
    if (!isXmindPath(target)) return null
    return { src: target, alt: '', syntax: 'import' }
  }
  return null
}

export const XMindBlock = Node.create({
  name: 'xmindBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-xmind-src') ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-xmind-src': String(attributes.src ?? ''),
        }),
      },
      alt: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-xmind-alt') ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-xmind-alt': String(attributes.alt ?? ''),
        }),
      },
      syntax: {
        default: 'image',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-xmind-syntax') ?? 'image',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-xmind-syntax': String(attributes.syntax ?? 'image'),
        }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'figure[data-xmind]' }, { tag: 'div[data-xmind]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'figure',
      mergeAttributes(HTMLAttributes, {
        'data-xmind': '',
        class: 'xmind-export-source',
      }),
      `XMind：${node.attrs.alt || node.attrs.src || ''}`,
    ]
  },
  markdownTokenName: 'xmind',
  parseMarkdown(token, helpers) {
    return helpers.createNode('xmindBlock', {
      src: String(token.path ?? token.src ?? ''),
      alt: String(token.text ?? ''),
      syntax: token.syntax === 'import' ? 'import' : 'image',
    })
  },
  renderMarkdown(node) {
    const src = String(node.attrs?.src ?? '')
    const alt = String(node.attrs?.alt ?? '').replace(/\]/g, '\\]')
    if (String(node.attrs?.syntax ?? 'image') === 'import') return `@import "${src}"`
    const target = /[\s()]/.test(src) ? `<${src}>` : src
    return `![${alt}](${target})`
  },
  markdownTokenizer: {
    name: 'xmind',
    level: 'block',
    start: (src: string) =>
      findLineOutsideFences(src, (line) => parseXmindLine(line) !== null),
    tokenize(src) {
      const lineMatch = /^([^\r\n]*)(\r?\n|$)/.exec(src)
      if (!lineMatch) return
      const parsed = parseXmindLine(lineMatch[1])
      if (!parsed) return
      return {
        type: 'xmind',
        raw: lineMatch[0],
        path: parsed.src,
        text: parsed.alt,
        syntax: parsed.syntax,
      }
    },
  },
  addNodeView() {
    return VueNodeViewRenderer(XMindView)
  },
})
