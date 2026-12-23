import { ref } from 'vue'
import { useEditorStore } from '../stores/editor'
import { editorRef, sourceMode, sourceText, toggleSourceMode } from './useEditor'
import { closeTab, newFile, openFile, saveFile, saveFileAs } from './useFiles'
import { openSettings, settings } from './useSettings'
import { toggleTheme } from './useTheme'
import { openFind } from './useSearch'
import {
  copyHtml,
  copyMarkdown,
  copyPlainText,
  exportHtml,
  exportHtmlPlain,
  exportMarkdown,
  exportPdf,
  exportPlainText,
} from './useExport'
import { exportDocx } from './useDocxExport'
import { pickWorkspaceFolder } from './useWorkspace'
import { runSync } from './useSync'
import { openUpdateDialog } from './useUpdate'
import { showToast } from './useToast'
import {
  insertBlockMath,
  insertFootnote,
  insertInlineMath,
  insertMermaidDiagram,
  insertTableOfContents,
} from './useInsert'
import { isFullscreen, openNewWindow, resetZoom, toggleFullscreen, zoomIn, zoomOut } from './useView'
import {
  convertCurrentMarkdownToMindmap,
  openMindmapFile,
  openMindmapTemplate,
  showMindmapEditor,
} from './useMindmap'
import { showAnnotationsPanel, startAddAnnotation } from './useAnnotations'
import { insertXmindFileEmbed, insertXmindImage } from './useXmindEmbed'
import { openTutorial } from './useTutorial'
import { openPlugin, openPluginMarket } from './usePlugins'
import { openTerminal } from './useTerminal'

export function goToLine() {
  if (!sourceMode.value) {
    showToast('请先切换到源码模式 (Ctrl+/)', 'info')
    return
  }
  const raw = window.prompt('跳转到行号', '1')
  if (!raw) return
  const lineNumber = Math.max(1, Math.floor(Number(raw)))
  if (!Number.isFinite(lineNumber)) return
  const lines = sourceText.value.split('\n')
  const targetLine = Math.min(lineNumber, lines.length)
  let offset = 0
  for (let i = 0; i < targetLine - 1; i++) offset += lines[i].length + 1
  const textarea = document.getElementById('source-editor') as HTMLTextAreaElement | null
  if (!textarea) return
  textarea.focus()
  const end = Math.min(offset + (lines[targetLine - 1]?.length ?? 0), textarea.value.length)
  textarea.setSelectionRange(offset, end)
  textarea.scrollTop = Math.max(0, (targetLine - 1) * 24 - textarea.clientHeight / 2)
  window.dispatchEvent(new CustomEvent('opentypora-caret'))
}

function toggleReadOnly() {
  settings.readOnly = !settings.readOnly
  showToast(settings.readOnly ? '已开启只读模式' : '已退出只读模式')
}

export interface CommandItem {
  id: string
  title: string
  icon: string
  hint?: string
  keywords?: string
  run: () => void | Promise<void>
}

export const paletteOpen = ref(false)
export const paletteMode = ref<'files' | 'commands'>('commands')

export function openPalette(mode: 'files' | 'commands') {
  paletteMode.value = mode
  paletteOpen.value = true
}

export function closePalette() {
  paletteOpen.value = false
}

