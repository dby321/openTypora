<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { settings } from '../composables/useSettings'
import {
  deleteAnnotationAt,
  openEditAnnotationAt,
  readAnnotationFileContent,
} from '../composables/useAnnotations'
import AppIcon from './AppIcon.vue'

const props = defineProps(nodeViewProps)
const comment = computed(() => String(props.node.attrs.comment ?? ''))
const file = computed(() => String(props.node.attrs.file ?? ''))
const open = ref(false)
const loading = ref(false)
const fileContent = ref('')
const loadError = ref('')
const popStyle = ref<Record<string, string>>({})
const badgeRef = ref<HTMLElement | null>(null)
const popRef = ref<HTMLElement | null>(null)

const badgeTitle = computed(() => {
  if (file.value) return `批注文件：${file.value}`
  return comment.value ? `批注：${comment.value}` : '批注'
})

function currentPos(): number {
  const getPos = props.getPos as (() => number | undefined) | undefined
  const pos = typeof getPos === 'function' ? getPos() : undefined
  return typeof pos === 'number' ? pos : -1
}

async function refreshFile() {
  if (!file.value) return
  loading.value = true
  loadError.value = ''
  fileContent.value = ''
  try {
    fileContent.value = await readAnnotationFileContent(file.value)
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err)
  } finally {
    loading.value = false
  }
}

function positionPopover() {
  const rect = badgeRef.value?.getBoundingClientRect()
  if (!rect) {
    popStyle.value = { position: 'fixed', top: '80px', left: '24px', zIndex: '90' }
    return
  }
  const width = 320
  let left = rect.left
  if (left + width > window.innerWidth - 12) left = window.innerWidth - width - 12
  left = Math.max(12, left)
  let top = rect.bottom + 8
  if (top + 280 > window.innerHeight && rect.top > 300) {
    top = Math.max(12, rect.top - 280)
  }
  popStyle.value = {
    position: 'fixed',
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    zIndex: '90',
  }
}

function closePopover() {
  open.value = false
}

async function toggleOpen(event: MouseEvent) {
  event.stopPropagation()
  if (open.value) {
    closePopover()
    return
  }
  open.value = true
  positionPopover()
  if (file.value) await refreshFile()
}

function onEdit() {
  const pos = currentPos()
  closePopover()
  if (pos >= 0) openEditAnnotationAt(pos)
}

function onDelete() {
  const pos = currentPos()
  closePopover()
  if (pos >= 0) deleteAnnotationAt(pos)
}

function onDocMouseDown(event: MouseEvent) {
  if (!open.value) return
  const target = event.target as Node | null
  if (!target) return
  if (badgeRef.value?.contains(target) || popRef.value?.contains(target)) return
  closePopover()
}

function onViewportChange() {
  if (open.value) closePopover()
}

watch(
  () => props.node.attrs.file,
  () => {
    if (open.value && file.value) void refreshFile()
    else {
      fileContent.value = ''
      loadError.value = ''
    }
  },
)

watch(
  () => props.node.attrs.comment,
  () => {
    if (open.value && !file.value) positionPopover()
  },
)

onMounted(() => {
  document.addEventListener('mousedown', onDocMouseDown, true)
  window.addEventListener('scroll', onViewportChange, true)
  window.addEventListener('resize', onViewportChange)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocMouseDown, true)
  window.removeEventListener('scroll', onViewportChange, true)
  window.removeEventListener('resize', onViewportChange)
})
</script>

<template>
  <NodeViewWrapper
    as="span"
    class="annotation-node"
    :class="{ 'annotation-node-open': open, 'annotation-node-file': !!file }"
    contenteditable="false"
    :data-annotation-file="file || undefined"
  >
    <button
      ref="badgeRef"
      type="button"
      class="annotation-badge"
      :title="badgeTitle"
      @mousedown.stop.prevent
      @click="toggleOpen"
    >
      <AppIcon name="annotation" :size="12" />
      <span>批注</span>
      <AppIcon v-if="file" name="link" :size="10" class="annotation-badge-link" />
    </button>
  </NodeViewWrapper>
  <Teleport to="body">
    <div
      v-if="open"
      ref="popRef"
      class="annotation-popover"
      :style="popStyle"
      @mousedown.stop
      @click.stop
    >
      <div class="annotation-popover-head">
        <span class="annotation-popover-title">
          <AppIcon name="annotation" :size="13" />
          <span>批注</span>
        </span>
        <button
          v-if="file"
          type="button"
          class="annotation-popover-icon"
          title="重新读取批注文件"
          @click="refreshFile"
        >
          <AppIcon name="refresh" :size="13" />
        </button>
      </div>
      <div v-if="file" class="annotation-popover-file" :title="file">
        <AppIcon name="link" :size="12" />
        <span class="truncate">{{ file }}</span>
      </div>
      <div class="annotation-popover-body">
        <div v-if="file && loading" class="annotation-popover-muted">正在读取批注文件…</div>
        <div v-else-if="file && loadError" class="annotation-popover-error">{{ loadError }}</div>
        <div v-else class="annotation-popover-text">{{ file ? fileContent : comment || '（空批注）' }}</div>
      </div>
      <div v-if="!settings.readOnly" class="annotation-popover-actions">
        <button type="button" class="annotation-popover-btn" @click="onEdit">
          <AppIcon name="edit" :size="13" />
          <span>编辑</span>
        </button>
        <button
          type="button"
          class="annotation-popover-btn annotation-popover-danger"
          @click="onDelete"
        >
          <AppIcon name="trash" :size="13" />
          <span>删除</span>
        </button>
      </div>
    </div>
  </Teleport>
</template>
