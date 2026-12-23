<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { open as openDialog } from '@tauri-apps/plugin-dialog'
import { editorRef, sourceMode, toPosixPath, toggleSourceMode } from '../composables/useEditor'
import { openFile, saveFile, saveFileAs } from '../composables/useFiles'
import { isDark, toggleTheme } from '../composables/useTheme'
import { openFind } from '../composables/useSearch'
import {
  copyHtml,
  copyMarkdown,
  exportHtml,
  exportHtmlPlain,
  exportMarkdown,
  exportPdf,
  exportPlainText,
} from '../composables/useExport'
import { exportDocx } from '../composables/useDocxExport'
import {
  insertBlockMath,
  insertFootnote,
  insertInlineMath,
  insertMermaidDiagram,
  insertTableOfContents,
} from '../composables/useInsert'
import { isFullscreen, toggleFullscreen } from '../composables/useView'
import { showMindmapEditor } from '../composables/useMindmap'
import { startAddAnnotation } from '../composables/useAnnotations'
import { insertXmindFileEmbed, insertXmindImage } from '../composables/useXmindEmbed'
import { openTutorial } from '../composables/useTutorial'
import { openSettings, settings } from '../composables/useSettings'
import { showToast } from '../composables/useToast'
import { useEditorStore } from '../stores/editor'
import AppIcon from './AppIcon.vue'

const IMAGE_FILTERS = [
  { name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'] },
]

const CODE_LANGUAGES: Array<{ value: string; label: string }> = [
  { value: 'plaintext', label: '纯文本' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'json', label: 'JSON' },
  { value: 'python', label: 'Python' },
  { value: 'bash', label: 'Bash' },
  { value: 'shell', label: 'Shell' },
  { value: 'sql', label: 'SQL' },
  { value: 'java', label: 'Java' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'csharp', label: 'C#' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'yaml', label: 'YAML' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'xml', label: 'XML' },
  { value: 'diff', label: 'Diff' },
]

const tick = ref(0)
let bound: ((...args: unknown[]) => void) | null = null
const store = useEditorStore()
const showExportMenu = ref(false)

function closeExportMenu() {
  showExportMenu.value = false
}

function onOpenImageDialogEvent() {
  openImageDialog()
}

onMounted(() => {
  bound = () => {
    tick.value++
  }
  editorRef.value?.on('transaction', bound)
  document.addEventListener('click', closeExportMenu)
  window.addEventListener('opentypora-open-image-dialog', onOpenImageDialogEvent)
})
onUnmounted(() => {
  if (bound) editorRef.value?.off('transaction', bound)
  document.removeEventListener('click', closeExportMenu)
  window.removeEventListener('opentypora-open-image-dialog', onOpenImageDialogEvent)
})

function active(name: string, args?: Record<string, unknown>): boolean {
  void tick.value
  return editorRef.value?.isActive(name, args) ?? false
}

function run(action: (editor: NonNullable<typeof editorRef.value>) => void) {
  const editor = editorRef.value
  if (!editor) return
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  action(editor)
  tick.value++
}

function setLink() {
  const editor = editorRef.value
  if (!editor) return
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  const previous = editor.getAttributes('link').href as string | undefined
  const href = window.prompt('输入链接地址', previous ?? 'https://')
  if (href === null) return
  if (href.trim() === '') {
    editor.chain().focus().extendMarkRange('link').unsetLink().run()
  } else {
    editor.chain().focus().extendMarkRange('link').setLink({ href: href.trim() }).run()
  }
  tick.value++
}

function headingValue(): string {
  for (let level = 1; level <= 6; level++) {
    if (active('heading', { level })) return String(level)
  }
  return '0'
}

function onHeadingChange(event: Event) {
  const level = Number((event.target as HTMLSelectElement).value)
  run((editor) => {
    if (level === 0) editor.chain().focus().setParagraph().run()
    else editor.chain().focus().setHeading({ level: level as 1 | 2 | 3 | 4 | 5 | 6 }).run()
  })
}

function codeLanguageValue(): string {
  void tick.value
  const language = editorRef.value?.getAttributes('codeBlock').language
  return typeof language === 'string' ? language : ''
}

function onCodeLanguageChange(event: Event) {
  const language = (event.target as HTMLSelectElement).value
  run((editor) => {
    editor.chain().focus().updateAttributes('codeBlock', { language: language || null }).run()
  })
}

async function copyCodeBlock() {
  const editor = editorRef.value
  if (!editor) return
  const text = editor.state.selection.$from.parent.textContent
  try {
    await navigator.clipboard.writeText(text)
    showToast('已复制代码块', 'success')
  } catch {
    showToast('复制失败', 'error')
  }
}

const showImageDialog = ref(false)
const imageSrc = ref('')
const imageAlt = ref('')
const imageInput = ref<HTMLInputElement | null>(null)

function openImageDialog() {
  imageSrc.value = ''
  imageAlt.value = ''
  showImageDialog.value = true
  nextTick(() => imageInput.value?.focus())
}

function closeImageDialog() {
  showImageDialog.value = false
}

function insertImage(src: string, alt: string) {
  const editor = editorRef.value
  const value = src.trim()
  if (!editor || !value) return
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  editor.chain().focus().setImage({ src: value, alt: alt.trim() }).run()
  tick.value++
  closeImageDialog()
}

function submitImage() {
  insertImage(imageSrc.value, imageAlt.value)
}

function baseDirOfFile(path: string): string {
  const posix = toPosixPath(path)
  const parts = posix.split('/')
  parts.pop()
  let dir = parts.join('/')
  if (/^[a-zA-Z]:$/.test(dir)) dir += '/'
  if (dir === '' && posix.startsWith('/')) dir = '/'
  return dir
}

async function pickLocalImage() {
  if (!isTauri()) return
  const path = await openDialog({ filters: IMAGE_FILTERS, multiple: false })
  if (typeof path !== 'string') return
  const normalized = toPosixPath(path)
  const fallbackAlt = normalized.split('/').pop()?.replace(/\.[^.]+$/, '') ?? ''
  const alt = imageAlt.value.trim() || fallbackAlt
  const tab = store.activeTab
  if (tab?.path) {
    try {
      const dir = baseDirOfFile(tab.path)
      if (dir) {
        const relative = await invoke<string>('copy_attachment', {
          baseDir: dir,
          folder: 'assets',
          sourcePath: path,
        })
        insertImage(relative, alt)
        return
      }
    } catch (err) {
      showToast(`复制图片失败：${typeof err === 'string' ? err : String(err)}`, 'error')
    }
  }
  insertImage(normalized, alt)
}

function onDialogKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closeImageDialog()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    submitImage()
  }
}

