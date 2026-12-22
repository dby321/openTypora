<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useEditorStore } from '../stores/editor'
import { openPath } from '../composables/useFiles'
import { editorRef, sourceMode, sourceText, toPosixPath } from '../composables/useEditor'
import {
  clearWorkspace,
  createWorkspaceFile,
  pickWorkspaceFolder,
  refreshWorkspace,
  sidebarCollapsed,
  sidebarPanel,
  toggleWorkspaceDir,
  workspaceExpanded,
  workspaceLoading,
  workspaceRoot,
  workspaceTree,
  type WorkspaceNode,
} from '../composables/useWorkspace'
import { APP_VERSION } from '../constants'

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
let refreshBound: (() => void) | null = null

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
    outline.value = items
    return
  }

  const editor = editorRef.value
  if (!editor) {
    outline.value = []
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
  outline.value = items
}

function jumpTo(item: OutlineItem) {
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

function isFileActive(path: string): boolean {
  const active = store.activeTab?.path
  if (!active) return false
  return toPosixPath(active).toLowerCase() === toPosixPath(path).toLowerCase()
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
  refreshBound = () => refreshOutline()
  editorRef.value?.on('transaction', refreshBound)
})

onUnmounted(() => {
  if (refreshBound) editorRef.value?.off('transaction', refreshBound)
})

watch([sourceMode, sourceText, () => store.activeId], () => {
  refreshOutline()
})
</script>

