import type { Editor } from '@tiptap/core'
import { openMathDialog } from './useMathDialog'
import {
  insertFootnote,
  insertMermaidDiagram,
  insertTableOfContents,
} from './useInsert'
import { insertXmindFileEmbed, insertXmindImage } from './useXmindEmbed'

export interface SlashRange {
  from: number
  to: number
}

export type SlashGroup = 'blocks' | 'insert' | 'mindmap'

export interface SlashCommand {
  id: string
  title: string
  subtitle?: string
  icon: string
  group: SlashGroup
  keywords: string[]
  apply: (editor: Editor, range: SlashRange) => void
}

export const SLASH_GROUP_LABELS: Record<SlashGroup, string> = {
  blocks: '基础块',
  insert: '插入内容',
  mindmap: '思维导图',
}

function replaceRange(
  editor: Editor,
  range: SlashRange,
  action: (editor: Editor) => void,
) {
  editor.chain().focus().deleteRange(range).run()
  action(editor)
}

/** Dispatch the existing toolbar image dialog without coupling to its component state. */
function requestImageDialog() {
  window.dispatchEvent(new CustomEvent('opentypora-open-image-dialog'))
}

export const SLASH_COMMANDS: SlashCommand[] = [
  {
    id: 'paragraph',
    title: '正文',
    subtitle: '普通段落文本',
    icon: 'type',
    group: 'blocks',
    keywords: ['text', 'paragraph', 'p', '正文', '段落', '普通文本'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().setParagraph().run()),
  },
  {
    id: 'heading-1',
    title: '标题 1',
    subtitle: '一级标题',
    icon: 'heading',
    group: 'blocks',
    keywords: ['h1', 'heading', 'title', '标题', '一级标题', '大标题'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().setHeading({ level: 1 }).run()),
  },
  {
    id: 'heading-2',
    title: '标题 2',
    subtitle: '二级标题',
    icon: 'heading',
    group: 'blocks',
    keywords: ['h2', 'heading', 'title', '标题', '二级标题', '中标题'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().setHeading({ level: 2 }).run()),
  },
  {
    id: 'heading-3',
    title: '标题 3',
    subtitle: '三级标题',
    icon: 'heading',
    group: 'blocks',
    keywords: ['h3', 'heading', 'title', '标题', '三级标题', '小标题'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().setHeading({ level: 3 }).run()),
  },
  {
    id: 'bullet-list',
    title: '无序列表',
    subtitle: '项目符号列表',
    icon: 'list',
    group: 'blocks',
    keywords: ['ul', 'bullet', 'list', '无序列表', '项目符号', '列表'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().toggleBulletList().run()),
  },
  {
    id: 'ordered-list',
    title: '有序列表',
    subtitle: '数字编号列表',
    icon: 'ordered-list',
    group: 'blocks',
    keywords: ['ol', 'ordered', 'number', 'list', '有序列表', '编号列表', '列表'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().toggleOrderedList().run()),
  },
  {
    id: 'task-list',
    title: '任务列表',
    subtitle: '可勾选的待办事项',
    icon: 'checklist',
    group: 'blocks',
    keywords: ['todo', 'task', 'checkbox', '任务列表', '待办', '清单'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().toggleTaskList().run()),
  },
  {
    id: 'blockquote',
    title: '引用',
    subtitle: '引用段落',
    icon: 'quote',
    group: 'blocks',
    keywords: ['quote', 'blockquote', '引用', '块引用'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().toggleBlockquote().run()),
  },
  {
    id: 'code-block',
    title: '代码块',
    subtitle: '带语法高亮的代码',
    icon: 'code-block',
    group: 'blocks',
    keywords: ['code', 'codeblock', '代码', '代码块'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().toggleCodeBlock().run()),
  },
  {
    id: 'horizontal-rule',
    title: '分割线',
    subtitle: '水平分隔线',
    icon: 'minus',
    group: 'blocks',
    keywords: ['hr', 'divider', 'rule', '分割线', '分隔线', '横线'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) => ed.chain().focus().setHorizontalRule().run()),
  },
  {
    id: 'table',
    title: '表格',
    subtitle: '插入 3×3 表格',
    icon: 'table',
    group: 'insert',
    keywords: ['table', 'grid', '表格'],
    apply: (editor, range) =>
      replaceRange(editor, range, (ed) =>
        ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      ),
  },
  {
    id: 'image',
    title: '图片',
    subtitle: '插入网络图片或本地图片',
    icon: 'image',
    group: 'insert',
    keywords: ['image', 'img', 'picture', '图片', '插入图片'],
    apply: (editor, range) => {
      replaceRange(editor, range, () => {
        requestImageDialog()
      })
    },
  },
  {
    id: 'math-inline',
    title: '行内公式',
    subtitle: '在行内插入 KaTeX 公式',
    icon: 'math',
    group: 'insert',
    keywords: ['math', 'formula', 'latex', 'inline', '公式', '行内公式'],
    apply: (editor, range) => {
      replaceRange(editor, range, () => openMathDialog('inline'))
    },
  },
  {
    id: 'math-block',
    title: '公式块',
    subtitle: '插入独立的块级公式',
    icon: 'formula-block',
    group: 'insert',
    keywords: ['math', 'formula', 'latex', 'block', '公式', '公式块'],
    apply: (editor, range) => {
      replaceRange(editor, range, () => openMathDialog('block'))
    },
  },
  {
    id: 'mermaid',
    title: 'Mermaid 图表',
    subtitle: '流程图、时序图等图表',
    icon: 'diagram',
    group: 'insert',
    keywords: ['mermaid', 'diagram', 'chart', '图表', '流程图', '时序图'],
    apply: (editor, range) => replaceRange(editor, range, () => insertMermaidDiagram()),
  },
  {
    id: 'toc',
    title: '目录',
    subtitle: '自动生成文档目录',
    icon: 'toc',
    group: 'insert',
    keywords: ['toc', 'catalog', 'contents', '目录'],
    apply: (editor, range) => replaceRange(editor, range, () => insertTableOfContents()),
  },
  {
    id: 'footnote',
    title: '脚注',
    subtitle: '插入脚注引用与定义',
    icon: 'footnote',
    group: 'insert',
    keywords: ['footnote', 'note', '脚注'],
    apply: (editor, range) => replaceRange(editor, range, () => insertFootnote()),
  },
  {
    id: 'xmind-embed',
    title: '嵌入 XMind 导图',
    subtitle: '通过相对路径引用 .xmind 文件',
    icon: 'mindmap-embed',
    group: 'mindmap',
    keywords: ['xmind', 'mindmap', 'embed', '导图', '思维导图', '嵌入'],
    apply: (editor, range) => {
      replaceRange(editor, range, () => {
        void insertXmindFileEmbed()
      })
    },
  },
  {
    id: 'xmind-image',
    title: 'XMind 导图图片',
    subtitle: '一键渲染为 PNG 插入文档',
    icon: 'mindmap-image',
    group: 'mindmap',
    keywords: ['xmind', 'mindmap', 'image', 'png', '导图', '思维导图', '图片'],
    apply: (editor, range) => {
      replaceRange(editor, range, () => {
        void insertXmindImage()
      })
    },
  },
]

export function filterSlashCommands(query: string): SlashCommand[] {
  const q = query.trim().toLowerCase()
  if (!q) return SLASH_COMMANDS
  const terms = q.split(/\s+/).filter(Boolean)
  return SLASH_COMMANDS.filter((command) => {
    const haystack = [
      command.id,
      command.title,
      command.subtitle ?? '',
      ...command.keywords,
    ]
      .join(' ')
      .toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}
