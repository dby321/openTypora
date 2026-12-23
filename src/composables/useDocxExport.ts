import { invoke, isTauri } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  HighlightColor,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
} from 'docx'
import { useEditorStore } from '../stores/editor'
import { editorRef, setSourceMode, sourceMode } from './useEditor'
import { showToast } from './useToast'
import { baseName } from './useFiles'

interface JsonNode {
  type?: string
  attrs?: Record<string, any>
  content?: JsonNode[]
  text?: string
  marks?: Array<{ type: string; attrs?: Record<string, any> }>
}

const HEADINGS: Record<number, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
  4: HeadingLevel.HEADING_4,
  5: HeadingLevel.HEADING_5,
  6: HeadingLevel.HEADING_6,
}

function textRun(node: JsonNode): TextRun | ExternalHyperlink {
  const marks = node.marks || []
  const markNames = new Set(marks.map((mark) => mark.type))
  const link = marks.find((mark) => mark.type === 'link')?.attrs?.href as string | undefined
  const isCode = markNames.has('code')
  const run = new TextRun({
    text: node.text || '',
    bold: markNames.has('bold'),
    italics: markNames.has('italic'),
    strike: markNames.has('strike'),
    underline: markNames.has('underline') ? { type: UnderlineType.SINGLE } : undefined,
    superScript: markNames.has('superscript'),
    subScript: markNames.has('subscript'),
    highlight: markNames.has('highlight') ? HighlightColor.YELLOW : undefined,
    font: isCode ? 'Consolas' : undefined,
    shading: isCode
      ? { type: ShadingType.CLEAR, fill: 'F1F5F9', color: 'auto' }
      : undefined,
  })
  if (link) {
    return new ExternalHyperlink({ link, children: [run] })
  }
  return run
}

function inlineChildren(
  nodes: JsonNode[] | undefined,
  extra: { bold?: boolean; italics?: boolean; color?: string } = {},
): Array<TextRun | ExternalHyperlink> {
  const runs: Array<TextRun | ExternalHyperlink> = []
  for (const node of nodes || []) {
    if (node.type === 'text') {
      const run = textRun({ ...node, marks: extra.bold || extra.italics ? [...(node.marks || []), ...(extra.bold ? [{ type: 'bold' }] : []), ...(extra.italics ? [{ type: 'italic' }] : [])] : node.marks })
      runs.push(run)
    } else if (node.type === 'hardBreak') {
      runs.push(new TextRun({ text: '', break: 1 }))
    } else if (node.type === 'mathInline') {
      runs.push(new TextRun({ text: `$${node.attrs?.latex ?? ''}$`, italics: true, color: '4F46E5' }))
    } else if (node.type === 'footnoteReference') {
      runs.push(new TextRun({ text: `[${node.attrs?.label ?? ''}]`, superScript: true, color: '4F46E5' }))
    } else if (node.type === 'annotation') {
      const file = String(node.attrs?.file ?? '')
      const comment = String(node.attrs?.comment ?? '')
      runs.push(
        new TextRun({
          text: file ? `[批注：${file}]` : `[批注：${comment}]`,
          color: 'B45309',
          size: 18,
        }),
      )
    } else if (node.type === 'image') {
      runs.push(new TextRun({ text: `[图片：${node.attrs?.alt || node.attrs?.src || ''}]`, italics: true, color: '6B7280' }))
    } else if (node.content) {
      runs.push(...inlineChildren(node.content, extra))
    }
  }
  return runs
}

function codeParagraphs(lines: string[], label?: string): Paragraph[] {
  const paragraphs: Paragraph[] = []
  if (label) {
    paragraphs.push(
      new Paragraph({
        children: [new TextRun({ text: label, bold: true, size: 18, color: '6B7280' })],
        spacing: { before: 120, after: 40 },
      }),
    )
  }
  const body = lines.length > 0 ? lines : ['']
  paragraphs.push(
    new Paragraph({
      children: body.map(
        (line, index) =>
          new TextRun({
            text: line || ' ',
            font: 'Consolas',
            size: 19,
            break: index > 0 ? 1 : 0,
          }),
      ),
      shading: { type: ShadingType.CLEAR, fill: 'F6F8FA', color: 'auto' },
      spacing: { after: 120 },
    }),
  )
  return paragraphs
}

