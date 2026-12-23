<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMindmapStore } from '../../stores/mindmap'
import {
  closeMindmapEditor,
  convertMindmapToMarkdownTab,
  exportMindmapMarkdownFile,
  exportMindmapPdf,
  exportMindmapPngFile,
  exportMindmapSvgFile,
  mindmapOpen,
  openMindmapFile,
  saveMindmapFile,
} from '../../composables/useMindmap'
import { MINDMAP_TEMPLATES } from '../../mindmap/templates'
import { toggleFullscreen } from '../../composables/useView'
import { showToast } from '../../composables/useToast'
import {
  insertCurrentMindmapEmbed,
  insertCurrentMindmapImage,
} from '../../composables/useXmindEmbed'
import MindMapCanvas from './MindMapCanvas.vue'
import MindMapInspector from './MindMapInspector.vue'
import MindMapOutline from './MindMapOutline.vue'
import AppIcon from '../AppIcon.vue'
import type { Topic } from '../../mindmap/types'

const store = useMindmapStore()
const canvasRef = ref<InstanceType<typeof MindMapCanvas> | null>(null)
const outlineOpen = ref(true)
const inspectorOpen = ref(true)
const zenMode = ref(false)
const templatesOpen = ref(false)
const exportMenuOpen = ref(false)
const presentationOpen = ref(false)
const presentationIndex = ref(0)

const allTopics = computed<Topic[]>(() => {
  const list: Topic[] = []
  const walk = (topic: Topic) => {
    list.push(topic)
    for (const child of topic.children || []) walk(child)
  }
  walk(store.root)
  return list
})

const selectedTopic = computed<Topic | null>(() => store.selectedTopics[0] ?? null)

const presentationTopic = computed<Topic | null>(() => allTopics.value[presentationIndex.value] ?? null)
const presentationPath = computed(() => {
  const topic = presentationTopic.value
  if (!topic) return ''
  const chain: string[] = []
  let current: Topic | null = topic
  while (current) {
    chain.unshift(current.title || '主题')
    const entry = store.findEntry(current.id)
    current = entry?.parent ?? null
  }
  return chain.join('  /  ')
})

function refreshView() {
  nextTick(() => canvasRef.value?.fitView())
}

function toggleOutline() {
  outlineOpen.value = !outlineOpen.value
  refreshView()
}

function toggleInspector() {
  inspectorOpen.value = !inspectorOpen.value
  refreshView()
}

function toggleZen() {
  zenMode.value = !zenMode.value
  refreshView()
}

function openTemplates() {
  templatesOpen.value = true
}

function chooseTemplate(id: string) {
  store.newDocument(id)
  templatesOpen.value = false
  refreshView()
  showToast('已应用模板', 'success')
}

function addChildTopic() {
  store.addChild()
}

function addSiblingTopic() {
  store.addSibling()
}

function deleteSelectedTopic() {
  store.deleteSelected()
}

function moveSelected(dir: -1 | 1) {
  const id = store.selectedIds[0]
  if (id) store.moveSibling(id, dir)
}

function indentSelected() {
  const id = store.selectedIds[0]
  if (!id) return
  if (!store.indentTopic(id)) showToast('无法继续降级', 'info')
}

function outdentSelected() {
  const id = store.selectedIds[0]
  if (!id) return
  if (!store.outdentTopic(id)) showToast('无法继续升级', 'info')
}

function foldSelected() {
  const id = store.selectedIds[0]
  if (id) store.toggleCollapse(id)
}

function editSelected() {
  const id = store.selectedIds[0]
  if (id) store.setEditing(id)
}

function onOutlineFocus(id: string) {
  canvasRef.value?.focusNode(id)
}

function addSheet() {
  store.addSheet()
  refreshView()
}

function duplicateCurrentSheet() {
  const id = store.duplicateSheet(store.activeSheetId)
  if (id) refreshView()
}

function deleteCurrentSheet() {
  if (store.doc.sheets.length <= 1) return
  if (!window.confirm('确定删除当前画布吗？')) return
  store.deleteSheet(store.activeSheetId)
  refreshView()
}

