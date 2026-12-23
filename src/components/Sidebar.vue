<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { Editor } from '@tiptap/core'
import { useEditorStore } from '../stores/editor'
import { openPath } from '../composables/useFiles'
import { editorRef, sourceMode, sourceText, toPosixPath } from '../composables/useEditor'
import {
  clearWorkspace,
  createWorkspaceFile,
  pickWorkspaceFolder,
  refreshWorkspace,
  sidebarCollapsed,
  sidebarMobileOpen,
  sidebarPanel,
  toggleWorkspaceDir,
  workspaceExpanded,
  workspaceLoading,
  workspaceRoot,
  workspaceTree,
  type WorkspaceNode,
} from '../composables/useWorkspace'
import { APP_VERSION } from '../constants'
import { isMobile } from '../composables/useResponsive'
import { settings } from '../composables/useSettings'
import {
  annotationItems,
  deleteAnnotationItem,
  jumpToAnnotation,
  openEditAnnotationItem,
} from '../composables/useAnnotations'
import AppIcon from './AppIcon.vue'

interface OutlineItem {
  key: string
  pos: number
  level: number
  text: string
  offset: number
  line: number
}

interface FlatNode {
  node: WorkspaceNode
  depth: number
}

const store = useEditorStore()
const outline = ref<OutlineItem[]>([])
let outlineTimer: number | null = null
let boundEditor: Editor | null = null

function sameOutline(a: OutlineItem[], b: OutlineItem[]): boolean {
  return a.length === b.length && a.every((item, i) => {
    const other = b[i]
    return item.key === other.key && item.pos === other.pos && item.level === other.level && item.text === other.text && item.offset === other.offset && item.line === other.line
  })
}

function assignOutline(items: OutlineItem[]) {
  if (!sameOutline(outline.value, items)) outline.value = items
}

function clearOutlineTimer() {
  if (outlineTimer !== null) {
    window.clearTimeout(outlineTimer)
    outlineTimer = null
  }
}

function onEditorTransaction({ transaction }: { transaction: { docChanged: boolean } }) {
  if (transaction.docChanged) scheduleOutline()
}

function scheduleOutline() {
  if (outlineTimer !== null) window.clearTimeout(outlineTimer)
  outlineTimer = window.setTimeout(() => {
    outlineTimer = null
    refreshOutline()
  }, 120)
}

const panelTabs = [
  { id: 'outline' as const, label: '大纲', icon: 'outline' },
  { id: 'annotations' as const, label: '批注', icon: 'annotation' },
  { id: 'recent' as const, label: '最近', icon: 'clock' },
  { id: 'files' as const, label: '文件', icon: 'folder' },
]

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

function refreshOutline() {
  if (sourceMode.value) {
    const items: OutlineItem[] = []
    const lines = sourceText.value.split('\n')
    let offset = 0
    let inFence = false
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (/^\s*(\x60\x60\x60|~~~)/.test(line)) inFence = !inFence
      const match = inFence ? null : /^(#{1,6})\s+(.*\S)\s*$/.exec(line)
      if (match) {
        items.push({
          key: 's-' + offset,
          pos: -1,
          level: match[1].length,
          text: match[2].trim(),
          offset,
          line: i,
        })
      }
      offset += line.length + 1
    }
    assignOutline(items)
    return
  }

  const editor = editorRef.value
  if (!editor) {
    assignOutline([])
    return
  }
  const items: OutlineItem[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      const text = node.textContent.trim()
      if (text) {
        items.push({
          key: 'e-' + pos,
          pos,
          level: Number(node.attrs.level) || 1,
          text,
          offset: 0,
          line: 0,
        })
      }
    }
  })
  assignOutline(items)
}