export const commandItems: CommandItem[] = [
  { id: 'new-file',
    icon: 'file-plus', title: '新建文档', hint: 'Ctrl+N', run: () => newFile() },
  {
    id: 'new-mindmap',
    icon: 'mindmap',
    title: '新建思维导图',
    keywords: 'mindmap xmind map 导图',
    run: () => openMindmapTemplate('blank'),
  },
  {
    id: 'open-mindmap',
    icon: 'mindmap',
    title: '打开 XMind 思维导图…',
    keywords: 'xmind mindmap open 导图',
    run: () => void openMindmapFile(),
  },
  {
    id: 'md-to-mindmap',
    icon: 'mindmap',
    title: '将当前文档转换为思维导图',
    keywords: 'markdown to mindmap 导图 转换',
    run: () => convertCurrentMarkdownToMindmap(),
  },
  {
    id: 'open-mindmap-editor',
    icon: 'mindmap',
    title: '打开思维导图编辑器',
    keywords: 'mindmap editor 导图',
    run: () => showMindmapEditor(),
  },
  {
    id: 'plugin-market',
    icon: 'puzzle',
    title: '打开插件市场',
    keywords: 'plugin market todo novel calendar 插件 市场 待办 小说 日历',
    run: () => openPluginMarket(),
  },
  {
    id: 'plugin-todo',
    icon: 'checklist',
    title: '打开插件：TODO 清单',
    keywords: 'plugin todo 待办 任务 清单',
    run: () => openPlugin('todo'),
  },
  {
    id: 'plugin-novel',
    icon: 'book-open',
    title: '打开插件：看小说',
    keywords: 'plugin novel reader 小说 阅读',
    run: () => openPlugin('novel'),
  },
  {
    id: 'plugin-calendar',
    icon: 'calendar',
    title: '打开插件：日历',
    keywords: 'plugin calendar 日历 日程',
    run: () => openPlugin('calendar'),
  },
  {
    id: 'ai-config',
    icon: 'key',
    title: '打开 AI 配置（Claude Code / Codex）',
    keywords: 'ai key api claude codex openai cc switch 配置 模型',
    run: () => openSettings('ai'),
  },
  {
    id: 'terminal',
    icon: 'terminal',
    title: '打开终端（运行 CLI 命令）',
    keywords: 'terminal shell cli command 终端 命令行',
    run: () => openTerminal(),
  },
  {
    id: 'tutorial-markdown',
    icon: 'book-open',
    title: '打开使用教程：Markdown 入门',
    keywords: 'tutorial help guide markdown 教程 帮助 入门',
    run: () => openTutorial('markdown'),
  },
  {
    id: 'tutorial-mermaid',
    icon: 'book-open',
    title: '打开使用教程：Mermaid 图表',
    keywords: 'tutorial help guide mermaid diagram 教程 帮助 图表',
    run: () => openTutorial('mermaid'),
  },
  {
    id: 'insert-xmind-embed',
    icon: 'mindmap-embed',
    title: '嵌入 XMind 思维导图文件（相对路径）…',
    keywords: 'xmind embed mindmap 嵌入 导图 相对路径',
    run: () => void insertXmindFileEmbed(),
  },
  {
    id: 'insert-xmind-image',
    icon: 'mindmap-image',
    title: '一键插入 XMind 思维导图图片（PNG）…',
    keywords: 'xmind image png mindmap 导图 图片 一键 插入',
    run: () => void insertXmindImage(),
  },
  {
    id: 'new-window',
    icon: 'file-plus',
    title: '新建窗口',
    hint: 'Ctrl+Shift+N',
    keywords: 'new window',
    run: () => openNewWindow(),
  },
  {
    id: 'open-file',
    icon: 'folder-open',
    title: '打开文件…',
    hint: 'Ctrl+O',
    keywords: 'open',
    run: () => void openFile(),
  },
  {
    id: 'open-folder',
    icon: 'folder-open',
    title: '打开工作区文件夹…',
    keywords: 'workspace folder',
    run: () => void pickWorkspaceFolder(),
  },
  { id: 'save',
    icon: 'save', title: '保存', hint: 'Ctrl+S', run: () => void saveFile() },
  { id: 'save-as',
    icon: 'save-as', title: '另存为…', hint: 'Ctrl+Shift+S', run: () => void saveFileAs() },
  {
    id: 'close-tab',
    icon: 'x',
    title: '关闭当前标签页',
    hint: 'Ctrl+W',
    run: () => {
      const store = useEditorStore()
      if (store.activeTab) void closeTab(store.activeTab.id)
    },
  },
  { id: 'find',
    icon: 'search', title: '查找', hint: 'Ctrl+F', run: () => openFind('find') },
  { id: 'replace',
    icon: 'replace', title: '查找与替换', hint: 'Ctrl+H', run: () => openFind('replace') },
  { id: 'source',
    icon: 'code-block', title: '切换源码模式', hint: 'Ctrl+/', run: () => toggleSourceMode() },
  { id: 'theme',
    icon: 'sun', title: '切换浅色 / 深色', run: () => toggleTheme() },
  {
    id: 'appearance',
    icon: 'palette',
    title: '选择主题与外观设置…',
    keywords: 'theme appearance',
    run: () => openSettings('appearance'),
  },
  { id: 'settings',
    icon: 'settings', title: '打开设置', hint: 'Ctrl+,', run: () => openSettings() },
  {
    id: 'sync',
    icon: 'cloud',
    title: '云同步：立即同步',
    keywords: 'sync webdav quark baidu 夸克 百度 云同步',
    run: () => void runSync(),
  },
  {
    id: 'sync-settings',
    icon: 'cloud',
    title: '配置云同步（WebDAV / 夸克 / 百度网盘）…',
    keywords: 'sync webdav quark baidu 夸克 百度 网盘 云同步',
    run: () => openSettings('sync'),
  },
  { id: 'update',
    icon: 'refresh', title: '检查更新…', keywords: 'update release', run: () => openUpdateDialog() },
  {
    id: 'export-pdf',
    icon: 'download',
    title: '导出为 PDF / 打印…',
    keywords: 'export pdf print',
    run: () => void exportPdf(),
  },
  {
    id: 'pdf-settings',
    icon: 'layout',
    title: 'PDF 导出设置（纸张 / 页边距）…',
    keywords: 'export pdf page margin print',
    run: () => openSettings('pdf'),
  },
  {
    id: 'focus',
    icon: 'focus',
    title: '切换专注模式',
    keywords: 'focus mode',
    run: () => {
      settings.focusMode = !settings.focusMode
      showToast(settings.focusMode ? '已开启专注模式' : '已关闭专注模式')
    },
  },
  {
    id: 'typewriter',
    icon: 'type',
    title: '切换打字机模式',
    keywords: 'typewriter mode',
    run: () => {
      settings.typewriterMode = !settings.typewriterMode
      showToast(settings.typewriterMode ? '已开启打字机模式' : '已关闭打字机模式')
    },
  },
  {
    id: 'table',
    icon: 'table',
    title: '插入表格（3×3）',
    keywords: 'table',
    run: () => {
      const editor = editorRef.value
      if (!editor) return
      if (editor.isActive('table')) {
        showToast('光标已在表格中')
        return
      }
      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
    },
  },
  {
    id: 'task',
    icon: 'checklist',
    title: '插入任务列表',
    keywords: 'task todo checkbox',
    run: () => editorRef.value?.chain().focus().toggleTaskList().run(),
  },
  {
    id: 'underline',
    icon: 'underline',
    title: '下划线',
    keywords: 'underline u',
    run: () => editorRef.value?.chain().focus().toggleUnderline().run(),
  },
  {
    id: 'highlight',
    icon: 'highlight',
    title: '高亮文字',
    keywords: 'highlight mark ==',
    run: () => editorRef.value?.chain().focus().toggleHighlight().run(),
  },
  {
    id: 'superscript',
    icon: 'superscript',
    title: '上标',
    keywords: 'superscript ^',
    run: () => editorRef.value?.chain().focus().toggleSuperscript().run(),
  },
  {
    id: 'subscript',
    icon: 'subscript',
    title: '下标',
    keywords: 'subscript ~',
    run: () => editorRef.value?.chain().focus().toggleSubscript().run(),
  },
  {
    id: 'math-inline',
    icon: 'math',
    title: '插入行内公式…',
    keywords: 'math formula latex katex',
    run: () => insertInlineMath(),
  },
  {
    id: 'math-block',
    icon: 'math',
    title: '插入公式块…',
    keywords: 'math formula latex katex block',
    run: () => insertBlockMath(),
  },
  {
    id: 'mermaid',
    icon: 'diagram',
    title: '插入 Mermaid 图表',
    keywords: 'mermaid diagram flowchart sequence',
    run: () => insertMermaidDiagram(),
  },
  {
    id: 'toc',
    icon: 'toc',
    title: '插入目录 (TOC)',
    keywords: 'toc table of contents 目录',
    run: () => insertTableOfContents(),
  },
  {
    id: 'footnote',
    icon: 'footnote',
    title: '插入脚注',
    keywords: 'footnote 脚注',
    run: () => insertFootnote(),
  },
  {
    id: 'annotate',
    icon: 'annotation',
    title: '添加批注…',
    hint: 'Ctrl+Alt+M',
    keywords: 'annotation comment 批注 评论 标注',
    run: () => startAddAnnotation(),
  },
  {
    id: 'annotations-panel',
    icon: 'annotation',
    title: '显示批注列表',
    keywords: 'annotation comments 批注 列表',
    run: () => showAnnotationsPanel(),
  },
  {
    id: 'copy-markdown',
    icon: 'copy',
    title: '复制为 Markdown',
    keywords: 'copy markdown clipboard',
    run: () => void copyMarkdown(),
  },
  {
    id: 'copy-html',
    icon: 'copy',
    title: '复制为 HTML',
    keywords: 'copy html clipboard',
    run: () => void copyHtml(),
  },
  {
    id: 'copy-text',
    icon: 'copy',
    title: '复制为纯文本',
    keywords: 'copy text plain clipboard',
    run: () => void copyPlainText(),
  },
  {
    id: 'export-html',
    icon: 'file',
    title: '导出为 HTML（带样式）…',
    keywords: 'export html styled',
    run: () => void exportHtml(),
  },
  {
    id: 'export-html-plain',
    icon: 'file',
    title: '导出为 HTML（无样式）…',
    keywords: 'export html plain',
    run: () => void exportHtmlPlain(),
  },
  {
    id: 'export-docx',
    icon: 'file',
    title: '导出为 Word (.docx)…',
    keywords: 'export docx word',
    run: () => void exportDocx(),
  },
  {
    id: 'export-markdown',
    icon: 'file',
    title: '导出为 Markdown…',
    keywords: 'export markdown',
    run: () => void exportMarkdown(),
  },
  {
    id: 'export-text',
    icon: 'file',
    title: '导出为纯文本…',
    keywords: 'export text txt',
    run: () => void exportPlainText(),
  },
  {
    id: 'fullscreen',
    icon: 'fullscreen',
    title: isFullscreen.value ? '退出全屏' : '进入全屏 (F11)',
    keywords: 'fullscreen f11',
    run: () => void toggleFullscreen(),
  },
  {
    id: 'zoom-in',
    icon: 'zoom-in',
    title: '放大界面 (Ctrl+=)',
    keywords: 'zoom in',
    run: () => void zoomIn(),
  },
  {
    id: 'zoom-out',
    icon: 'zoom-out',
    title: '缩小界面 (Ctrl+-)',
    keywords: 'zoom out',
    run: () => void zoomOut(),
  },
  {
    id: 'zoom-reset',
    icon: 'zoom-in',
    title: '重置缩放 (Ctrl+0)',
    keywords: 'zoom reset',
    run: () => void resetZoom(),
  },
  {
    id: 'go-to-line',
    icon: 'keyboard',
    title: '跳转到行… (源码模式)',
    keywords: 'go to line goto',
    run: () => goToLine(),
  },
  {
    id: 'read-only',
    icon: 'lock',
    title: settings.readOnly ? '退出只读模式' : '切换只读模式',
    keywords: 'read only lock 只读',
    run: () => toggleReadOnly(),
  },
]