function renameSheetPrompt(id: string, current: string) {
  const name = window.prompt('画布名称', current)
  if (name && name.trim()) store.renameSheet(id, name.trim())
}

function switchSheet(id: string) {
  store.switchSheet(id)
  refreshView()
}

async function onOpenFile() {
  await openMindmapFile()
  refreshView()
}

async function onSave() {
  await saveMindmapFile(false)
}

async function onSaveAs() {
  await saveMindmapFile(true)
}

function closeExportMenu() {
  exportMenuOpen.value = false
}

async function onExportSvg() {
  closeExportMenu()
  await exportMindmapSvgFile()
}
async function onExportPng() {
  closeExportMenu()
  await exportMindmapPngFile()
}
async function onExportPdf() {
  closeExportMenu()
  await exportMindmapPdf()
}
async function onExportMarkdown() {
  closeExportMenu()
  await exportMindmapMarkdownFile()
}
function onConvertMarkdownTab() {
  closeExportMenu()
  convertMindmapToMarkdownTab()
}
async function onInsertToDocImage() {
  closeExportMenu()
  await insertCurrentMindmapImage()
}
async function onInsertToDocEmbed() {
  closeExportMenu()
  await insertCurrentMindmapEmbed()
}

function openPresentation() {
  const selected = store.selectedIds[0]
  const idx = allTopics.value.findIndex((t) => t.id === selected)
  presentationIndex.value = Math.max(0, idx)
  presentationOpen.value = true
}

function closePresentation() {
  presentationOpen.value = false
}

function nextPresentation() {
  if (presentationIndex.value < allTopics.value.length - 1) presentationIndex.value++
}

function prevPresentation() {
  if (presentationIndex.value > 0) presentationIndex.value--
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function onWindowKeydown(event: KeyboardEvent) {
  if (!mindmapOpen.value) return
  if (presentationOpen.value) {
    if (event.key === 'Escape') {
      event.preventDefault()
      closePresentation()
    } else if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      nextPresentation()
    } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault()
      prevPresentation()
    }
    return
  }
  if (templatesOpen.value) {
    if (event.key === 'Escape') {
      event.preventDefault()
      templatesOpen.value = false
    }
    return
  }
  if (event.key === 'F11') {
    event.preventDefault()
    void toggleFullscreen()
    return
  }
  if (event.key === 'Escape') {
    if (exportMenuOpen.value) {
      closeExportMenu()
      return
    }
    if (zenMode.value) {
      zenMode.value = false
      refreshView()
      return
    }
    if (store.selectedRelationshipId || store.selectedBoundaryId || store.selectedSummaryId) {
      store.clearSelection()
      if (store.selectedIds.length === 0) store.selectTopic(store.root.id)
      return
    }
    if (store.editingId) {
      store.setEditing(null)
      return
    }
    return
  }
  if (isEditableTarget(event.target)) return
  const mod = event.ctrlKey || event.metaKey
  if (mod) {
    const key = event.key.toLowerCase()
    if (key === 's') {
      event.preventDefault()
      if (event.shiftKey) void onSaveAs()
      else void onSave()
      return
    }
    if (key === 'o') {
      event.preventDefault()
      void onOpenFile()
      return
    }
    if (key === 'z') {
      event.preventDefault()
      if (event.shiftKey) store.redo()
      else store.undo()
      return
    }
    if (key === 'y') {
      event.preventDefault()
      store.redo()
      return
    }
    if (key === 'c') {
      event.preventDefault()
      if (store.copySelected()) showToast('已复制主题', 'success')
      return
    }
    if (key === 'x') {
      event.preventDefault()
      store.cutSelected()
      return
    }
    if (key === 'v') {
      event.preventDefault()
      store.pasteTopic()
      return
    }
    if (key === '=' || key === '+') {
      event.preventDefault()
      canvasRef.value?.zoomIn()
      return
    }
    if (key === '-') {
      event.preventDefault()
      canvasRef.value?.zoomOut()
      return
    }
    if (key === '0') {
      event.preventDefault()
      canvasRef.value?.resetZoom()
      return
    }
    if (key === 'f') {
      event.preventDefault()
      canvasRef.value?.fitView()
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveSelected(-1)
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveSelected(1)
      return
    }
    return
  }

  if (event.key === 'Tab') {
    event.preventDefault()
    if (event.shiftKey) outdentSelected()
    else addChildTopic()
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    addSiblingTopic()
    return
  }
  if (event.key === 'F2') {
    event.preventDefault()
    editSelected()
    return
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    deleteSelectedTopic()
    return
  }
  if (event.key === ' ') {
    event.preventDefault()
    foldSelected()
    return
  }
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    const id = store.selectedIds[0]
    if (!id) return
    const list = allTopics.value
    const currentIdx = list.findIndex((t) => t.id === id)
    if (currentIdx < 0) return
    const nextIdx = event.key === 'ArrowUp' ? Math.max(0, currentIdx - 1) : Math.min(list.length - 1, currentIdx + 1)
    store.selectTopic(list[nextIdx].id)
    canvasRef.value?.focusNode(list[nextIdx].id)
    return
  }
  if (event.key === 'ArrowRight') {
    const id = store.selectedIds[0]
    if (!id) return
    event.preventDefault()
    const topic = store.findTopic(id)
    if (!topic) return
    if (topic.children.length > 0) {
      if (topic.collapsed) {
        store.setCollapsed(id, false)
      } else {
        const child = topic.children[0]
        store.selectTopic(child.id)
        canvasRef.value?.focusNode(child.id)
      }
    }
    return
  }
  if (event.key === 'ArrowLeft') {
    const id = store.selectedIds[0]
    if (!id) return
    event.preventDefault()
    const entry = store.findEntry(id)
    if (entry?.parent) {
      store.selectTopic(entry.parent.id)
      canvasRef.value?.focusNode(entry.parent.id)
    }
  }
}