function convertList(node: JsonNode, level: number, ordered: boolean, start = 1): Paragraph[] {
  const paragraphs: Paragraph[] = []
  const items = node.content || []
  items.forEach((item, index) => {
    const isTask = item.type === 'taskItem'
    const checked = Boolean(item.attrs?.checked)
    const marker = isTask ? (checked ? '☑ ' : '☐ ') : ordered ? `${start + index}. ` : '• '
    let first = true
    for (const child of item.content || []) {
      if (child.type === 'paragraph') {
        const prefix = first ? marker : ''
        paragraphs.push(
          new Paragraph({
            children: [
              ...(prefix ? [new TextRun({ text: prefix })] : []),
              ...inlineChildren(child.content),
            ],
            indent: { left: 420 * (level + 1) },
            spacing: { after: 60 },
          }),
        )
        first = false
      } else if (child.type === 'bulletList' || child.type === 'taskList') {
        paragraphs.push(...convertList(child, level + 1, false))
      } else if (child.type === 'orderedList') {
        paragraphs.push(...convertList(child, level + 1, true, Number(child.attrs?.start) || 1))
      } else {
        paragraphs.push(...convertBlocks([child]))
      }
    }
  })
  return paragraphs
}

function collectHeadingTexts(nodes: JsonNode[]): Array<{ level: number; text: string }> {
  const headings: Array<{ level: number; text: string }> = []
  const walk = (list: JsonNode[]) => {
    for (const node of list) {
      if (node.type === 'heading') {
        headings.push({
          level: Number(node.attrs?.level) || 1,
          text: (node.content || []).map((child) => child.text || '').join(''),
        })
      }
      if (node.content) walk(node.content)
    }
  }
  walk(nodes)
  return headings
}

function convertTable(node: JsonNode): Table {
  const rows = (node.content || []).map((row) => {
    const cells = (row.content || []).map((cell) => {
      const paragraphs = convertBlocks(cell.content || [])
      return new TableCell({
        children: paragraphs.length > 0 ? paragraphs : [new Paragraph('')],
      })
    })
    return new TableRow({ children: cells })
  })
  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
  })
}

