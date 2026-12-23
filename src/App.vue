<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue'
import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type { UnlistenFn } from '@tauri-apps/api/event'
import { confirm } from '@tauri-apps/plugin-dialog'
import { useEditorStore } from './stores/editor'
import { flushEditorContent, initEditor, toggleSourceMode } from './composables/useEditor'
import { initTheme } from './composables/useTheme'
import { settings } from './composables/useSettings'
import { openSettings } from './composables/useSettings'
import {
  closeTab,
  newFile,
  openFile,
  saveFile,
  saveFileAs,
  setWindowTitle,
} from './composables/useFiles'
import { bindSearch, openFind } from './composables/useSearch'
import { goToLine, openPalette } from './composables/useCommands'
import { toggleTerminal } from './composables/useTerminal'
import { initWorkspace, sidebarMobileOpen } from './composables/useWorkspace'
import { initViewState, openNewWindow, resetZoom, toggleFullscreen, zoomIn, zoomOut } from './composables/useView'
import { isMobile } from './composables/useResponsive'
import {
  clearDrafts,
  flushDraftsOnUnload,
  initPersistence,
  restoreDrafts,
  restoreSession,
} from './composables/usePersistence'
import { isSyncConfigured, runSync } from './composables/useSync'
import { autoCheckUpdateOnStartup } from './composables/useUpdate'
import { showToast } from './composables/useToast'
import TabBar from './components/TabBar.vue'
import Toolbar from './components/Toolbar.vue'
import Sidebar from './components/Sidebar.vue'
import EditorPane from './components/EditorPane.vue'
import StatusBar from './components/StatusBar.vue'
import SettingsModal from './components/SettingsModal.vue'
import CommandPalette from './components/CommandPalette.vue'
import UpdateDialog from './components/UpdateDialog.vue'
import ToastHost from './components/ToastHost.vue'
import MathDialog from './components/MathDialog.vue'
import AnnotationDialog from './components/AnnotationDialog.vue'
import LinkDialog from './components/LinkDialog.vue'
import ContextMenu from './components/ContextMenu.vue'
import SlashMenu from './components/SlashMenu.vue'
import TutorialModal from './components/TutorialModal.vue'
import PluginMarketModal from './components/PluginMarketModal.vue'
import TerminalPanel from './components/TerminalPanel.vue'
import PluginDock from './components/PluginDock.vue'
import ImageLightbox from './components/ImageLightbox.vue'
import MindMapEditor from './components/mindmap/MindMapEditor.vue'
import { mindmapOpen } from './composables/useMindmap'
import { destroyAnnotations, initAnnotations, startAddAnnotation } from './composables/useAnnotations'

const store = useEditorStore()
if (store.tabs.length === 0) store.newTab()
initEditor()
initAnnotations()
initTheme()
initWorkspace()
bindSearch()
initPersistence(store)

watch(
  () => store.activeTab?.title,
  (title) => {
    if (title) setWindowTitle(title)
  },
)

let syncTimer: number | null = null
let initialSyncTimer: number | null = null

function restartAutoSync() {
  if (syncTimer !== null) {
    window.clearInterval(syncTimer)
    syncTimer = null
  }
  if (!settings.sync.enabled || !settings.sync.autoSync) return
  const ms = Math.max(1, Math.floor(settings.sync.syncInterval)) * 60 * 1000
  syncTimer = window.setInterval(() => {
    void runSync({ silent: true })
  }, ms)
}

watch(
  () => [settings.sync.enabled, settings.sync.autoSync, settings.sync.syncInterval],
  restartAutoSync,
  { immediate: true },
)

watch(isMobile, (mobile) => {
  if (!mobile) sidebarMobileOpen.value = false
})

function applyCustomCss() {
  let style = document.getElementById('opentypora-custom-css') as HTMLStyleElement | null
  if (!style) {
    style = document.createElement('style')
    style.id = 'opentypora-custom-css'
    document.head.appendChild(style)
  }
  style.textContent = settings.customCss || ''
}

watch(() => settings.customCss, applyCustomCss, { immediate: true })

