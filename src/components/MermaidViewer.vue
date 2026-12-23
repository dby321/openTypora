<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { parseSvgSize } from '../utils/svgSize'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    svg: string
    inlineMaxHeight?: number
    compact?: boolean
  }>(),
  {
    inlineMaxHeight: 480,
    compact: false,
  },
)

const MIN_SCALE = 0.25
const MAX_SCALE = 5
const inlineScrollRef = ref<HTMLElement | null>(null)
const fullScrollRef = ref<HTMLElement | null>(null)

const mode = ref<'fit' | 'manual'>('fit')
const manualScale = ref(1)
const inlineFitScale = ref(1)

const fullScale = ref(1)
const fullFitScale = ref(1)
const fullMode = ref<'fit' | 'manual'>('fit')
const fullscreenOpen = ref(false)

const baseSize = computed(() => parseSvgSize(props.svg))

const activeInlineScale = computed(() => (mode.value === 'fit' ? inlineFitScale.value : manualScale.value))
const scaledWidth = computed(() => Math.max(20, Math.round(baseSize.value.width * activeInlineScale.value * 100) / 100))
const scaledHeight = computed(() => Math.max(20, Math.round(baseSize.value.height * activeInlineScale.value * 100) / 100))

const activeFullScale = computed(() => (fullMode.value === 'fit' ? fullFitScale.value : fullScale.value))
const fullScaledWidth = computed(() => Math.max(20, Math.round(baseSize.value.width * activeFullScale.value * 100) / 100))
const fullScaledHeight = computed(() => Math.max(20, Math.round(baseSize.value.height * activeFullScale.value * 100) / 100))

const percentLabel = computed(() => Math.round(activeInlineScale.value * 100) + '%')
const fullPercentLabel = computed(() => Math.round(activeFullScale.value * 100) + '%')

function clampScale(value: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(value * 1000) / 1000))
}

function computeInlineFitScale(): number {
  const el = inlineScrollRef.value
  if (!el) return 1
  const available = Math.max(80, el.clientWidth - 28)
  return clampScale(Math.min(1.5, available / baseSize.value.width))
}

function fitInline() {
  mode.value = 'fit'
  inlineFitScale.value = computeInlineFitScale()
}

function applyInlineManualScale(next: number, anchorX?: number, anchorY?: number) {
  const el = inlineScrollRef.value
  const prevScale = activeInlineScale.value
  const scale = clampScale(next)
  if (el && anchorX !== undefined && anchorY !== undefined && prevScale > 0) {
    const contentX = (el.scrollLeft + anchorX) / prevScale
    const contentY = (el.scrollTop + anchorY) / prevScale
    mode.value = 'manual'
    manualScale.value = scale
    nextTick(() => {
      el.scrollLeft = Math.max(0, contentX * scale - anchorX)
      el.scrollTop = Math.max(0, contentY * scale - anchorY)
    })
    return
  }
  mode.value = 'manual'
  manualScale.value = scale
}

function zoomInlineBy(factor: number) {
  const el = inlineScrollRef.value
  const ax = el ? el.clientWidth / 2 : undefined
  const ay = el ? el.clientHeight / 2 : undefined
  applyInlineManualScale(activeInlineScale.value * factor, ax, ay)
}

function computeFullFitScale(): number {
  const vw = fullScrollRef.value?.clientWidth || Math.max(320, window.innerWidth - 80)
  const vh = fullScrollRef.value?.clientHeight || Math.max(240, window.innerHeight - 110)
  return clampScale(Math.min(vw / baseSize.value.width, vh / baseSize.value.height, 3))
}

function fitFull() {
  fullMode.value = 'fit'
  nextTick(() => {
    fullFitScale.value = computeFullFitScale()
  })
}

function actualSizeFull() {
  fullMode.value = 'manual'
  fullScale.value = 1
}

function zoomFullBy(factor: number, anchorX?: number, anchorY?: number) {
  const el = fullScrollRef.value
  const ax = anchorX ?? (el ? el.clientWidth / 2 : 0)
  const ay = anchorY ?? (el ? el.clientHeight / 2 : 0)
  const prevScale = activeFullScale.value
  const nextScale = clampScale(prevScale * factor)
  if (el) {
    const contentX = (el.scrollLeft + ax) / prevScale
    const contentY = (el.scrollTop + ay) / prevScale
    fullMode.value = 'manual'
    fullScale.value = nextScale
    nextTick(() => {
      el.scrollLeft = Math.max(0, contentX * nextScale - ax)
      el.scrollTop = Math.max(0, contentY * nextScale - ay)
    })
  } else {
    fullMode.value = 'manual'
    fullScale.value = nextScale
  }
}

