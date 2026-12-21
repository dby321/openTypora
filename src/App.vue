<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type { UnlistenFn } from '@tauri-apps/api/event'
import { confirm } from '@tauri-apps/plugin-dialog'
import { useEditorStore } from './stores/editor'
import { initEditor, toggleSourceMode } from './composables/useEditor'
import { initTheme } from './composables/useTheme'
import { closeTab, newFile, openFile, saveFile, saveFileAs } from './composables/useFiles'
import TabBar from './components/TabBar.vue'
import Toolbar from './components/Toolbar.vue'
import Sidebar from './components/Sidebar.vue'
import EditorPane from './components/EditorPane.vue'
import StatusBar from './components/StatusBar.vue'

const store = useEditorStore()
if (store.tabs.length === 0) store.newTab()
initEditor()
initTheme()

function onKeydown(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey)) return
  switch (event.key.toLowerCase()) {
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
      newFile()
      break
    case 'w':
      event.preventDefault()
      if (store.activeTab) closeTab(store.activeTab.id)
      break
    case '/':
      event.preventDefault()
      toggleSourceMode()
      break
  }
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (store.tabs.some((t) => t.dirty)) {
    event.preventDefault()
    event.returnValue = ''
  }
}

let unlistenClose: UnlistenFn | null = null

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  if (!isTauri()) {
    window.addEventListener('beforeunload', onBeforeUnload)
    return
  }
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
    if (ok) await getCurrentWindow().destroy()
  })
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
  unlistenClose?.()
})
</script>

<template>
  <div class="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
    <TabBar />
    <Toolbar />
    <div class="flex min-h-0 flex-1">
      <Sidebar />
      <EditorPane />
    </div>
    <StatusBar />
  </div>
</template>
