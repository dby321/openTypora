import { ref } from 'vue'
import { useEditorStore } from '../stores/editor'
import { editorRef, toggleSourceMode } from './useEditor'
import { closeTab, newFile, openFile, saveFile, saveFileAs } from './useFiles'
import { openSettings, settings } from './useSettings'
import { toggleTheme } from './useTheme'
import { openFind } from './useSearch'
import { exportHtml, exportPdf } from './useExport'
import { pickWorkspaceFolder } from './useWorkspace'
import { runSync } from './useSync'
import { openUpdateDialog } from './useUpdate'
import { showToast } from './useToast'

export interface CommandItem {
  id: string
  title: string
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
  { id: 'new-file', title: '新建文档', hint: 'Ctrl+N', run: () => newFile() },
  {
    id: 'open-file',
    title: '打开文件…',
    hint: 'Ctrl+O',
    keywords: 'open',
    run: () => void openFile(),
  },
  {
    id: 'open-folder',
    title: '打开工作区文件夹…',
    keywords: 'workspace folder',
    run: () => void pickWorkspaceFolder(),
  },
  { id: 'save', title: '保存', hint: 'Ctrl+S', run: () => void saveFile() },
  { id: 'save-as', title: '另存为…', hint: 'Ctrl+Shift+S', run: () => void saveFileAs() },
  {
    id: 'close-tab',
    title: '关闭当前标签页',
    hint: 'Ctrl+W',
    run: () => {
      const store = useEditorStore()
      if (store.activeTab) void closeTab(store.activeTab.id)
    },
  },
  { id: 'find', title: '查找', hint: 'Ctrl+F', run: () => openFind('find') },
  { id: 'replace', title: '查找与替换', hint: 'Ctrl+H', run: () => openFind('replace') },
  { id: 'source', title: '切换源码模式', hint: 'Ctrl+/', run: () => toggleSourceMode() },
  { id: 'theme', title: '切换浅色 / 深色', run: () => toggleTheme() },
  {
    id: 'appearance',
    title: '选择主题与外观设置…',
    keywords: 'theme appearance',
    run: () => openSettings('appearance'),
  },
  { id: 'settings', title: '打开设置', hint: 'Ctrl+,', run: () => openSettings() },
  {
    id: 'sync',
    title: '云同步：立即同步',
    keywords: 'sync webdav',
    run: () => void runSync(),
  },
  {
    id: 'sync-settings',
    title: '配置 WebDAV 云同步…',
    keywords: 'sync webdav',
    run: () => openSettings('sync'),
  },
  { id: 'update', title: '检查更新…', keywords: 'update release', run: () => openUpdateDialog() },
  { id: 'export-html', title: '导出为 HTML…', keywords: 'export html', run: () => void exportHtml() },
  {
    id: 'export-pdf',
    title: '导出为 PDF / 打印…',
    keywords: 'export pdf print',
    run: () => void exportPdf(),
  },
  {
    id: 'pdf-settings',
    title: 'PDF 导出设置（纸张 / 页边距）…',
    keywords: 'export pdf page margin print',
    run: () => openSettings('pdf'),
  },
  {
    id: 'focus',
    title: '切换专注模式',
    keywords: 'focus mode',
    run: () => {
      settings.focusMode = !settings.focusMode
      showToast(settings.focusMode ? '已开启专注模式' : '已关闭专注模式')
    },
  },
  {
    id: 'typewriter',
    title: '切换打字机模式',
    keywords: 'typewriter mode',
    run: () => {
      settings.typewriterMode = !settings.typewriterMode
      showToast(settings.typewriterMode ? '已开启打字机模式' : '已关闭打字机模式')
    },
  },
  {
    id: 'table',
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
    title: '插入任务列表',
    keywords: 'task todo checkbox',
    run: () => editorRef.value?.chain().focus().toggleTaskList().run(),
  },
]