async function runExportHtml() {
  showExportMenu.value = false
  await exportHtml()
}

async function runExportPdf() {
  showExportMenu.value = false
  await exportPdf()
}

async function runExportHtmlPlain() {
  showExportMenu.value = false
  await exportHtmlPlain()
}

async function runExportMarkdown() {
  showExportMenu.value = false
  await exportMarkdown()
}

async function runExportDocx() {
  showExportMenu.value = false
  await exportDocx()
}

async function runExportPlainText() {
  showExportMenu.value = false
  await exportPlainText()
}

async function runCopyMarkdown() {
  showExportMenu.value = false
  await copyMarkdown()
}

async function runCopyHtml() {
  showExportMenu.value = false
  await copyHtml()
}

function openPdfSettings() {
  showExportMenu.value = false
  openSettings('pdf')
}
</script>

<template>
  <div
    data-print="hide"
    class="flex h-12 shrink-0 items-center gap-1 border-b border-border bg-background px-2 md:h-11 md:px-3"
  >
    <div class="toolbar-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
      <div class="toolbar-group">
      <button class="icon-btn" title="打开 (Ctrl+O)" @click="openFile">
        <AppIcon name="folder-open" :size="16" />
      </button>
      <button class="icon-btn" title="保存 (Ctrl+S)" @click="saveFile">
        <AppIcon name="save" :size="16" />
      </button>
      <button class="icon-btn hide-xs" title="另存为 (Ctrl+Shift+S)" @click="saveFileAs">
        <AppIcon name="save-as" :size="16" />
      </button>
    </div>

    <template v-if="!sourceMode">
      <span class="toolbar-sep"></span>

      <div class="toolbar-group">
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('bold') }"
          title="粗体 (Ctrl+B)"
          @click="run((e) => e.chain().focus().toggleBold().run())"
        >
          <AppIcon name="bold" :size="15" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('italic') }"
          title="斜体 (Ctrl+I)"
          @click="run((e) => e.chain().focus().toggleItalic().run())"
        >
          <AppIcon name="italic" :size="15" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('strike') }"
          title="删除线"
          @click="run((e) => e.chain().focus().toggleStrike().run())"
        >
          <AppIcon name="strikethrough" :size="15" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('code') }"
          title="行内代码"
          @click="run((e) => e.chain().focus().toggleCode().run())"
        >
          <AppIcon name="code" :size="15" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('underline') }"
          title="下划线 (Ctrl+U)"
          @click="run((e) => e.chain().focus().toggleUnderline().run())"
        >
          <AppIcon name="underline" :size="15" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('highlight') }"
          title="高亮 (==文字==)"
          @click="run((e) => e.chain().focus().toggleHighlight().run())"
        >
          <AppIcon name="highlight" :size="15" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('superscript') }"
          title="上标 (^文字^)"
          @click="run((e) => e.chain().focus().toggleSuperscript().run())"
        >
          <AppIcon name="superscript" :size="15" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('subscript') }"
          title="下标 (~文字~)"
          @click="run((e) => e.chain().focus().toggleSubscript().run())"
        >
          <AppIcon name="subscript" :size="15" />
        </button>
      </div>

      <span class="toolbar-sep"></span>

      <div class="relative flex items-center">
        <AppIcon
          name="heading"
          :size="14"
          class="pointer-events-none absolute left-2.5 text-muted"
        />
        <select
          class="tool-select"
          :value="headingValue()"
          title="标题级别"
          aria-label="标题级别"
          @change="onHeadingChange"
        >
          <option value="0">正文</option>
          <option v-for="level in [1, 2, 3, 4, 5, 6]" :key="level" :value="String(level)">
            H{{ level }}
          </option>
        </select>
      </div>

      <span class="toolbar-sep"></span>

      <div class="toolbar-group">
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('bulletList') }"
          title="无序列表"
          @click="run((e) => e.chain().focus().toggleBulletList().run())"
        >
          <AppIcon name="list" :size="16" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('orderedList') }"
          title="有序列表"
          @click="run((e) => e.chain().focus().toggleOrderedList().run())"
        >
          <AppIcon name="ordered-list" :size="16" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('taskList') }"
          title="任务列表"
          @click="run((e) => e.chain().focus().toggleTaskList().run())"
        >
          <AppIcon name="checklist" :size="16" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('blockquote') }"
          title="引用"
          @click="run((e) => e.chain().focus().toggleBlockquote().run())"
        >
          <AppIcon name="quote" :size="15" />
        </button>
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('codeBlock') }"
          title="代码块"
          @click="run((e) => e.chain().focus().toggleCodeBlock().run())"
        >
          <AppIcon name="code-block" :size="16" />
        </button>
      </div>

      <div v-if="active('codeBlock')" class="relative flex items-center">
        <select
          class="tool-select"
          :value="codeLanguageValue()"
          title="代码语言"
          aria-label="代码语言"
          @change="onCodeLanguageChange"
        >
          <option value="">自动 / 无语言</option>
          <option
            v-if="codeLanguageValue() && !CODE_LANGUAGES.some((l) => l.value === codeLanguageValue())"
            :value="codeLanguageValue()"
          >
            {{ codeLanguageValue() }}
          </option>
          <option v-for="lang in CODE_LANGUAGES" :key="lang.value" :value="lang.value">
            {{ lang.label }}
          </option>
        </select>
        <button class="icon-btn" title="复制代码块内容" @click="copyCodeBlock">
          <AppIcon name="copy" :size="14" />
        </button>
      </div>

      <span class="toolbar-sep"></span>

      <div class="toolbar-group">
        <button
          class="icon-btn"
          :class="{ 'tool-btn-active': active('link') }"
          title="链接 (Ctrl+点击打开)"
          @click="setLink"
        >
          <AppIcon name="link" :size="15" />
        </button>
        <button
          class="icon-btn"
          title="分割线"
          @click="run((e) => e.chain().focus().setHorizontalRule().run())"
        >
          <AppIcon name="minus" :size="16" />
        </button>
        <button
          class="icon-btn"
          title="插入表格"
          @click="
            run((e) =>
              e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
            )
          "
        >
          <AppIcon name="table" :size="16" />
        </button>
        <button class="icon-btn" title="插入图片（也支持粘贴与拖拽图片）" @click="openImageDialog">
          <AppIcon name="image" :size="16" />
        </button>
        <button class="icon-btn" title="插入行内公式 ($...$)" @click="insertInlineMath">
          <AppIcon name="math" :size="16" />
        </button>
        <button class="icon-btn" title="插入公式块 ($$...$$)" @click="insertBlockMath">
          <AppIcon name="formula-block" :size="16" />
        </button>
        <button class="icon-btn" title="插入 Mermaid 图表" @click="insertMermaidDiagram">
          <AppIcon name="diagram" :size="16" />
        </button>
        <button class="icon-btn" title="插入目录 (TOC)" @click="insertTableOfContents">
          <AppIcon name="toc" :size="16" />
        </button>
        <button class="icon-btn" title="插入脚注" @click="insertFootnote">
          <AppIcon name="footnote" :size="16" />
        </button>
        <button
          class="icon-btn"
          title="添加批注（先选中文字，Ctrl+Alt+M）"
          @click="startAddAnnotation"
        >
          <AppIcon name="annotation" :size="16" />
        </button>
        <button
          class="icon-btn"
          title="嵌入 XMind 思维导图文件（相对路径）"
          @click="insertXmindFileEmbed"
        >
          <AppIcon name="mindmap-embed" :size="16" />
        </button>
        <button
          class="icon-btn"
          title="一键插入 XMind 思维导图图片（PNG）"
          @click="insertXmindImage"
        >
          <AppIcon name="mindmap-image" :size="16" />
        </button>
      </div>
    </template>
    </div>

    <div class="flex shrink-0 items-center gap-1 border-l border-border pl-1.5 md:pl-2">
      <button class="icon-btn" title="查找与替换 (Ctrl+F / Ctrl+H)" @click="openFind('find')">
        <AppIcon name="search" :size="16" />
      </button>
      <div class="relative">
        <button
          class="tool-pill"
          :class="{ 'tool-pill-active': showExportMenu }"
          title="导出文档"
          @click.stop="showExportMenu = !showExportMenu"
        >
          <AppIcon name="download" :size="15" />
          <span class="hidden sm:inline">导出</span>
          <span class="hidden sm:inline-flex">
            <AppIcon name="chevron-down" :size="12" />
          </span>
        </button>
        <div
          v-if="showExportMenu"
          class="export-menu absolute right-0 top-full z-40 mt-1.5 w-48 rounded-xl border border-border bg-background p-1.5 shadow-2xl"
          @click.stop
        >
          <button type="button" class="export-menu-item" @click="runExportHtml">
            <AppIcon name="file" :size="15" />
            <span>导出为 HTML（带样式）…</span>
          </button>
          <button type="button" class="export-menu-item" @click="runExportHtmlPlain">
            <AppIcon name="file" :size="15" />
            <span>导出为 HTML（无样式）…</span>
          </button>
          <button type="button" class="export-menu-item" @click="runExportDocx">
            <AppIcon name="file" :size="15" />
            <span>导出为 Word (.docx)…</span>
          </button>
          <button type="button" class="export-menu-item" @click="runExportPdf">
            <AppIcon name="download" :size="15" />
            <span>导出为 PDF / 打印</span>
          </button>
          <button type="button" class="export-menu-item" @click="runExportMarkdown">
            <AppIcon name="file" :size="15" />
            <span>导出为 Markdown…</span>
          </button>
          <button type="button" class="export-menu-item" @click="runExportPlainText">
            <AppIcon name="file" :size="15" />
            <span>导出为纯文本…</span>
          </button>
          <button type="button" class="export-menu-item" @click="openPdfSettings">
            <AppIcon name="settings" :size="15" />
            <span>PDF 导出设置…</span>
          </button>
          <div class="my-1 border-t border-border"></div>
          <button type="button" class="export-menu-item" @click="runCopyMarkdown">
            <AppIcon name="copy" :size="15" />
            <span>复制为 Markdown</span>
          </button>
          <button type="button" class="export-menu-item" @click="runCopyHtml">
            <AppIcon name="copy" :size="15" />
            <span>复制为 HTML</span>
          </button>
        </div>
      </div>
      <button
        class="tool-pill"
        :class="{ 'tool-pill-active': sourceMode }"
        :title="sourceMode ? '切换到所见即所得 (Ctrl+/)' : '源码模式 (Ctrl+/)'"
        @click="toggleSourceMode"
      >
        <AppIcon name="code-block" :size="15" />
        <span class="hidden sm:inline">{{ sourceMode ? '所见即所得' : '源码' }}</span>
      </button>
      <button
        class="icon-btn"
        title="使用教程（Markdown / Mermaid）"
        @click="openTutorial('markdown')"
      >
        <AppIcon name="book-open" :size="16" />
      </button>
      <button
        class="icon-btn"
        title="思维导图（XMind 风格）"
        @click="showMindmapEditor"
      >
        <AppIcon name="mindmap" :size="16" />
      </button>
      <button
        class="icon-btn"
        :title="isFullscreen ? '退出全屏 (F11)' : '进入全屏 (F11)'"
        @click="toggleFullscreen"
      >
        <AppIcon name="fullscreen" :size="16" />
      </button>
      <button
        class="icon-btn"
        :title="isDark ? '切换到浅色主题' : '切换到深色主题'"
        @click="toggleTheme"
      >
        <AppIcon :name="isDark ? 'sun' : 'moon'" :size="16" />
      </button>
      <button class="icon-btn" title="设置与主题 (Ctrl+,)" @click="openSettings()">
        <AppIcon name="settings" :size="16" />
      </button>
    </div>

    <div
      v-if="showImageDialog"
      class="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-24 backdrop-blur-sm"
      @click.self="closeImageDialog"
      @keydown="onDialogKeydown"
    >
      <div class="w-full max-w-[420px] rounded-2xl border border-border bg-background p-5 shadow-2xl">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span
              class="flex size-8 items-center justify-center rounded-lg"
              style="background: var(--primary-soft); color: var(--primary)"
            >
              <AppIcon name="image" :size="16" />
            </span>
            <h2 class="text-sm font-semibold text-foreground">插入图片</h2>
          </div>
          <button class="icon-btn" title="关闭" @click="closeImageDialog">
            <AppIcon name="x" :size="15" />
          </button>
        </div>
        <div class="mt-4">
          <label class="text-xs font-medium text-muted" for="image-src-input">图片地址</label>
          <input
            id="image-src-input"
            ref="imageInput"
            v-model="imageSrc"
            type="text"
            class="input-base mt-1.5"
            placeholder="https://example.com/image.png"
          />
        </div>
        <div class="mt-3">
          <label class="text-xs font-medium text-muted" for="image-alt-input">替代文字（可选）</label>
          <input
            id="image-alt-input"
            v-model="imageAlt"
            type="text"
            class="input-base mt-1.5"
            placeholder="图片描述"
          />
        </div>
        <div class="mt-5 flex items-center justify-between">
          <button
            type="button"
            class="btn-base"
            :disabled="!isTauri()"
            :title="isTauri() ? '选择本地图片' : '仅桌面端可用'"
            @click="pickLocalImage"
          >
            <AppIcon name="folder-open" :size="14" />
            <span>选择本地图片…</span>
          </button>
          <div class="flex items-center gap-2">
            <button type="button" class="btn-base" @click="closeImageDialog">取消</button>
            <button
              type="button"
              class="btn-base btn-primary"
              :disabled="!imageSrc.trim()"
              @click="submitImage"
            >
              插入
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.toolbar-group {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
}
.toolbar-scroll {
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.toolbar-scroll::-webkit-scrollbar {
  display: none;
}
.toolbar-sep {
  width: 1px;
  height: 18px;
  margin: 0 6px;
  flex-shrink: 0;
  background: var(--border);
}
.icon-btn {
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s, transform 0.1s;
}
.icon-btn:hover {
  background: var(--panel);
  color: var(--foreground);
}
.icon-btn:active {
  transform: scale(0.96);
}
.tool-btn-active {
  background: var(--primary-soft);
  color: var(--primary);
}
.tool-btn-active:hover {
  background: var(--primary-soft);
  color: var(--primary);
}
.tool-pill {
  display: inline-flex;
  height: 30px;
  align-items: center;
  gap: 5px;
  border-radius: 8px;
  border: 1px solid transparent;
  padding: 0 9px;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}
.tool-pill:hover {
  background: var(--panel);
  color: var(--foreground);
}
.tool-pill-active {
  background: var(--primary-soft);
  color: var(--primary);
}
.tool-select {
  appearance: none;
  height: 30px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  padding: 0 8px 0 28px;
  font-size: 12px;
  font-weight: 500;
  color: var(--foreground);
  cursor: pointer;
  outline: none;
  transition: background-color 0.15s;
}
.tool-select:hover {
  background: var(--panel);
}
.tool-select:focus {
  box-shadow: 0 0 0 3px var(--primary-ring);
}
.tool-select option {
  background: var(--background);
  color: var(--foreground);
}
.export-menu {
  animation: panel-in 0.16s cubic-bezier(0.16, 1, 0.3, 1);
}
.export-menu-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  border-radius: 8px;
  padding: 7px 9px;
  font-size: 12px;
  color: var(--foreground);
  transition: background-color 0.15s;
}
.export-menu-item:hover {
  background: var(--panel);
}
@media (max-width: 639px) {
  .hide-xs {
    display: none;
  }
}
@media (max-width: 767px) {
  .icon-btn {
    width: 34px;
    height: 34px;
  }
  .tool-pill {
    height: 34px;
    min-width: 34px;
    justify-content: center;
    padding: 0 7px;
  }
  .tool-select {
    height: 34px;
  }
  .toolbar-sep {
    margin: 0 4px;
  }
}
</style>