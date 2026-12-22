<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { open as openDialog } from '@tauri-apps/plugin-dialog'
import { editorRef, sourceMode, toPosixPath, toggleSourceMode } from '../composables/useEditor'
import { openFile, saveFile, saveFileAs } from '../composables/useFiles'
import { isDark, toggleTheme } from '../composables/useTheme'
import { openFind } from '../composables/useSearch'
import { exportHtml, exportPdf } from '../composables/useExport'
import { openSettings } from '../composables/useSettings'
import { showToast } from '../composables/useToast'
import { useEditorStore } from '../stores/editor'

const IMAGE_FILTERS = [
  { name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'] },
]

const tick = ref(0)
let bound: ((...args: unknown[]) => void) | null = null
const store = useEditorStore()
const showExportMenu = ref(false)

function closeExportMenu() {
  showExportMenu.value = false
}

onMounted(() => {
  bound = () => {
    tick.value++
  }
  editorRef.value?.on('transaction', bound)
  document.addEventListener('click', closeExportMenu)
})
onUnmounted(() => {
  if (bound) editorRef.value?.off('transaction', bound)
  document.removeEventListener('click', closeExportMenu)
})

function active(name: string, args?: Record<string, unknown>): boolean {
  void tick.value
  return editorRef.value?.isActive(name, args) ?? false
}

function run(action: (editor: NonNullable<typeof editorRef.value>) => void) {
  const editor = editorRef.value
  if (!editor) return
  action(editor)
  tick.value++
}

function setLink() {
  const editor = editorRef.value
  if (!editor) return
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
</script>

<template>
  <div
    data-print="hide"
    class="flex h-10 shrink-0 items-center gap-1 border-b border-border bg-background px-3"
  >
    <button class="tool-btn" title="打开 (Ctrl+O)" @click="openFile">打开</button>
    <button class="tool-btn" title="保存 (Ctrl+S)" @click="saveFile">保存</button>
    <button class="tool-btn" title="另存为 (Ctrl+Shift+S)" @click="saveFileAs">另存为</button>

    <template v-if="!sourceMode">
      <span class="mx-1 h-4 w-px bg-border"></span>

      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('bold') }"
        title="粗体 (Ctrl+B)"
        @click="run((e) => e.chain().focus().toggleBold().run())"
      >
        <b>B</b>
      </button>
      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('italic') }"
        title="斜体 (Ctrl+I)"
        @click="run((e) => e.chain().focus().toggleItalic().run())"
      >
        <i>I</i>
      </button>
      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('strike') }"
        title="删除线"
        @click="run((e) => e.chain().focus().toggleStrike().run())"
      >
        <s>S</s>
      </button>
      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('code') }"
        title="行内代码"
        @click="run((e) => e.chain().focus().toggleCode().run())"
      >
        &lt;/&gt;
      </button>

      <span class="mx-1 h-4 w-px bg-border"></span>

      <select
        class="tool-btn heading-select"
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

      <span class="mx-1 h-4 w-px bg-border"></span>

      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('bulletList') }"
        title="无序列表"
        @click="run((e) => e.chain().focus().toggleBulletList().run())"
      >
        • 列表
      </button>
      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('orderedList') }"
        title="有序列表"
        @click="run((e) => e.chain().focus().toggleOrderedList().run())"
      >
        1. 列表
      </button>
      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('taskList') }"
        title="任务列表"
        @click="run((e) => e.chain().focus().toggleTaskList().run())"
      >
        任务
      </button>
      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('blockquote') }"
        title="引用"
        @click="run((e) => e.chain().focus().toggleBlockquote().run())"
      >
        引用
      </button>
      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('codeBlock') }"
        title="代码块"
        @click="run((e) => e.chain().focus().toggleCodeBlock().run())"
      >
        代码块
      </button>
      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': active('link') }"
        title="链接 (Ctrl+点击打开)"
        @click="setLink"
      >
        链接
      </button>
      <button
        class="tool-btn"
        title="分割线"
        @click="run((e) => e.chain().focus().setHorizontalRule().run())"
      >
        —
      </button>
      <button
        class="tool-btn"
        title="插入表格"
        @click="
          run((e) =>
            e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
          )
        "
      >
        表格
      </button>
      <button class="tool-btn" title="插入图片（也支持直接粘贴图片）" @click="openImageDialog">
        图片
      </button>
    </template>

    <div class="ml-auto flex items-center gap-1">
      <button class="tool-btn" title="查找与替换 (Ctrl+F / Ctrl+H)" @click="openFind('find')">
        查找
      </button>
      <div class="relative">
        <button
          class="tool-btn"
          title="导出文档"
          @click.stop="showExportMenu = !showExportMenu"
        >
          导出 ▾
        </button>
        <div
          v-if="showExportMenu"
          class="absolute right-0 top-full z-40 mt-1 w-36 rounded-md border border-border bg-background py-1 shadow-lg"
          @click.stop
        >
          <button
            type="button"
            class="block w-full px-3 py-1.5 text-left text-xs text-foreground hover:bg-panel"
            @click="runExportHtml"
          >
            导出为 HTML…
          </button>
          <button
            type="button"
            class="block w-full px-3 py-1.5 text-left text-xs text-foreground hover:bg-panel"
            @click="runExportPdf"
          >
            导出为 PDF / 打印
          </button>
        </div>
      </div>
      <button
        class="tool-btn"
        :class="{ 'tool-btn-active': sourceMode }"
        :title="sourceMode ? '切换到所见即所得 (Ctrl+/)' : '源码模式 (Ctrl+/)'"
        @click="toggleSourceMode"
      >
        {{ sourceMode ? '所见即所得' : '源码' }}
      </button>
      <button
        class="tool-btn"
        :title="isDark ? '切换到浅色主题' : '切换到深色主题'"
        @click="toggleTheme"
      >
        {{ isDark ? '浅色' : '深色' }}
      </button>
      <button class="tool-btn" title="设置与主题 (Ctrl+,)" @click="openSettings()">设置</button>
    </div>

    <div
      v-if="showImageDialog"
      class="fixed inset-0 z-50 flex items-start justify-center bg-black/30 pt-24"
      @click.self="closeImageDialog"
      @keydown="onDialogKeydown"
    >
      <div class="w-[420px] rounded-lg border border-border bg-panel p-4 shadow-xl">
        <h2 class="text-sm font-medium text-foreground">插入图片</h2>
        <div class="mt-3">
          <label class="text-xs text-muted" for="image-src-input">图片地址</label>
          <input
            id="image-src-input"
            ref="imageInput"
            v-model="imageSrc"
            type="text"
            class="dialog-input mt-1"
            placeholder="https://example.com/image.png"
          />
        </div>
        <div class="mt-3">
          <label class="text-xs text-muted" for="image-alt-input">替代文字（可选）</label>
          <input
            id="image-alt-input"
            v-model="imageAlt"
            type="text"
            class="dialog-input mt-1"
            placeholder="图片描述"
          />
        </div>
        <div class="mt-4 flex items-center justify-between">
          <button
            type="button"
            class="dialog-btn"
            :disabled="!isTauri()"
            :title="isTauri() ? '选择本地图片' : '仅桌面端可用'"
            @click="pickLocalImage"
          >
            选择本地图片…
          </button>
          <div class="flex items-center gap-2">
            <button type="button" class="tool-btn" @click="closeImageDialog">取消</button>
            <button
              type="button"
              class="dialog-btn-primary"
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
.tool-btn {
  display: inline-flex;
  height: 1.75rem;
  min-width: 1.75rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.375rem;
  padding: 0 0.5rem;
  font-size: 0.75rem;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.tool-btn:hover {
  background: var(--panel);
  color: var(--foreground);
}
.tool-btn-active {
  background: var(--panel);
  color: var(--primary);
}
.heading-select {
  border: 0;
  background: transparent;
  cursor: pointer;
  text-align: center;
}
.heading-select:focus {
  outline: none;
}
.heading-select option {
  background: var(--background);
  color: var(--foreground);
}
.dialog-input {
  display: block;
  width: 100%;
  border-radius: 0.375rem;
  border: 1px solid var(--border);
  background: var(--background);
  padding: 0.5rem 0.75rem;
  font-size: 0.8125rem;
  color: var(--foreground);
  outline: none;
}
.dialog-input:focus {
  border-color: var(--primary);
}
.dialog-btn {
  border-radius: 0.375rem;
  border: 1px solid var(--border);
  padding: 0.375rem 0.75rem;
  font-size: 0.75rem;
  color: var(--foreground);
  transition: background-color 0.15s;
}
.dialog-btn:hover:not(:disabled) {
  background: var(--background);
}
.dialog-btn:disabled,
.dialog-btn-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dialog-btn-primary {
  border-radius: 0.375rem;
  background: var(--primary);
  padding: 0.375rem 0.875rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: #fff;
}
.dialog-btn-primary:hover:not(:disabled) {
  opacity: 0.9;
}
</style>