function jumpTo(item: OutlineItem) {
  if (isMobile.value) sidebarMobileOpen.value = false
  if (sourceMode.value) {
    const textarea = document.getElementById('source-editor') as HTMLTextAreaElement | null
    if (!textarea) return
    textarea.focus()
    textarea.setSelectionRange(item.offset, item.offset)
    textarea.scrollTop = Math.max(0, item.line * 24 - 60)
    return
  }
  const editor = editorRef.value
  if (!editor) return
  const dom = editor.view.nodeDOM(item.pos) as HTMLElement | null
  if (dom && typeof dom.scrollIntoView === 'function') {
    dom.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  editor.chain().focus().setTextSelection(item.pos + 1).run()
}

const flatNodes = computed<FlatNode[]>(() => {
  const out: FlatNode[] = []
  const walk = (nodes: WorkspaceNode[], depth: number) => {
    for (const node of nodes) {
      out.push({ node, depth })
      if (node.isDir && workspaceExpanded.value.has(node.path)) {
        walk(node.children, depth + 1)
      }
    }
  }
  walk(workspaceTree.value, 0)
  return out
})

function workspaceName(): string {
  return workspaceRoot.value.split(/[\\/]/).filter(Boolean).pop() ?? workspaceRoot.value
}

function openRailPanel(panel: 'outline' | 'annotations' | 'recent' | 'files') {
  sidebarPanel.value = panel
  sidebarCollapsed.value = false
}

function closeOrCollapseSidebar() {
  if (isMobile.value) sidebarMobileOpen.value = false
  else sidebarCollapsed.value = true
}

function openRecent(path: string) {
  if (isMobile.value) sidebarMobileOpen.value = false
  void openPath(path)
}

function isFileActive(path: string): boolean {
  const active = store.activeTab?.path
  if (!active) return false
  return toPosixPath(active).toLowerCase() === toPosixPath(path).toLowerCase()
}

async function openFileFromTree(path: string) {
  if (isMobile.value) sidebarMobileOpen.value = false
  await openPath(path)
}

async function createIn(dir: string) {
  const name = window.prompt('新建 Markdown 文件', '未命名.md')
  if (name === null) return
  const trimmed = name.trim()
  if (!trimmed) return
  const path = await createWorkspaceFile(dir, trimmed)
  if (path) await openPath(path)
}

onMounted(() => {
  refreshOutline()
  boundEditor = editorRef.value
  boundEditor?.on('transaction', onEditorTransaction)
})

onUnmounted(() => {
  clearOutlineTimer()
  boundEditor?.off('transaction', onEditorTransaction)
  boundEditor = null
})

watch([sourceMode, () => store.activeId], () => {
  clearOutlineTimer()
  refreshOutline()
})

watch(sourceText, () => {
  if (sourceMode.value) scheduleOutline()
})
</script>

<template>
  <aside
    data-print="hide"
    class="sidebar-root flex shrink-0 flex-col border-r border-border bg-panel transition-[width] duration-200"
    :class="[
      sidebarCollapsed && !isMobile ? 'w-14' : 'w-[264px]',
      { 'mobile-open': sidebarMobileOpen },
    ]"
  >
    <!-- Collapsed rail -->
    <template v-if="sidebarCollapsed && !isMobile">
      <div class="flex h-11 shrink-0 items-center justify-center border-b border-border">
        <button class="icon-btn" title="展开侧边栏" @click="sidebarCollapsed = false">
          <AppIcon name="panel-left" :size="17" />
        </button>
      </div>
      <div class="flex flex-1 flex-col items-center gap-1.5 py-3">
        <button
          v-for="tab in panelTabs"
          :key="tab.id"
          type="button"
          class="rail-btn"
          :class="{ 'rail-btn-active': sidebarPanel === tab.id }"
          :title="tab.label"
          @click="openRailPanel(tab.id)"
        >
          <AppIcon :name="tab.icon" :size="17" />
        </button>
      </div>
      <div class="flex justify-center pb-3 text-[10px] font-medium text-muted">
        v{{ APP_VERSION }}
      </div>
    </template>

    <!-- Expanded sidebar -->
    <template v-else>
      <div class="flex h-11 shrink-0 items-center justify-between px-3">
        <span class="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          工作区
        </span>
        <button
          class="icon-btn"
          :title="isMobile ? '关闭侧边栏' : '折叠侧边栏'"
          @click="closeOrCollapseSidebar"
        >
          <AppIcon :name="isMobile ? 'x' : 'chevron-left'" :size="16" />
        </button>
      </div>

      <div class="px-2.5 pb-2.5">
        <div class="segmented-nav">
          <button
            v-for="tab in panelTabs"
            :key="tab.id"
            type="button"
            class="nav-seg"
            :class="{ 'nav-seg-active': sidebarPanel === tab.id }"
            @click="sidebarPanel = tab.id"
          >
            <AppIcon :name="tab.icon" :size="14" />
            <span>{{ tab.label }}</span>
          </button>
        </div>
      </div>

      <!-- Outline -->
      <div v-if="sidebarPanel === 'outline'" class="min-h-0 flex-1 overflow-y-auto px-2 py-1">
        <button
          v-for="item in outline"
          :key="item.key"
          type="button"
          class="outline-item block w-full truncate rounded-lg py-1.5 pr-2 text-left text-xs text-muted transition-colors hover:bg-background hover:text-foreground"
          :style="{ paddingLeft: 0.55 + (item.level - 1) * 0.75 + 'rem' }"
          :title="item.text"
          @click="jumpTo(item)"
        >
          {{ item.text }}
        </button>
        <div
          v-if="outline.length === 0"
          class="flex flex-col items-center gap-2.5 px-4 pt-10 text-center"
        >
          <span
            class="flex size-10 items-center justify-center rounded-xl border border-border bg-background text-muted"
          >
            <AppIcon name="outline" :size="18" />
          </span>
          <p class="text-xs text-muted">当前文档没有标题</p>
        </div>
      </div>

      <!-- Annotations -->
      <div v-else-if="sidebarPanel === 'annotations'" class="flex min-h-0 flex-1 flex-col">
        <div class="min-h-0 flex-1 overflow-y-auto px-2 py-1.5">
          <div v-for="item in annotationItems" :key="item.key" class="annotation-card group">
            <button
              type="button"
              class="annotation-card-main"
              :title="item.file ? item.file : item.comment"
              @click="jumpToAnnotation(item)"
            >
              <span class="annotation-card-context">{{ item.context || '（无上下文）' }}</span>
              <span class="annotation-card-comment">
                <template v-if="item.file">
                  <AppIcon name="link" :size="11" />
                  <span class="truncate">{{ item.file }}</span>
                </template>
                <template v-else>{{ item.comment || '（空批注）' }}</template>
              </span>
            </button>
            <div class="annotation-card-actions">
              <button
                type="button"
                class="icon-btn icon-btn-sm"
                title="编辑批注"
                :disabled="settings.readOnly"
                @click.stop="openEditAnnotationItem(item)"
              >
                <AppIcon name="edit" :size="13" />
              </button>
              <button
                type="button"
                class="icon-btn icon-btn-sm"
                title="删除批注"
                :disabled="settings.readOnly"
                @click.stop="deleteAnnotationItem(item)"
              >
                <AppIcon name="trash" :size="13" />
              </button>
            </div>
          </div>
          <div
            v-if="annotationItems.length === 0"
            class="flex flex-col items-center gap-2.5 px-4 pt-10 text-center"
          >
            <span
              class="flex size-10 items-center justify-center rounded-xl border border-border bg-background text-muted"
            >
              <AppIcon name="annotation" :size="18" />
            </span>
            <p class="text-xs leading-relaxed text-muted">
              当前文档没有批注<br />选中文字后点击工具栏的批注按钮
            </p>
          </div>
        </div>
        <div
          v-if="annotationItems.length > 0"
          class="border-t border-border px-3 py-2 text-[11px] text-muted"
        >
          共 {{ annotationItems.length }} 条批注
        </div>
      </div>

      <!-- Recent -->
      <div v-else-if="sidebarPanel === 'recent'" class="flex min-h-0 flex-1 flex-col">
        <div class="min-h-0 flex-1 overflow-y-auto px-2 py-1">
          <button
            v-for="path in store.recentPaths"
            :key="path"
            type="button"
            class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-muted transition-colors hover:bg-background hover:text-foreground"
            :title="path"
            @click="openRecent(path)"
          >
            <AppIcon name="file" :size="14" class="text-muted" />
            <span class="truncate">{{ fileName(path) }}</span>
          </button>
          <div
            v-if="store.recentPaths.length === 0"
            class="flex flex-col items-center gap-2.5 px-4 pt-10 text-center"
          >
            <span
              class="flex size-10 items-center justify-center rounded-xl border border-border bg-background text-muted"
            >
              <AppIcon name="clock" :size="18" />
            </span>
            <p class="text-xs text-muted">还没有最近文件</p>
          </div>
        </div>
        <div
          v-if="store.recentPaths.length > 0"
          class="border-t border-border px-2.5 py-2"
        >
          <button
            type="button"
            class="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] text-muted transition-colors hover:text-foreground"
            @click="store.clearRecent()"
          >
            <AppIcon name="x" :size="12" />
            <span>清空最近记录</span>
          </button>
        </div>
      </div>

      <!-- Files / workspace -->
      <div v-else class="flex min-h-0 flex-1 flex-col">
        <template v-if="workspaceRoot">
          <div class="flex items-center gap-1 border-b border-border px-2.5 py-2">
            <span
              class="flex size-6 shrink-0 items-center justify-center rounded-md"
              style="background: var(--primary-soft); color: var(--primary)"
            >
              <AppIcon name="folder" :size="14" />
            </span>
            <span class="min-w-0 flex-1 truncate text-xs font-medium" :title="workspaceRoot">
              {{ workspaceName() }}
            </span>
            <button class="icon-btn icon-btn-sm" title="刷新文件列表" @click="refreshWorkspace">
              <AppIcon name="refresh" :size="13" />
            </button>
            <button class="icon-btn icon-btn-sm" title="在根目录新建 Markdown" @click="createIn(workspaceRoot)">
              <AppIcon name="file-plus" :size="14" />
            </button>
            <button class="icon-btn icon-btn-sm" title="更换文件夹" @click="pickWorkspaceFolder">
              <AppIcon name="folder-open" :size="14" />
            </button>
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
            <p
              v-if="workspaceLoading && workspaceTree.length === 0"
              class="px-2 py-1.5 text-xs text-muted"
            >
              正在读取…
            </p>
            <p v-else-if="workspaceTree.length === 0" class="px-2 py-1.5 text-xs text-muted">
              文件夹中没有 Markdown 文档
            </p>
            <div
              v-for="item in flatNodes"
              :key="item.node.path"
              class="group flex items-center rounded-md pr-1 transition-colors hover:bg-background"
              :class="{ 'file-row-active': !item.node.isDir && isFileActive(item.node.path) }"
              :style="{ paddingLeft: 0.25 + item.depth * 0.75 + 'rem' }"
            >
              <button
                v-if="item.node.isDir"
                type="button"
                class="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left text-xs text-foreground"
                :title="item.node.path"
                @click="toggleWorkspaceDir(item.node.path)"
              >
                <AppIcon
                  name="chevron-right"
                  :size="12"
                  class="text-muted transition-transform duration-150"
                  :class="workspaceExpanded.has(item.node.path) ? 'rotate-90' : ''"
                />
                <AppIcon
                  :name="workspaceExpanded.has(item.node.path) ? 'folder-open' : 'folder'"
                  :size="14"
                  class="text-muted"
                />
                <span class="truncate font-medium">{{ item.node.name }}</span>
              </button>
              <button
                v-else
                type="button"
                class="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left text-xs transition-colors"
                :class="
                  isFileActive(item.node.path)
                    ? 'font-medium text-primary'
                    : 'text-muted hover:text-foreground'
                "
                :title="item.node.path"
                @click="openFileFromTree(item.node.path)"
              >
                <span class="w-3 shrink-0"></span>
                <AppIcon name="file" :size="14" />
                <span class="truncate">{{ item.node.name }}</span>
              </button>
              <button
                v-if="item.node.isDir"
                type="button"
                class="icon-btn icon-btn-sm opacity-0 transition-opacity group-hover:opacity-100"
                title="在此文件夹新建 Markdown"
                @click.stop="createIn(item.node.path)"
              >
                <AppIcon name="plus" :size="13" />
              </button>
            </div>
          </div>
          <div class="flex items-center justify-between border-t border-border px-2.5 py-2">
            <button
              type="button"
              class="text-[11px] text-muted transition-colors hover:text-foreground"
              @click="clearWorkspace"
            >
              关闭工作区
            </button>
            <button
              type="button"
              class="text-[11px] text-muted transition-colors hover:text-foreground"
              @click="refreshWorkspace"
            >
              刷新
            </button>
          </div>
        </template>
        <div
          v-else
          class="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center"
        >
          <span
            class="flex size-11 items-center justify-center rounded-2xl border border-border bg-background text-muted"
          >
            <AppIcon name="folder-open" :size="20" />
          </span>
          <p class="text-xs leading-relaxed text-muted">
            打开一个文件夹，在侧边栏浏览其中的 Markdown 文档
          </p>
          <button type="button" class="btn-base" @click="pickWorkspaceFolder">
            <AppIcon name="folder-open" :size="14" />
            <span>选择文件夹</span>
          </button>
        </div>
      </div>

      <div class="flex items-center gap-1.5 border-t border-border px-3 py-2 text-[11px] text-muted">
        <span class="size-1.5 rounded-full" style="background: var(--primary)"></span>
        <span>openTypora · v{{ APP_VERSION }}</span>
      </div>
    </template>
  </aside>