<template>
  <aside
    data-print="hide"
    class="flex shrink-0 flex-col border-r border-border bg-panel transition-all"
    :class="sidebarCollapsed ? 'w-10' : 'w-60'"
  >
    <div class="flex h-9 shrink-0 items-center border-b border-border px-2">
      <button
        type="button"
        class="flex size-6 items-center justify-center rounded text-muted hover:bg-border hover:text-foreground"
        :title="sidebarCollapsed ? '展开侧边栏' : '折叠侧边栏'"
        @click="sidebarCollapsed = !sidebarCollapsed"
      >
        {{ sidebarCollapsed ? '›' : '‹' }}
      </button>
      <span v-if="!sidebarCollapsed" class="ml-1 text-xs font-medium">工作区</span>
    </div>

    <template v-if="!sidebarCollapsed">
      <div class="flex gap-1 px-2 pt-2">
        <button
          type="button"
          class="sidebar-tab"
          :class="sidebarPanel === 'outline' ? 'sidebar-tab-active' : ''"
          @click="sidebarPanel = 'outline'"
        >
          大纲
        </button>
        <button
          type="button"
          class="sidebar-tab"
          :class="sidebarPanel === 'recent' ? 'sidebar-tab-active' : ''"
          @click="sidebarPanel = 'recent'"
        >
          最近
        </button>
        <button
          type="button"
          class="sidebar-tab"
          :class="sidebarPanel === 'files' ? 'sidebar-tab-active' : ''"
          @click="sidebarPanel = 'files'"
        >
          文件
        </button>
      </div>

      <div v-if="sidebarPanel === 'outline'" class="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        <button
          v-for="item in outline"
          :key="item.key"
          type="button"
          class="block w-full truncate rounded px-2 py-1 text-left text-xs text-muted hover:bg-background hover:text-foreground"
          :style="{ paddingLeft: 0.5 + (item.level - 1) * 0.75 + 'rem' }"
          :title="item.text"
          @click="jumpTo(item)"
        >
          {{ item.text }}
        </button>
        <p v-if="outline.length === 0" class="px-2 py-1.5 text-xs text-muted">当前文档没有标题</p>
      </div>

      <div
        v-else-if="sidebarPanel === 'recent'"
        class="flex min-h-0 flex-1 flex-col"
      >
        <div class="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          <button
            v-for="path in store.recentPaths"
            :key="path"
            type="button"
            class="block w-full truncate rounded px-2 py-1.5 text-left text-xs text-muted hover:bg-background hover:text-foreground"
            :title="path"
            @click="openPath(path)"
          >
            {{ fileName(path) }}
          </button>
          <p v-if="store.recentPaths.length === 0" class="px-2 py-1.5 text-xs text-muted">
            还没有最近文件
          </p>
        </div>
        <div v-if="store.recentPaths.length > 0" class="border-t border-border px-3 py-1.5">
          <button
            type="button"
            class="text-[11px] text-muted hover:text-foreground"
            @click="store.clearRecent()"
          >
            清空最近记录
          </button>
        </div>
      </div>

      <div v-else class="flex min-h-0 flex-1 flex-col">
        <template v-if="workspaceRoot">
          <div class="flex items-center gap-1 border-b border-border px-2 py-1.5">
            <span class="min-w-0 flex-1 truncate text-[11px] font-medium" :title="workspaceRoot">
              {{ workspaceName() }}
            </span>
            <button
              type="button"
              class="side-icon-btn"
              title="刷新文件列表"
              @click="refreshWorkspace"
            >
              ↻
            </button>
            <button
              type="button"
              class="side-icon-btn"
              title="在根目录新建 Markdown 文件"
              @click="createIn(workspaceRoot)"
            >
              +
            </button>
            <button
              type="button"
              class="side-icon-btn text-[10px]"
              title="更换文件夹"
              @click="pickWorkspaceFolder"
            >
              更改
            </button>
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
            <p v-if="workspaceLoading && workspaceTree.length === 0" class="px-2 py-1.5 text-xs text-muted">
              正在读取…
            </p>
            <p
              v-else-if="workspaceTree.length === 0"
              class="px-2 py-1.5 text-xs text-muted"
            >
              文件夹中没有 Markdown 文档
            </p>
            <div
              v-for="item in flatNodes"
              :key="item.node.path"
              class="group flex items-center rounded hover:bg-background"
              :class="{ 'bg-background': !item.node.isDir && isFileActive(item.node.path) }"
              :style="{ paddingLeft: 0.35 + item.depth * 0.75 + 'rem' }"
            >
              <button
                v-if="item.node.isDir"
                type="button"
                class="flex min-w-0 flex-1 items-center gap-1 py-1 pr-1 text-left text-xs text-foreground"
                :title="item.node.path"
                @click="toggleWorkspaceDir(item.node.path)"
              >
                <span class="w-3 shrink-0 text-[10px] text-muted">
                  {{ workspaceExpanded.has(item.node.path) ? '▾' : '▸' }}
                </span>
                <span class="truncate font-medium">{{ item.node.name }}</span>
              </button>
              <button
                v-else
                type="button"
                class="flex min-w-0 flex-1 items-center gap-1 py-1 pr-1 text-left text-xs"
                :class="
                  isFileActive(item.node.path)
                    ? 'font-medium text-primary'
                    : 'text-muted hover:text-foreground'
                "
                :title="item.node.path"
                @click="openPath(item.node.path)"
              >
                <span class="w-3 shrink-0 text-center text-[10px] text-muted">·</span>
                <span class="truncate">{{ item.node.name }}</span>
              </button>
              <button
                v-if="item.node.isDir"
                type="button"
                class="side-icon-btn mr-1 opacity-0 group-hover:opacity-100"
                title="在此文件夹新建 Markdown"
                @click.stop="createIn(item.node.path)"
              >
                +
              </button>
            </div>
          </div>
          <div class="flex items-center justify-between border-t border-border px-3 py-1.5">
            <button
              type="button"
              class="text-[11px] text-muted hover:text-foreground"
              @click="clearWorkspace"
            >
              关闭工作区
            </button>
            <button
              type="button"
              class="text-[11px] text-muted hover:text-foreground"
              @click="refreshWorkspace"
            >
              刷新
            </button>
          </div>
        </template>
        <div v-else class="flex flex-1 flex-col items-center justify-center gap-2.5 px-4 text-center">
          <p class="text-xs leading-relaxed text-muted">
            打开一个文件夹，在侧边栏浏览其中的 Markdown 文档
          </p>
          <button type="button" class="btn-base" @click="pickWorkspaceFolder">
            选择文件夹
          </button>
        </div>
      </div>
      <div class="border-t border-border px-3 py-2 text-[11px] text-muted">
        openTypora · {{ APP_VERSION }}
      </div>
    </template>
  </aside>
</template>

<style scoped>
.sidebar-tab {
  flex: 1;
  border-radius: 0.375rem;
  padding: 0.25rem 0.35rem;
  font-size: 0.6875rem;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.sidebar-tab:hover {
  background: var(--background);
  color: var(--foreground);
}
.sidebar-tab-active {
  background: var(--background);
  color: var(--primary);
}
.side-icon-btn {
  display: inline-flex;
  height: 1.25rem;
  min-width: 1.25rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.25rem;
  padding: 0 0.25rem;
  font-size: 0.75rem;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s, opacity 0.15s;
}
.side-icon-btn:hover {
  background: var(--border);
  color: var(--foreground);
}
</style>