function onDocumentClick() {
  if (exportMenuOpen.value) exportMenuOpen.value = false
}

watch(
  () => store.activeSheetId,
  () => {
    refreshView()
  },
)

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown)
  document.addEventListener('click', onDocumentClick)
  refreshView()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeydown)
  document.removeEventListener('click', onDocumentClick)
})
</script>

<template>
  <div class="mm-root" :class="{ 'mm-zen-mode': zenMode }" @click="onDocumentClick">
    <header v-if="!zenMode" class="mm-header" data-print="hide">
      <div class="mm-header-left">
        <button class="mm-header-btn" title="返回 Markdown 编辑器" @mousedown.prevent @click="closeMindmapEditor">
          <AppIcon name="chevron-left" :size="16" />
          <span class="hidden sm:inline">返回</span>
        </button>
        <div class="mm-title-block">
          <div class="mm-title-row">
            <AppIcon name="mindmap" :size="16" class="text-primary" />
            <input
              class="mm-title-input"
              :value="store.activeSheet.title"
              @change="store.renameSheet(store.activeSheetId, ($event.target as HTMLInputElement).value || '画布 1')"
            />
            <span class="mm-dirty-dot" :class="{ dirty: store.dirty }" :title="store.dirty ? '未保存' : '已保存'"></span>
          </div>
          <div class="mm-file-path" :title="store.filePath || '尚未保存为 .xmind 文件'">
            {{ store.filePath || '未保存的思维导图' }}
          </div>
        </div>
        <div class="mm-header-group">
          <button class="mm-icon-btn" title="打开 XMind 文件 (Ctrl+O)" @mousedown.prevent @click="onOpenFile">
            <AppIcon name="folder-open" :size="15" />
          </button>
          <button class="mm-icon-btn" title="保存 (Ctrl+S)" @mousedown.prevent @click="onSave">
            <AppIcon name="save" :size="15" />
          </button>
          <button class="mm-icon-btn" title="另存为 (Ctrl+Shift+S)" @mousedown.prevent @click="onSaveAs">
            <AppIcon name="save-as" :size="15" />
          </button>
        </div>
        <div class="mm-header-group">
          <button class="mm-icon-btn" :disabled="!store.canUndo" title="撤销 (Ctrl+Z)" @mousedown.prevent @click="store.undo()">
            <AppIcon name="undo" :size="15" />
          </button>
          <button class="mm-icon-btn" :disabled="!store.canRedo" title="重做 (Ctrl+Y)" @mousedown.prevent @click="store.redo()">
            <AppIcon name="redo" :size="15" />
          </button>
        </div>
        <div class="mm-header-group">
          <button class="mm-icon-btn" title="添加子主题 (Tab)" @mousedown.prevent @click="addChildTopic">
            <AppIcon name="file-plus" :size="15" />
          </button>
          <button class="mm-icon-btn" title="添加同级主题 (Enter)" @mousedown.prevent @click="addSiblingTopic">
            <AppIcon name="plus" :size="15" />
          </button>
          <button class="mm-icon-btn" title="删除主题 (Delete)" @mousedown.prevent @click="deleteSelectedTopic">
            <AppIcon name="minus" :size="15" />
          </button>
        </div>
        <div class="mm-header-group">
          <button class="mm-icon-btn" title="上移 (Ctrl+↑)" @mousedown.prevent @click="moveSelected(-1)">
            <AppIcon name="arrow-up" :size="15" />
          </button>
          <button class="mm-icon-btn" title="下移 (Ctrl+↓)" @mousedown.prevent @click="moveSelected(1)">
            <AppIcon name="arrow-down" :size="15" />
          </button>
          <button class="mm-icon-btn" title="升级 (Shift+Tab)" @mousedown.prevent @click="outdentSelected">
            <AppIcon name="chevron-left" :size="15" />
          </button>
          <button class="mm-icon-btn" title="降级" @mousedown.prevent @click="indentSelected">
            <AppIcon name="chevron-right" :size="15" />
          </button>
        </div>
        <div class="mm-header-group">
          <button class="mm-icon-btn" title="编辑主题 (F2)" @mousedown.prevent @click="editSelected">
            <AppIcon name="type" :size="15" />
          </button>
          <button class="mm-icon-btn" title="折叠 / 展开子主题 (空格)" @mousedown.prevent @click="foldSelected">
            <AppIcon name="focus" :size="15" />
          </button>
        </div>
      </div>

      <div class="mm-header-right">
        <button class="mm-header-btn" title="新建 / 模板" @mousedown.prevent @click="openTemplates">
          <AppIcon name="sparkles" :size="15" />
          <span class="hidden md:inline">模板</span>
        </button>
        <button
          class="mm-header-btn"
          title="将当前导图作为图片插入到 Markdown 文档"
          @mousedown.prevent
          @click="onInsertToDocImage"
        >
          <AppIcon name="mindmap-image" :size="15" />
          <span class="hidden md:inline">插入文档</span>
        </button>
        <div class="relative">
          <button class="mm-header-btn" title="导出思维导图" @mousedown.prevent @click.stop="exportMenuOpen = !exportMenuOpen">
            <AppIcon name="download" :size="15" />
            <span class="hidden md:inline">导出</span>
            <AppIcon name="chevron-down" :size="12" />
          </button>
          <div v-if="exportMenuOpen" class="mm-export-menu" @click.stop>
            <button class="mm-export-item" @mousedown.prevent @click="onInsertToDocImage">插入到文档（PNG 图片）</button>
            <button class="mm-export-item" @mousedown.prevent @click="onInsertToDocEmbed">插入为嵌入 XMind 文件</button>
            <button class="mm-export-item" @mousedown.prevent @click="onExportSvg">导出为 SVG</button>
            <button class="mm-export-item" @mousedown.prevent @click="onExportPng">导出为 PNG</button>
            <button class="mm-export-item" @mousedown.prevent @click="onExportPdf">导出为 PDF / 打印</button>
            <button class="mm-export-item" @mousedown.prevent @click="onExportMarkdown">导出为 Markdown…</button>
            <button class="mm-export-item" @mousedown.prevent @click="onConvertMarkdownTab">生成 Markdown 文档</button>
          </div>
        </div>
        <div class="mm-header-group">
          <button class="mm-icon-btn" :class="{ active: outlineOpen }" title="显示 / 隐藏大纲" @mousedown.prevent @click="toggleOutline">
            <AppIcon name="outline" :size="15" />
          </button>
          <button class="mm-icon-btn" :class="{ active: inspectorOpen }" title="显示 / 隐藏属性面板" @mousedown.prevent @click="toggleInspector">
            <AppIcon name="layout" :size="15" />
          </button>
          <button class="mm-icon-btn" title="演示模式" @mousedown.prevent @click="openPresentation">
            <AppIcon name="presentation" :size="15" />
          </button>
          <button class="mm-icon-btn" :class="{ active: zenMode }" title="专注模式" @mousedown.prevent @click="toggleZen">
            <AppIcon name="focus" :size="15" />
          </button>
          <button class="mm-icon-btn" title="全屏 (F11)" @mousedown.prevent @click="toggleFullscreen">
            <AppIcon name="fullscreen" :size="15" />
          </button>
        </div>
      </div>
    </header>

    <div class="mm-body">
      <MindMapOutline v-if="outlineOpen && !zenMode" @focus="onOutlineFocus" />
      <div class="mm-canvas-wrap">
        <MindMapCanvas ref="canvasRef" />
        <button v-if="!outlineOpen && !zenMode" class="mm-side-toggle left" title="显示大纲" @click="toggleOutline">
          <AppIcon name="outline" :size="15" />
        </button>
        <button v-if="!inspectorOpen && !zenMode" class="mm-side-toggle right" title="显示属性" @click="toggleInspector">
          <AppIcon name="layout" :size="15" />
        </button>
        <div v-if="zenMode" class="mm-zen-badge" @mousedown.prevent @click="toggleZen">
          退出专注模式 (Esc)
        </div>
      </div>
      <MindMapInspector v-if="inspectorOpen && !zenMode" />
    </div>

    <footer v-if="!zenMode" class="mm-sheet-bar" data-print="hide">
      <div class="mm-sheet-tabs">
        <button
          v-for="sheet in store.doc.sheets"
          :key="sheet.id"
          class="mm-sheet-tab"
          :class="{ active: sheet.id === store.activeSheetId }"
          :title="'双击重命名：' + sheet.title"
          @click="switchSheet(sheet.id)"
          @dblclick="renameSheetPrompt(sheet.id, sheet.title)"
        >
          {{ sheet.title }}
        </button>
        <button class="mm-sheet-add" title="新建画布" @click="addSheet">
          <AppIcon name="plus" :size="13" />
        </button>
        <button class="mm-sheet-add" title="复制当前画布" @click="duplicateCurrentSheet">
          <AppIcon name="copy" :size="13" />
        </button>
        <button class="mm-sheet-add" title="删除当前画布" :disabled="store.doc.sheets.length <= 1" @click="deleteCurrentSheet">
          <AppIcon name="x" :size="13" />
        </button>
      </div>
      <div class="mm-zoom-controls">
        <button class="mm-zoom-btn" title="缩小 (Ctrl+-)" @click="canvasRef?.zoomOut()">−</button>
        <button class="mm-zoom-btn" title="重置缩放 (Ctrl+0)" @click="canvasRef?.resetZoom()">100%</button>
        <button class="mm-zoom-btn" title="放大 (Ctrl+=)" @click="canvasRef?.zoomIn()">+</button>
        <button class="mm-zoom-btn" title="适应画布 (Ctrl+F)" @click="canvasRef?.fitView()">
          <AppIcon name="fit" :size="14" />
        </button>
      </div>
    </footer>

    <!-- Templates dialog -->
    <div v-if="templatesOpen" class="mm-modal-mask" @click.self="templatesOpen = false">
      <div class="mm-modal">
        <div class="mm-modal-head">
          <div>
            <h2 class="mm-modal-title">选择模板</h2>
            <p class="mm-modal-sub">从常用结构开始，稍后可以随时修改主题与布局</p>
          </div>
          <button class="mm-icon-btn" title="关闭" @click="templatesOpen = false">
            <AppIcon name="x" :size="16" />
          </button>
        </div>
        <div class="mm-template-grid">
          <button v-for="tpl in MINDMAP_TEMPLATES" :key="tpl.id" class="mm-template-card" @click="chooseTemplate(tpl.id)">
            <span class="mm-template-glyph">{{ tpl.glyph }}</span>
            <span class="mm-template-name">{{ tpl.name }}</span>
            <span class="mm-template-desc">{{ tpl.description }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Presentation overlay -->
    <div v-if="presentationOpen" class="mm-presentation" data-print="hide">
      <div class="mm-pres-top">
        <span class="mm-pres-progress">{{ presentationIndex + 1 }} / {{ allTopics.length }}</span>
        <button class="mm-header-btn" @click="closePresentation">
          <AppIcon name="x" :size="15" />
          <span>退出演示 (Esc)</span>
        </button>
      </div>
      <div v-if="presentationTopic" class="mm-pres-content">
        <div class="mm-pres-path">{{ presentationPath }}</div>
        <h1 class="mm-pres-title">{{ presentationTopic.title }}</h1>
        <div v-if="presentationTopic.labels?.length" class="mm-pres-labels">
          <span v-for="label in presentationTopic.labels" :key="label" class="mm-label">{{ label }}</span>
        </div>
        <div v-if="presentationTopic.notes" class="mm-pres-notes">{{ presentationTopic.notes }}</div>
        <div class="mm-pres-nav">
          <button class="mm-header-btn" :disabled="presentationIndex === 0" @click="prevPresentation">上一步</button>
          <button class="mm-header-btn" :disabled="presentationIndex >= allTopics.length - 1" @click="nextPresentation">下一步</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mm-root {
  position: relative;
  display: flex;
  flex: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  background: var(--background);
  color: var(--foreground);
  overflow: hidden;
}
.mm-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 46px;
  padding: 5px 10px;
  border-bottom: 1px solid var(--border);
  background: var(--background);
  z-index: 20;
  flex-shrink: 0;
}
.mm-header-left,
.mm-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.mm-header-left::-webkit-scrollbar,
.mm-header-right::-webkit-scrollbar {
  display: none;
}
.mm-header-group {
  display: flex;
  align-items: center;
  gap: 1px;
  padding-left: 6px;
  margin-left: 4px;
  border-left: 1px solid var(--border);
  flex-shrink: 0;
}
.mm-header-btn {
  display: inline-flex;
  height: 30px;
  align-items: center;
  gap: 4px;
  border-radius: 7px;
  padding: 0 8px;
  font-size: 11.5px;
  color: var(--muted);
  white-space: nowrap;
  transition: background-color 0.15s, color 0.15s;
}
.mm-header-btn:hover {
  background: var(--panel);
  color: var(--foreground);
}
.mm-icon-btn {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
  flex-shrink: 0;
}
.mm-icon-btn:hover:not(:disabled) {
  background: var(--panel);
  color: var(--foreground);
}
.mm-icon-btn:disabled {
  opacity: 0.35;
}
.mm-icon-btn.active {
  background: var(--primary-soft);
  color: var(--primary);
}
.mm-title-block {
  min-width: 120px;
  max-width: 220px;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.mm-title-row {
  display: flex;
  align-items: center;
  gap: 5px;
}
.mm-title-input {
  width: 100%;
  min-width: 70px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--foreground);
  font-size: 13px;
  font-weight: 600;
  padding: 0 2px;
  border-radius: 4px;
}
.mm-title-input:focus {
  background: var(--panel);
  box-shadow: 0 0 0 2px var(--primary-ring);
}
.mm-dirty-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #22c55e;
  flex-shrink: 0;
}
.mm-dirty-dot.dirty {
  background: #f59e0b;
}
.mm-file-path {
  font-size: 10px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mm-body {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.mm-canvas-wrap {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}
.mm-side-toggle {
  position: absolute;
  top: 12px;
  z-index: 15;
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--muted);
  box-shadow: 0 4px 12px var(--shadow-color);
}
.mm-side-toggle:hover {
  color: var(--foreground);
}
.mm-side-toggle.left {
  left: 12px;
}
.mm-side-toggle.right {
  right: 12px;
}
.mm-sheet-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 36px;
  padding: 0 8px;
  border-top: 1px solid var(--border);
  background: var(--panel);
  flex-shrink: 0;
}
.mm-sheet-tabs {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.mm-sheet-tabs::-webkit-scrollbar {
  display: none;
}
.mm-sheet-tab {
  height: 26px;
  max-width: 160px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 11.5px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 0;
}
.mm-sheet-tab:hover {
  background: var(--background);
  color: var(--foreground);
}
.mm-sheet-tab.active {
  background: var(--background);
  color: var(--primary);
  font-weight: 600;
  box-shadow: 0 0 0 1px var(--border);
}
.mm-sheet-add {
  display: inline-flex;
  width: 24px;
  height: 24px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  color: var(--muted);
  flex-shrink: 0;
}
.mm-sheet-add:hover:not(:disabled) {
  background: var(--background);
  color: var(--foreground);
}
.mm-sheet-add:disabled {
  opacity: 0.35;
}
.mm-zoom-controls {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
.mm-zoom-btn {
  display: inline-flex;
  min-width: 26px;
  height: 24px;
  align-items: center;
  justify-content: center;
  border-radius: 5px;
  padding: 0 5px;
  font-size: 11px;
  color: var(--muted);
}
.mm-zoom-btn:hover {
  background: var(--background);
  color: var(--foreground);
}
.mm-export-menu {
  position: absolute;
  right: 0;
  top: 100%;
  z-index: 60;
  margin-top: 4px;
  width: 190px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--background);
  padding: 5px;
  box-shadow: 0 18px 44px var(--shadow-color);
}
.mm-export-item {
  display: flex;
  width: 100%;
  align-items: center;
  border-radius: 7px;
  padding: 7px 9px;
  font-size: 11.5px;
  color: var(--foreground);
  text-align: left;
}
.mm-export-item:hover {
  background: var(--panel);
}
.mm-zen-badge {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 15;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--background) 88%, transparent);
  padding: 4px 10px;
  font-size: 11px;
  color: var(--muted);
  cursor: pointer;
  backdrop-filter: blur(6px);
}
.mm-zen-badge:hover {
  color: var(--foreground);
}
.mm-modal-mask {
  position: absolute;
  inset: 0;
  z-index: 70;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 60px 16px 16px;
  background: rgba(0, 0, 0, 0.32);
  backdrop-filter: blur(4px);
}
.mm-modal {
  width: min(760px, 100%);
  max-height: calc(100% - 20px);
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--background);
  padding: 18px;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.3);
}
.mm-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.mm-modal-title {
  font-size: 15px;
  font-weight: 700;
}
.mm-modal-sub {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--muted);
}
.mm-template-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
  margin-top: 16px;
}
.mm-template-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--panel);
  padding: 12px;
  text-align: left;
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
}
.mm-template-card:hover {
  border-color: var(--primary);
  box-shadow: 0 6px 18px var(--shadow-color);
  transform: translateY(-1px);
}
.mm-template-glyph {
  font-size: 20px;
  line-height: 1.2;
}
.mm-template-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--foreground);
}
.mm-template-desc {
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--muted);
}
.mm-presentation {
  position: absolute;
  inset: 0;
  z-index: 80;
  display: flex;
  flex-direction: column;
  background: var(--background);
  padding: 16px 20px 24px;
}
.mm-pres-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}
.mm-pres-progress {
  font-size: 12px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.mm-pres-content {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  text-align: center;
  overflow-y: auto;
  padding: 24px 5vw;
}
.mm-pres-path {
  font-size: 12px;
  color: var(--muted);
}
.mm-pres-title {
  font-size: clamp(28px, 5vw, 54px);
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.02em;
  max-width: 960px;
}
.mm-pres-labels {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
}
.mm-pres-notes {
  max-width: 780px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--panel);
  padding: 16px 20px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--foreground);
  white-space: pre-wrap;
  text-align: left;
}
.mm-pres-nav {
  display: flex;
  gap: 8px;
  margin-top: 6px;
}
</style>