function convertBlocks(nodes: JsonNode[], headingList?: Array<{ level: number; text: string }>): Array<Paragraph | Table> {
  const output: Array<Paragraph | Table> = []
  for (const node of nodes) {
    switch (node.type) {
      case 'heading': {
        const level = Number(node.attrs?.level) || 1
        output.push(
          new Paragraph({
            heading: HEADINGS[Math.min(6, Math.max(1, level))],
            children: inlineChildren(node.content),
            spacing: { before: 240, after: 100 },
          }),
        )
        break
      }
      case 'paragraph': {
        if (node.content && node.content.length > 0) {
          output.push(new Paragraph({ children: inlineChildren(node.content), spacing: { after: 120 } }))
        } else {
          output.push(new Paragraph(''))
        }
        break
      }
      case 'blockquote': {
        const inner = convertBlocks(node.content || [])
        for (const block of inner) {
          if (block instanceof Paragraph) {
            output.push(
              new Paragraph({
                children: node.content && node.content[0]?.type === 'paragraph' ? inlineChildren(node.content[0].content) : inlineChildren(node.content),
                indent: { left: 480 },
                spacing: { after: 120 },
              }),
            )
            break
          }
          output.push(block)
        }
        if (inner.length === 0) output.push(new Paragraph(''))
        break
      }
      case 'bulletList':
        output.push(...convertList(node, 0, false))
        break
      case 'orderedList':
        output.push(...convertList(node, 0, true, Number(node.attrs?.start) || 1))
        break
      case 'taskList':
        output.push(...convertList(node, 0, false))
        break
      case 'codeBlock': {
        const text = (node.content || []).map((child) => child.text || '').join('')
        const language = node.attrs?.language ? String(node.attrs.language) : undefined
        output.push(...codeParagraphs(text.split('\n'), language))
        break
      }
      case 'mathBlock': {
        output.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `$$ ${node.attrs?.latex ?? ''} $$`,
                italics: true,
                font: 'Cambria Math',
                color: '4F46E5',
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 120 },
          }),
        )
        break
      }
      case 'mermaidBlock': {
        output.push(...codeParagraphs(String(node.attrs?.code ?? '').split('\n'), 'Mermaid 图表源码'))
        break
      }
      case 'frontMatter': {
        output.push(...codeParagraphs(String(node.attrs?.value ?? '').split('\n'), 'YAML Front Matter'))
        break
      }
      case 'tocBlock': {
        output.push(
          new Paragraph({
            children: [new TextRun({ text: '目录', bold: true, size: 28 })],
            spacing: { before: 200, after: 100 },
          }),
        )
        const headings = headingList || []
        for (const item of headings) {
          output.push(
            new Paragraph({
              children: [new TextRun({ text: item.text || '(无标题)', size: 21 })],
              indent: { left: (item.level - 1) * 360 },
              spacing: { after: 40 },
            }),
          )
        }
        break
      }
      case 'xmindBlock': {
        const label = String(node.attrs?.alt ?? '') || String(node.attrs?.src ?? '')
        output.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `[XMind 思维导图：${label}]`,
                italics: true,
                color: '6B7280',
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 120 },
          }),
        )
        break
      }
      case 'footnoteDefinition': {
        output.push(
          new Paragraph({
            children: [
              new TextRun({ text: `[${node.attrs?.label ?? ''}] `, superScript: true, color: '4F46E5' }),
              ...inlineChildren(node.content),
            ],
            spacing: { before: 80, after: 80 },
          }),
        )
        break
      }
      case 'horizontalRule': {
        output.push(
          new Paragraph({
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CCCCCC', space: 1 },
            },
            spacing: { before: 120, after: 120 },
          }),
        )
        break
      }
      case 'table':
        output.push(convertTable(node))
        break
      default:
        if (node.content && node.content.length > 0) {
          output.push(...convertBlocks(node.content, headingList))
        } else if (node.text) {
          output.push(new Paragraph({ children: [new TextRun(node.text)] }))
        }
        break
    }
  }
  return output
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunks: string[] = []
  const chunkSize = 0x4000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)))
  }
  return btoa(chunks.join(''))
}

export async function exportDocx() {
  if (!isTauri()) {
    showToast('导出功能仅在桌面端可用', 'error')
    return
  }
  if (sourceMode.value) setSourceMode(false)
  const editor = editorRef.value
  const tab = useEditorStore().activeTab
  if (!editor || !tab) return
  const json = editor.getJSON() as JsonNode
  const headingList = collectHeadingTexts(json.content || [])
  const children = convertBlocks(json.content || [], headingList)
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: 'Microsoft YaHei', size: 22 },
          paragraph: { spacing: { line: 360, after: 120 } },
        },
      },
    },
    sections: [{ children: children.length > 0 ? children : [new Paragraph('')] }],
  })
  const title = tab.title.replace(/\.(md|markdown|txt)$/i, '') || '未命名'
  const defaultPath = tab.path ? tab.path.replace(/\.[^./\\]+$/, '.docx') : `${title}.docx`
  try {
    const chosen = await save({
      filters: [{ name: 'Word 文档', extensions: ['docx'] }],
      defaultPath,
    })
    if (typeof chosen !== 'string') return
    const blob = await Packer.toBlob(doc)
    const base64 = toBase64(await blob.arrayBuffer())
    await invoke('save_binary', { path: chosen, dataBase64: base64 })
    showToast(`已导出 Word：${baseName(chosen)}`, 'success')
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}
