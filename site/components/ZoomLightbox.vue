<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { parseSvgSize } from '../utils/svgSize'
import SiteIcon from './SiteIcon.vue'

const props = defineProps<{ open: boolean; src?: string; svg?: string; title?: string }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void }>()

const bodyRef = ref<HTMLElement | null>(null)
const zoom = ref(1)
const baseWidth = ref(1100)

const fitWidth = computed(() => {
  const vw = typeof window !== 'undefined' ? window.innerWidth - 96 : 1000
  return Math.min(vw, baseWidth.value)
})
const displayWidth = computed(() => Math.max(80, Math.round(fitWidth.value * zoom.value * 100) / 100))
const pct = computed(() => Math.round(zoom.value * 100) + '%')

function resetFit() { zoom.value = 1 }
function zoomBy(factor: number) {
  zoom.value = Math.min(5, Math.max(0.25, Math.round(zoom.value * factor * 100) / 100))
}

function onWheel(e: WheelEvent) {
  if (!(e.ctrlKey || e.metaKey)) return
  e.preventDefault()
  zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15)
}

function onKeyCapture(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation()
    close()
  }
}

let listenerAdded = false
function close() {
  emit('update:open', false)
  if (listenerAdded) {
    window.removeEventListener('keydown', onKeyCapture, true)
    listenerAdded = false
  }
}

watch(() => props.open, (open) => {
  if (open) {
    if (props.svg) baseWidth.value = parseSvgSize(props.svg).width || 900
    else if (props.src && props.src.includes('screenshot')) baseWidth.value = 1600
    else baseWidth.value = 1000
    zoom.value = 1
    nextTick(() => {
      if (bodyRef.value) bodyRef.value.addEventListener('wheel', onWheel, { passive: false })
      window.addEventListener('keydown', onKeyCapture, true)
      listenerAdded = true
    })
  } else if (listenerAdded) {
    window.removeEventListener('keydown', onKeyCapture, true)
    listenerAdded = false
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyCapture, true)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="zl-overlay" @mousedown.self="close">
      <div class="zl-modal" role="dialog" aria-modal="true" :aria-label="title || '放大查看'">
        <header class="zl-head">
          <strong class="zl-title">{{ title || '放大查看' }}（Ctrl+滚轮缩放 · Esc 关闭）</strong>
          <div class="zl-btns">
            <button type="button" class="zl-btn" @click="zoomBy(1 / 1.25)">−</button>
            <button type="button" class="zl-btn zl-pct" @click="resetFit">{{ pct }}</button>
            <button type="button" class="zl-btn" @click="zoomBy(1.25)">+</button>
            <button type="button" class="zl-btn" @click="resetFit">适应窗口</button>
            <button type="button" class="zl-btn" aria-label="关闭放大查看" @click="close"><SiteIcon name="close" :size="15" /></button>
          </div>
        </header>
        <div ref="bodyRef" class="zl-body">
          <img v-if="src" :src="src" :alt="title || '预览大图'" :style="{ width: displayWidth + 'px' }" class="zl-img" draggable="false" />
          <div v-else-if="svg" class="zl-svg" :style="{ width: displayWidth + 'px' }" v-html="svg"></div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.zl-overlay { position: fixed; inset: 0; z-index: 250; background: rgba(4, 6, 14, 0.78); backdrop-filter: blur(4px); display: flex; }
.zl-modal { flex: 1; margin: 20px; display: flex; flex-direction: column; min-height: 0; border: 1px solid var(--border-strong); border-radius: 14px; background: var(--panel); overflow: hidden; box-shadow: var(--shadow-lg); }
.zl-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--border); }
.zl-title { font-size: 13px; }
.zl-btns { display: flex; align-items: center; gap: 6px; }
.zl-btn { height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 7px; background: var(--bg-soft); color: var(--text); font-size: 12px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.zl-btn:hover { border-color: var(--primary); color: var(--primary); }
.zl-pct { min-width: 54px; font-family: "JetBrains Mono", Consolas, monospace; }
.zl-body { flex: 1; overflow: auto; padding: 20px; background: var(--bg); }
.zl-img { display: block; height: auto; margin: 0 auto; border-radius: 8px; }
.zl-svg { margin: 0 auto; }
.zl-svg :deep(svg) { width: 100% !important; height: auto !important; max-width: none !important; display: block; }
</style>
