<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useEditorStore } from './stores/editor'
import { initEditor } from './composables/useEditor'
import { initTheme } from './composables/useTheme'
import { newFile, openFile, saveFile } from './composables/useFiles'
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
      saveFile()
      break
    case 'o':
      event.preventDefault()
      openFile()
      break
    case 'n':
      event.preventDefault()
      newFile()
      break
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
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