function onWheelInline(e: WheelEvent) {
  if (!(e.ctrlKey || e.metaKey)) return
  e.preventDefault()
  e.stopPropagation()
  const el = inlineScrollRef.value
  const rect = el?.getBoundingClientRect()
  const ax = rect ? e.clientX - rect.left : undefined
  const ay = rect ? e.clientY - rect.top : undefined
  applyInlineManualScale(activeInlineScale.value * (e.deltaY < 0 ? 1.15 : 1 / 1.15), ax, ay)
}

function onWheelFull(e: WheelEvent) {
  if (!(e.ctrlKey || e.metaKey)) return
  e.preventDefault()
  e.stopPropagation()
  const rect = fullScrollRef.value?.getBoundingClientRect()
  const ax = rect ? e.clientX - rect.left : undefined
  const ay = rect ? e.clientY - rect.top : undefined
  zoomFullBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, ax, ay)
}

interface DragState {
  el: HTMLElement
  startX: number
  startY: number
  scrollLeft: number
  scrollTop: number
  pointerId: number
}
let dragState: DragState | null = null

function startDrag(e: PointerEvent, el: HTMLElement | null) {
  if (!el || e.button !== 0) return
  if ((e.target as HTMLElement | null)?.closest('.mv-toolbar')) return
  if (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight) return
  dragState = { el, startX: e.clientX, startY: e.clientY, scrollLeft: el.scrollLeft, scrollTop: el.scrollTop, pointerId: e.pointerId }
  el.classList.add('mv-dragging')
  try { el.setPointerCapture(e.pointerId) } catch { /* ignore */ }
}

function moveDrag(e: PointerEvent) {
  if (!dragState) return
  const dx = e.clientX - dragState.startX
  const dy = e.clientY - dragState.startY
  if (Math.abs(dx) + Math.abs(dy) < 3) return
  dragState.el.scrollLeft = dragState.scrollLeft - dx
  dragState.el.scrollTop = dragState.scrollTop - dy
}

function endDrag() {
  if (!dragState) return
  dragState.el.classList.remove('mv-dragging')
  try { dragState.el.releasePointerCapture(dragState.pointerId) } catch { /* ignore */ }
  dragState = null
}

function onKeyCapture(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation()
    closeFullscreen()
    return
  }
  if (e.key === '=' || e.key === '+') {
    e.preventDefault()
    e.stopPropagation()
    zoomFullBy(1.2)
  } else if (e.key === '-') {
    e.preventDefault()
    e.stopPropagation()
    zoomFullBy(1 / 1.2)
  }
}

function openFullscreen() {
  if (!props.svg || fullscreenOpen.value) return
  fullscreenOpen.value = true
  fullMode.value = 'fit'
  nextTick(() => {
    fitFull()
    window.addEventListener('keydown', onKeyCapture, true)
  })
}

function closeFullscreen() {
  if (!fullscreenOpen.value) return
  fullscreenOpen.value = false
  window.removeEventListener('keydown', onKeyCapture, true)
  endDrag()
}

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  fitInline()
  if (typeof ResizeObserver !== 'undefined' && inlineScrollRef.value) {
    resizeObserver = new ResizeObserver(() => {
      if (mode.value === 'fit') inlineFitScale.value = computeInlineFitScale()
    })
    resizeObserver.observe(inlineScrollRef.value)
  }
  inlineScrollRef.value?.addEventListener('wheel', onWheelInline, { passive: false })
  if (fullScrollRef.value) fullScrollRef.value.addEventListener('wheel', onWheelFull, { passive: false })
})

watch(fullscreenOpen, (open) => {
  if (open && fullScrollRef.value) fullScrollRef.value.addEventListener('wheel', onWheelFull, { passive: false })
})

watch(
  () => props.svg,
  () => {
    if (mode.value === 'fit') nextTick(() => { inlineFitScale.value = computeInlineFitScale() })
  },
)

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  inlineScrollRef.value?.removeEventListener('wheel', onWheelInline)
  fullScrollRef.value?.removeEventListener('wheel', onWheelFull)
  window.removeEventListener('keydown', onKeyCapture, true)
  closeFullscreen()
})
</script>

