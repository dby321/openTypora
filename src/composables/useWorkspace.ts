import { ref, watch } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { showToast } from './useToast'

export interface WorkspaceNode {
  name: string
  path: string
  isDir: boolean
  children: WorkspaceNode[]
}

const ROOT_KEY = 'opentypora-workspace'

function readRoot(): string {
  try {
    return localStorage.getItem(ROOT_KEY) ?? ''
  } catch {
    return ''
  }
}

export const sidebarPanel = ref<'outline' | 'recent' | 'files' | 'annotations'>('outline')
export const sidebarCollapsed = ref(false)
export const sidebarMobileOpen = ref(false)
export const workspaceRoot = ref(readRoot())
export const workspaceTree = ref<WorkspaceNode[]>([])
export const workspaceExpanded = ref<Set<string>>(new Set())
export const workspaceLoading = ref(false)

export async function refreshWorkspace() {
  if (!workspaceRoot.value || !isTauri()) {
    workspaceTree.value = []
    return
  }
  workspaceLoading.value = true
  try {
    const tree = await invoke<WorkspaceNode[]>('list_workspace', { root: workspaceRoot.value })
    workspaceTree.value = tree
    if (workspaceExpanded.value.size === 0) {
      const next = new Set<string>()
      for (const node of tree) {
        if (node.isDir) next.add(node.path)
      }
      workspaceExpanded.value = next
    }
  } catch {
    workspaceTree.value = []
  } finally {
    workspaceLoading.value = false
  }
}

export async function pickWorkspaceFolder() {
  if (!isTauri()) {
    showToast('工作区功能仅在桌面端可用', 'error')
    return
  }
  const chosen = await open({ directory: true, multiple: false, title: '选择工作区文件夹' })
  if (typeof chosen !== 'string') return
  workspaceRoot.value = chosen
  try {
    localStorage.setItem(ROOT_KEY, chosen)
  } catch {
    // 忽略持久化失败
  }
  workspaceExpanded.value = new Set()
  await refreshWorkspace()
  sidebarPanel.value = 'files'
  sidebarCollapsed.value = false
  const name = chosen.split(/[\\/]/).filter(Boolean).pop() ?? chosen
  showToast(`已打开工作区文件夹：${name}`, 'success')
}

export async function createWorkspaceFile(dir: string, name: string): Promise<string | null> {
  if (!isTauri()) return null
  try {
    const path = await invoke<string>('create_markdown_file', { dir, name })
    await refreshWorkspace()
    return path
  } catch (err) {
    showToast(typeof err === 'string' ? err : String(err), 'error')
    return null
  }
}

export function toggleWorkspaceDir(path: string) {
  const next = new Set(workspaceExpanded.value)
  if (next.has(path)) next.delete(path)
  else next.add(path)
  workspaceExpanded.value = next
}

export function clearWorkspace() {
  workspaceRoot.value = ''
  workspaceTree.value = []
  workspaceExpanded.value = new Set()
  try {
    localStorage.removeItem(ROOT_KEY)
  } catch {
    // 忽略
  }
}

let initialized = false

export function initWorkspace() {
  if (initialized) return
  initialized = true
  watch(workspaceRoot, () => {
    void refreshWorkspace()
  })
  if (workspaceRoot.value) void refreshWorkspace()
}