function onKeydown(event: KeyboardEvent) {
  if (mindmapOpen.value) return
  if (event.ctrlKey && !event.metaKey && (event.code === 'Backquote' || event.key === String.fromCharCode(96))) {
    event.preventDefault()
    event.stopPropagation()
    toggleTerminal()
    return
  }
  if (event.key === 'Escape' && sidebarMobileOpen.value) {
    sidebarMobileOpen.value = false
    return
  }
  if (event.key === 'F11') {
    event.preventDefault()
    void toggleFullscreen()
    return
  }
  // Inside the PTY terminal or non-editor form fields, leave Ctrl/Cmd shortcuts to that control.
  const target = event.target as HTMLElement | null
  if (target && (event.ctrlKey || event.metaKey)) {
    if (target.closest('.xterm')) {
      if (event.key.toLowerCase() === 'w') event.preventDefault()
      return
    }
    if (!target.closest('.ProseMirror') && target.closest('input, textarea, select, [contenteditable="true"]')) return
  }
  if (!(event.ctrlKey || event.metaKey)) return
  if (event.altKey && event.key.toLowerCase() === 'm') {
    event.preventDefault()
    startAddAnnotation()
    return
  }
  if (event.key === '=' || event.key === '+') {
    event.preventDefault()
    void zoomIn()
    return
  }
  if (event.key === '-') {
    event.preventDefault()
    void zoomOut()
    return
  }
  if (event.key === '0') {
    event.preventDefault()
    void resetZoom()
    return
  }
  switch (event.key.toLowerCase()) {
    case 'g':
      event.preventDefault()
      goToLine()
      break
    case 's':
      event.preventDefault()
      if (event.shiftKey) saveFileAs()
      else saveFile()
      break
    case 'o':
      event.preventDefault()
      openFile()
      break
    case 'n':
      event.preventDefault()
      if (event.shiftKey) openNewWindow()
      else newFile()
      break
    case 'w':
      event.preventDefault()
      if (store.activeTab) closeTab(store.activeTab.id)
      break
    case '/':
      event.preventDefault()
      toggleSourceMode()
      break
    case 'f':
      event.preventDefault()
      openFind('find')
      break
    case 'h':
      event.preventDefault()
      openFind('replace')
      break
    case 'p':
      event.preventDefault()
      openPalette(event.shiftKey ? 'commands' : 'files')
      break
    case ',':
      event.preventDefault()
      openSettings()
      break
  }
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  flushEditorContent()
  if (store.tabs.some((t) => t.dirty)) {
    flushDraftsOnUnload(store)
    event.preventDefault()
    event.returnValue = ''
  }
}

let unlistenClose: UnlistenFn | null = null

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  if (!isTauri()) {
    window.addEventListener('beforeunload', onBeforeUnload)
  } else {
    unlistenClose = await getCurrentWindow().onCloseRequested(async (event) => {
      const dirtyTabs = store.tabs.filter((t) => t.dirty)
      if (dirtyTabs.length === 0) return
      event.preventDefault()
      const ok = await confirm(`有 ${dirtyTabs.length} 个文档尚未保存，确定退出吗？`, {
        title: 'openTypora',
        kind: 'warning',
        okLabel: '放弃并退出',
        cancelLabel: '取消',
      })
      if (ok) {
        clearDrafts()
        await getCurrentWindow().destroy()
      }
    })
  }

  const initialTab = store.tabs.length === 1 ? store.tabs[0] : null
  await restoreSession(store)
  const restoredDrafts = restoreDrafts(store)
  if (restoredDrafts > 0) {
    showToast(`已恢复 ${restoredDrafts} 个未保存草稿`, 'info', 4000)
  }
  if (
    initialTab &&
    store.tabs.length > 1 &&
    store.tabs.some((t) => t.id === initialTab.id) &&
    initialTab.path === null &&
    !initialTab.dirty &&
    initialTab.content === ''
  ) {
    store.closeTab(initialTab.id)
  }
  setWindowTitle(store.activeTab?.title ?? '未命名.md')
  void initViewState()
  autoCheckUpdateOnStartup()

  if (isTauri() && settings.sync.enabled && settings.sync.autoSync && isSyncConfigured.value) {
    initialSyncTimer = window.setTimeout(() => {
      void runSync({ silent: true })
    }, 3000)
  }
})

onUnmounted(() => {
  destroyAnnotations()
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
  unlistenClose?.()
  if (syncTimer !== null) window.clearInterval(syncTimer)
  if (initialSyncTimer !== null) window.clearTimeout(initialSyncTimer)
})
</script>

<template>
  <div
    class="app-root flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground"
  >
    <MindMapEditor v-if="mindmapOpen" />
    <template v-else>
      <TabBar />
      <Toolbar />
      <div class="app-main relative flex min-h-0 flex-1">
        <div
          v-if="isMobile && sidebarMobileOpen"
          data-print="hide"
          class="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
          @click="sidebarMobileOpen = false"
        ></div>
        <Sidebar />
        <EditorPane />
        <PluginDock />
      </div>
      <SettingsModal />
      <CommandPalette />
      <UpdateDialog />
      <MathDialog />
      <AnnotationDialog />
      <LinkDialog />
      <ContextMenu />
      <SlashMenu />
      <TutorialModal />
      <ImageLightbox />
    </template>
    <TerminalPanel />
    <StatusBar v-show="!mindmapOpen" />
    <PluginMarketModal />
    <ToastHost />
  </div>
</template>