<template>
  <div class="mv-root" v-bind="$attrs">
    <div class="mv-inline-head" :class="{ 'mv-inline-head-compact': compact }">
      <span v-if="!compact" class="mv-label">图表预览</span>
      <div class="mv-toolbar">
        <template v-if="!compact">
          <button type="button" title="缩小" @mousedown.prevent.stop @click.stop="zoomInlineBy(1 / 1.25)">−</button>
          <button type="button" class="mv-pct" title="恢复适应宽度" @mousedown.prevent.stop @click.stop="fitInline">{{ percentLabel }}</button>
          <button type="button" title="放大" @mousedown.prevent.stop @click.stop="zoomInlineBy(1.25)">+</button>
          <button type="button" class="mv-fit" title="适应宽度" @mousedown.prevent.stop @click.stop="fitInline">适应宽度</button>
        </template>
        <button v-if="compact" type="button" title="放大图表" @mousedown.prevent.stop @click.stop="zoomInlineBy(1.25)">+</button>
        <button type="button" class="mv-open-full" title="全屏放大查看图表（支持缩放与拖拽平移）" @mousedown.prevent.stop @click.stop="openFullscreen">放大查看</button>
      </div>
    </div>
    <div
      ref="inlineScrollRef"
      class="mv-viewport"
      :style="{ maxHeight: inlineMaxHeight + 'px' }"
      @pointerdown="startDrag($event, inlineScrollRef)"
      @pointermove="moveDrag"
      @pointerup="endDrag"
      @pointercancel="endDrag"
      @dblclick.stop="openFullscreen"
    >
      <div class="mv-canvas" :style="{ width: scaledWidth + 'px', height: scaledHeight + 'px' }">
        <div class="mv-svg" v-html="svg"></div>
      </div>
    </div>
  </div>

  <Teleport to="body">
    <div v-if="fullscreenOpen" class="mv-overlay" @mousedown.self="closeFullscreen" @click.stop>
      <div class="mv-modal" role="dialog" aria-modal="true" aria-label="Mermaid 图表放大查看">
        <header class="mv-modal-head">
          <div class="mv-modal-title">
            <strong>Mermaid 图表放大查看</strong>
            <span>滚轮配合 Ctrl 缩放 · 按住拖拽平移 · 双击或 Esc 关闭</span>
          </div>
          <div class="mv-modal-actions">
            <button type="button" class="mv-modal-btn" title="缩小" @click="zoomFullBy(1 / 1.2)">−</button>
            <button type="button" class="mv-modal-btn mv-modal-pct" title="恢复适应窗口" @click="fitFull">{{ fullPercentLabel }}</button>
            <button type="button" class="mv-modal-btn" title="放大" @click="zoomFullBy(1.2)">+</button>
            <button type="button" class="mv-modal-btn" @click="fitFull">适应窗口</button>
            <button type="button" class="mv-modal-btn" @click="actualSizeFull">100% 原始尺寸</button>
            <button type="button" class="mv-modal-close" title="关闭 (Esc)" @click="closeFullscreen">✕</button>
          </div>
        </header>
        <div
          ref="fullScrollRef"
          class="mv-modal-body"
          @pointerdown="startDrag($event, fullScrollRef)"
          @pointermove="moveDrag"
          @pointerup="endDrag"
          @pointercancel="endDrag"
        >
          <div class="mv-canvas" :style="{ width: fullScaledWidth + 'px', height: fullScaledHeight + 'px' }">
            <div class="mv-svg" v-html="svg"></div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.mv-root {
  display: flex;
  flex-direction: column;
  width: 100%;
  background: var(--panel);
}
.mv-inline-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 34px;
  padding: 4px 8px 4px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--panel-2, var(--panel));
}
.mv-inline-head-compact {
  justify-content: flex-end;
}
.mv-label {
  font-size: 11px;
  color: var(--muted);
}
.mv-toolbar {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.mv-toolbar button {
  height: 24px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--foreground, var(--text));
  font-size: 11.5px;
  line-height: 1;
  cursor: pointer;
}
.mv-toolbar button:hover {
  background: var(--primary-soft);
  color: var(--primary);
  border-color: var(--border);
}
.mv-toolbar .mv-pct {
  min-width: 44px;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-variant-numeric: tabular-nums;
}
.mv-toolbar .mv-open-full {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}
.mv-viewport {
  width: 100%;
  overflow: auto;
  padding: 12px 14px;
  cursor: default;
  background: var(--background, var(--bg));
}
.mv-viewport.mv-dragging,
.mv-modal-body.mv-dragging {
  cursor: grabbing;
  user-select: none;
}
.mv-canvas {
  margin: 0 auto;
}
.mv-svg,
.mv-svg :deep(svg) {
  display: block;
  width: 100% !important;
  height: 100% !important;
  max-width: none !important;
}
.mv-overlay {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  background: rgba(5, 8, 18, 0.72);
  backdrop-filter: blur(4px);
}
.mv-modal {
  display: flex;
  flex: 1;
  flex-direction: column;
  margin: 18px;
  min-height: 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--background);
  overflow: hidden;
  box-shadow: 0 32px 90px rgba(0, 0, 0, 0.5);
}
.mv-modal-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--panel);
}
.mv-modal-title {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--foreground);
}
.mv-modal-title strong {
  font-size: 13px;
}
.mv-modal-title span {
  font-size: 11px;
  color: var(--muted);
}
.mv-modal-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.mv-modal-btn {
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--background);
  color: var(--foreground);
  font-size: 12px;
  cursor: pointer;
}
.mv-modal-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
}
.mv-modal-pct {
  min-width: 58px;
  font-family: "JetBrains Mono", Consolas, monospace;
}
.mv-modal-close {
  width: 30px;
  height: 30px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}
.mv-modal-close:hover {
  color: var(--foreground);
  border-color: var(--border);
}
.mv-modal-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 24px;
  background: var(--background);
}
</style>