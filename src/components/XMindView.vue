<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, ref, watch } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { isTauri } from '@tauri-apps/api/core'
import { useEditorStore } from '../stores/editor'
import { isDark } from '../composables/useTheme'
import { xmindReloadTick } from '../composables/useXmindEvents'
import { openXmindEmbedInEditor } from '../composables/useXmindEmbed'
import {
  readXmindDocumentFromPath,
  renderXmindSvg,
  resolveXmindPath,
} from '../mindmap/embed'
import type { MindMapDocument } from '../mindmap/types'
import { baseNameOf } from '../utils/path'
import AppIcon from './AppIcon.vue'

const props = defineProps(nodeViewProps)
const editorStore = useEditorStore()

const src = computed(() => String(props.node.attrs.src ?? ''))
const alt = computed(() => String(props.node.attrs.alt ?? ''))
const activePath = computed(() => editorStore.activeTab?.path ?? null)
const resolved = computed(() => resolveXmindPath(src.value, activePath.value))

const loading = ref(true)
const error = ref('')
const svg = ref('')
const docRef = shallowRef<MindMapDocument | null>(null)
const sheetIndex = ref(0)

const sheets = computed(() =>
  (docRef.value?.sheets || []).map((sheet, index) => ({
    id: sheet.id,
    title: sheet.title || `画布 ${index + 1}`,
  })),
)
const displayName = computed(() => {
  if (alt.value) return alt.value
  return baseNameOf(src.value) || 'XMind 思维导图'
})

let loadToken = 0

function errorText(err: unknown): string {
  return typeof err === 'string' ? err : err instanceof Error ? err.message : String(err)
}

function renderCurrent() {
  const doc = docRef.value
  if (!doc) return
  try {
    const result = renderXmindSvg(doc, isDark.value, sheetIndex.value)
    svg.value = result.svg
    error.value = ''
  } catch (err) {
    svg.value = ''
    error.value = errorText(err)
  }
}

async function loadDocument() {
  const token = ++loadToken
  loading.value = true
  error.value = ''
  svg.value = ''
  docRef.value = null
  const target = resolved.value
  if (!target.abs) {
    error.value = target.error ?? 'XMind 路径无效'
    loading.value = false
    return
  }
  if (!isTauri()) {
    error.value = 'XMind 文件嵌入仅在桌面端可用'
    loading.value = false
    return
  }
  try {
    const doc = await readXmindDocumentFromPath(target.abs)
    if (token !== loadToken) return
    docRef.value = doc
    sheetIndex.value = 0
    renderCurrent()
  } catch (err) {
    if (token !== loadToken) return
    error.value = errorText(err)
  } finally {
    if (token === loadToken) loading.value = false
  }
}

function openInEditor() {
  openXmindEmbedInEditor(src.value)
}

function reload() {
  void loadDocument()
}

watch([src, activePath, xmindReloadTick], () => {
  void loadDocument()
}, { immediate: true })

watch([sheetIndex, isDark], () => {
  if (docRef.value) renderCurrent()
})

onBeforeUnmount(() => {
  loadToken++
})
</script>

<template>
  <NodeViewWrapper class="xmind-node" contenteditable="false" data-xmind-node>
    <div class="xmind-header">
      <div class="xmind-heading">
        <span class="xmind-label">
          <AppIcon name="mindmap" :size="14" />
          <span class="xmind-title">{{ displayName }}</span>
        </span>
        <span class="xmind-path" :title="resolved.abs || src">{{ src }}</span>
      </div>
      <div class="xmind-actions">
        <select
          v-if="sheets.length > 1"
          v-model.number="sheetIndex"
          class="xmind-sheet-select"
          title="切换画布"
          @mousedown.stop
          @click.stop
        >
          <option v-for="(sheet, index) in sheets" :key="sheet.id" :value="index">
            {{ sheet.title }}
          </option>
        </select>
        <button
          type="button"
          class="mini-btn"
          title="重新读取 XMind 文件"
          @mousedown.prevent.stop
          @click.stop="reload"
        >
          <AppIcon name="refresh" :size="12" />
          <span>刷新</span>
        </button>
        <button
          type="button"
          class="mini-btn mini-btn-primary"
          title="在思维导图编辑器中打开"
          @mousedown.prevent.stop
          @click.stop="openInEditor"
        >
          <AppIcon name="edit" :size="12" />
          <span>打开编辑</span>
        </button>
      </div>
    </div>
    <div class="xmind-canvas">
      <div v-if="loading" class="xmind-placeholder">正在加载思维导图…</div>
      <div v-else-if="error" class="xmind-placeholder xmind-error">
        <strong>无法加载 XMind 文件：</strong>
        <span>{{ error }}</span>
        <div class="xmind-error-path">{{ resolved.abs || src }}</div>
      </div>
      <div
        v-else
        class="xmind-svg"
        title="双击在思维导图编辑器中打开"
        v-html="svg"
        @dblclick.stop="openInEditor"
      ></div>
    </div>
  </NodeViewWrapper>
</template>