</template>

<style scoped>
.icon-btn {
  display: inline-flex;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.icon-btn:hover {
  background: var(--border);
  color: var(--foreground);
}
.icon-btn-sm {
  width: 24px;
  height: 24px;
  border-radius: 6px;
}
.segmented-nav {
  display: flex;
  gap: 2px;
  border-radius: 0.65rem;
  border: 1px solid var(--border);
  background: var(--background);
  padding: 2px;
}
.nav-seg {
  display: flex;
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  height: 26px;
  border-radius: 0.45rem;
  font-size: 11.5px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.nav-seg:hover {
  color: var(--foreground);
}
.nav-seg-active {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}
.rail-btn {
  display: flex;
  width: 38px;
  height: 38px;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.rail-btn:hover {
  background: var(--background);
  color: var(--foreground);
}
.rail-btn-active {
  background: var(--primary-soft);
  color: var(--primary);
}
.outline-item {
  border-left: 2px solid transparent;
}
.outline-item:hover {
  border-left-color: var(--primary);
}
.file-row-active {
  background: var(--primary-soft);
}
.file-row-active:hover {
  background: var(--primary-soft);
}
@media (max-width: 767px) {
  .sidebar-root {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 50;
    width: 288px !important;
    max-width: 86vw;
    transform: translateX(-105%);
    transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s ease;
    box-shadow: none;
    padding-top: env(safe-area-inset-top);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .sidebar-root.mobile-open {
    transform: translateX(0);
    box-shadow: 0 24px 80px var(--shadow-color);
  }
  .outline-item {
    padding-top: 0.55rem;
    padding-bottom: 0.55rem;
  }
}
</style>