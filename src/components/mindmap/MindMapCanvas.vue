<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMindmapStore } from '../../stores/mindmap'
import { layoutMindMap } from '../../mindmap/layout'
import { computeBoundaryBoxes, computeRelationships, computeSummaries } from '../../mindmap/overlays'
import { resolveMapTheme } from '../../mindmap/themes'
import { getMarker } from '../../mindmap/markers'
import { isDark } from '../../composables/useTheme'
import { openExternalUrl } from '../../composables/useBrowser'
import { showToast } from '../../composables/useToast'
import type { LayoutNode, Topic } from '../../mindmap/types'

const store = useMindmapStore()
const viewportRef = ref<HTMLDivElement | null>(null)
const pan = ref({ x: 180, y: 200 })
const zoom = ref(1)
const dragging = ref<{ id: string; x: number; y: number; targetId: string | null; placement: 'child' | 'before' | 'after' } | null>(null)
const editInputRef = ref<HTMLTextAreaElement | null>(null)
let editOriginal = ''
let panState: { startX: number; startY: number; startPanX: number; startPanY: number } | null = null
let dragCandidate: { id: string; startX: number; startY: number; moved: boolean } | null = null
let suppressClickUntil = 0
let resizeObserver: ResizeObserver | null = null

const sheet = computed(() => store.activeSheet)
const theme = computed(() => resolveMapTheme(sheet.value.theme, isDark.value))
const layout = computed(() => layoutMindMap(sheet.value, isDark.value))
const boundaryBoxes = computed(() => computeBoundaryBoxes(sheet.value, layout.value))
const summaries = computed(() => computeSummaries(sheet.value, layout.value))
const relationships = computed(() => computeRelationships(sheet.value, layout.value))

function summaryBracketPath(box: (typeof summaries.value)[number]): string {
  if (box.side === 'right') {
    const mx = box.groupBounds.maxX + 16
    const my = (box.groupBounds.minY + box.groupBounds.maxY) / 2
    return `M ${box.groupBounds.maxX + 8} ${box.groupBounds.minY + 4} L ${mx} ${box.groupBounds.minY + 4} L ${mx} ${box.groupBounds.maxY - 4} L ${box.groupBounds.maxX + 8} ${box.groupBounds.maxY - 4} M ${mx} ${my} L ${box.x} ${box.y + box.height / 2}`
  }
  const my = box.groupBounds.maxY + 16
  const mx = (box.groupBounds.minX + box.groupBounds.maxX) / 2
  return `M ${box.groupBounds.minX + 4} ${box.groupBounds.maxY + 8} L ${box.groupBounds.minX + 4} ${my} L ${box.groupBounds.maxX - 4} ${my} L ${box.groupBounds.maxX - 4} ${box.groupBounds.maxY + 8} M ${mx} ${my} L ${box.x + box.width / 2} ${box.y}`
}

const stageStyle = computed(() => ({
  transform: `translate(${pan.value.x}px, ${pan.value.y}px) scale(${zoom.value})`,
}))

function fitView() {
  const el = viewportRef.value
  if (!el) return
  const bounds = layout.value.bounds
  const width = Math.max(bounds.width, 120)
  const height = Math.max(bounds.height, 80)
  const pad = 70
  const availableW = Math.max(200, el.clientWidth - pad * 2)
  const availableH = Math.max(150, el.clientHeight - pad * 2)
  const scale = Math.max(0.2, Math.min(1.15, Math.min(availableW / width, availableH / height)))
  zoom.value = Math.round(scale * 100) / 100
  pan.value = {
    x: el.clientWidth / 2 - ((bounds.minX + bounds.maxX) / 2) * zoom.value,
    y: el.clientHeight / 2 - ((bounds.minY + bounds.maxY) / 2) * zoom.value,
  }
}

function focusNode(id: string) {
  const el = viewportRef.value
  const node = layout.value.nodeMap.get(id)
  if (!el || !node) return
  if (zoom.value < 0.72) zoom.value = 0.9
  pan.value = {
    x: el.clientWidth / 2 - node.x * zoom.value,
    y: el.clientHeight / 2 - node.y * zoom.value,
  }
}

function zoomBy(delta: number, centerX?: number, centerY?: number) {
  const el = viewportRef.value
  if (!el) return
  const cx = centerX ?? el.clientWidth / 2
  const cy = centerY ?? el.clientHeight / 2
  const old = zoom.value
  const next = Math.max(0.2, Math.min(2.5, Math.round((old + delta) * 10) / 10))
  if (next === old) return
  const worldX = (cx - pan.value.x) / old
  const worldY = (cy - pan.value.y) / old
  zoom.value = next
  pan.value = { x: cx - worldX * next, y: cy - worldY * next }
}

function zoomIn() {
  zoomBy(0.1)
}
function zoomOut() {
  zoomBy(-0.1)
}
function resetZoom() {
  const el = viewportRef.value
  if (!el) return
  zoom.value = 1
  pan.value = { x: el.clientWidth / 2, y: el.clientHeight / 2 }
}

function onWheel(event: WheelEvent) {
  if (event.ctrlKey || event.metaKey) {
    const rect = viewportRef.value?.getBoundingClientRect()
    if (!rect) return
    zoomBy(event.deltaY > 0 ? -0.1 : 0.1, event.clientX - rect.left, event.clientY - rect.top)
  } else {
    pan.value = {
      x: pan.value.x - event.deltaX,
      y: pan.value.y - event.deltaY,
    }
  }
}

function onBackgroundPointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  const target = event.target as HTMLElement
  if (target.closest('[data-node-id], .mm-summary-card, button, input, textarea, select')) return
  if (store.selectedIds.length > 0 || store.selectedRelationshipId || store.selectedBoundaryId || store.selectedSummaryId) {
    store.clearSelection()
  }
  panState = { startX: event.clientX, startY: event.clientY, startPanX: pan.value.x, startPanY: pan.value.y }
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
}

function onWindowPointerMove(event: PointerEvent) {
  if (panState) {
    pan.value = {
      x: panState.startPanX + (event.clientX - panState.startX),
      y: panState.startPanY + (event.clientY - panState.startY),
    }
    return
  }
  if (dragCandidate) {
    const dx = event.clientX - dragCandidate.startX
    const dy = event.clientY - dragCandidate.startY
    if (!dragCandidate.moved && Math.hypot(dx, dy) > 6) {
      if (dragCandidate.id === store.root.id) {
        dragCandidate = null
        return
      }
      dragCandidate.moved = true
      const node = layout.value.nodeMap.get(dragCandidate.id)
      dragging.value = {
        id: dragCandidate.id,
        x: event.clientX,
        y: event.clientY,
        targetId: null,
        placement: 'child',
      }
      void node
    }
    if (dragCandidate.moved && dragging.value) {
      const el = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-node-id]') as HTMLElement | null
      const targetId = el?.getAttribute('data-node-id') || null
      let placement: 'child' | 'before' | 'after' = 'child'
      if (el && targetId && targetId !== dragCandidate.id) {
        const rect = el.getBoundingClientRect()
        const ny = (event.clientY - rect.top) / Math.max(1, rect.height)
        const nx = (event.clientX - rect.left) / Math.max(1, rect.width)
        if (store.activeSheet.structure === 'org' || store.activeSheet.structure === 'tree') {
          if (ny < 0.24 && targetId !== store.root.id) placement = 'before'
          else if (ny > 0.76 && targetId !== store.root.id) placement = 'after'
        } else {
          if (nx < 0.22 && targetId !== store.root.id) placement = 'before'
          else if (nx > 0.78 && targetId !== store.root.id) placement = 'after'
        }
      }
      dragging.value = { ...dragging.value, x: event.clientX, y: event.clientY, targetId, placement }
    }
  }
}

function onWindowPointerUp() {
  if (panState) {
    panState = null
  }
  if (dragCandidate) {
    const candidate = dragCandidate
    dragCandidate = null
    if (candidate.moved && dragging.value) {
      const d = dragging.value
      suppressClickUntil = Date.now() + 220
      if (d.targetId && d.targetId !== d.id) {
        const ok = store.reparentTopic(d.id, d.targetId, d.placement)
        if (!ok) showToast('无法移动到该位置', 'info')
      }
    }
  }
  dragging.value = null
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
}

function onNodePointerDown(event: PointerEvent, node: LayoutNode) {
  if (event.button !== 0) return
  const target = event.target as HTMLElement
  if (target.closest('textarea, button, .mm-node-image, a')) return
  dragCandidate = { id: node.id, startX: event.clientX, startY: event.clientY, moved: false }
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
}

function onNodeClick(event: MouseEvent, node: LayoutNode) {
  if (Date.now() < suppressClickUntil) return
  const target = event.target as HTMLElement
  if (target.closest('textarea, button, .mm-node-image, a')) return
  store.selectTopic(node.id, event.ctrlKey || event.metaKey || event.shiftKey)
}

function onNodeDoubleClick(event: MouseEvent, node: LayoutNode) {
  const target = event.target as HTMLElement
  if (target.closest('button, a')) return
  startEditing(node)
}

function setEditInput(el: unknown) {
  if (el) editInputRef.value = el as HTMLTextAreaElement
}

function focusEditInput() {
  const el = editInputRef.value
  if (el && typeof el.focus === 'function') {
    el.focus()
    el.select()
  }
}

function startEditing(node: LayoutNode) {
  store.selectTopic(node.id)
  editOriginal = node.topic.title
  store.setEditing(node.id)
  nextTick(() => focusEditInput())
}

function onEditInput(event: Event, topic: Topic) {
  store.renameTopic(topic.id, (event.target as HTMLTextAreaElement).value)
}

function finishEditing(topic: Topic) {
  if (store.editingId !== topic.id) return
  if (!topic.title.trim()) store.renameTopic(topic.id, '主题')
  store.setEditing(null)
}

function cancelEditing(topic: Topic) {
  store.renameTopic(topic.id, editOriginal)
  store.setEditing(null)
}

function onEditKeydown(event: KeyboardEvent, topic: Topic) {
  if (event.key === 'Escape') {
    event.preventDefault()
    cancelEditing(topic)
  } else if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    finishEditing(topic)
  }
}

function nodeStyle(node: LayoutNode) {
  const topic = node.topic
  const style = topic.style || {}
  const t = theme.value
  const isRoot = node.depth === 0
  const shape = style.shape || 'rounded'
  const fill = style.fill || (isRoot ? t.rootFill : t.topicFill)
  const textColor = style.color || (isRoot ? t.rootText : t.topicText)
  const stroke = style.stroke || (isRoot ? t.rootStroke : t.topicStroke)
  const fontSize = style.fontSize || (isRoot ? 18 : 14)
  const noBorder = shape === 'none' || shape === 'underline'
  let borderRadius = isRoot ? '14px' : '10px'
  if (shape === 'capsule') borderRadius = `${node.height / 2}px`
  else if (shape === 'rect' || shape === 'callout') borderRadius = shape === 'callout' ? '5px' : '2px'
  else if (shape === 'ellipse' || shape === 'cloud') borderRadius = '9999px'
  else if (noBorder) borderRadius = '0px'
  return {
    left: `${node.x - node.width / 2}px`,
    top: `${node.y - node.height / 2}px`,
    width: `${node.width}px`,
    height: `${node.height}px`,
    background: noBorder ? 'transparent' : fill,
    color: textColor,
    border: noBorder ? 'none' : `1.6px ${style.borderStyle || 'solid'} ${stroke}`,
    borderBottom: shape === 'underline' ? `2px solid ${stroke}` : undefined,
    borderRadius,
    fontSize: `${fontSize}px`,
    fontWeight: style.bold || isRoot ? 700 : 500,
    fontStyle: style.italic ? 'italic' : 'normal',
    textDecoration: style.underline ? 'underline' : 'none',
    textAlign: style.align || 'center',
  }
}

function markerStyle(markerId: string) {
  const m = getMarker(markerId)
  if (!m) return { display: 'none' }
  if (m.group === 'smiley') return {}
  return { background: m.color || theme.value.muted, color: '#fff' }
}

async function openLink(topic: Topic) {
  if (!topic.href) return
  try {
    await openExternalUrl(topic.href)
  } catch (err) {
    showToast(`打开链接失败：${String(err)}`, 'error')
  }
}

function onSummaryClick(id: string) {
  store.selectSummary(id)
  const box = summaries.value.find((s) => s.summary.id === id)
  if (box) {
    const el = viewportRef.value
    if (el) {
      pan.value = {
        x: el.clientWidth / 2 - (box.x + box.width / 2) * zoom.value,
        y: el.clientHeight / 2 - (box.y + box.height / 2) * zoom.value,
      }
    }
  }
}

watch(
  () => store.activeSheetId,
  () => {
    nextTick(() => fitView())
  },
)
watch(
  () => store.activeSheet.structure,
  () => {
    nextTick(() => fitView())
  },
)
watch(
  () => store.editingId,
  (id) => {
    if (id) nextTick(() => focusEditInput())
  },
)

onMounted(() => {
  nextTick(() => fitView())
  const el = viewportRef.value
  if (el && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      // only refit when sheet changes; keep view stable on resize
    })
    resizeObserver.observe(el)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
  resizeObserver?.disconnect()
})

defineExpose({ fitView, focusNode, zoomIn, zoomOut, resetZoom })
</script>

<template>
  <div
    ref="viewportRef"
    class="mm-viewport"
    :style="{ background: sheet.background || theme.background }"
    @pointerdown="onBackgroundPointerDown"
    @wheel.prevent="onWheel"
  >
    <div class="mm-stage" :style="stageStyle">
      <svg class="mm-svg-layer mm-svg-under">
        <rect
          v-for="box in boundaryBoxes"
          :key="box.boundary.id"
          :x="box.x"
          :y="box.y"
          :width="box.width"
          :height="box.height"
          rx="22"
          :fill="box.color"
          fill-opacity="0.08"
          :stroke="box.color"
          stroke-width="1.6"
          :stroke-dasharray="box.boundary.lineStyle === 'solid' ? undefined : box.boundary.lineStyle === 'dotted' ? '2 4' : '7 5'"
          @click.stop="store.selectBoundary(box.boundary.id)"
        />
        <text
          v-for="box in boundaryBoxes.filter((b) => b.boundary.title)"
          :key="box.boundary.id + '-title'"
          :x="box.x + 14"
          :y="box.y + 16"
          font-size="11"
          font-weight="600"
          :fill="box.color"
          pointer-events="none"
        >
          {{ box.boundary.title }}
        </text>
        <path
          v-for="edge in layout.edges"
          :key="edge.id"
          :d="edge.path"
          fill="none"
          :stroke="edge.color"
          :stroke-width="sheet.lineWidth || theme.lineWidth"
          :stroke-dasharray="sheet.lineStyle === 'dashed' ? '7 5' : sheet.lineStyle === 'dotted' ? '2 4' : undefined"
          stroke-linecap="round"
        />
        <path
          v-for="box in summaries"
          :key="box.summary.id + '-bracket'"
          :d="summaryBracketPath(box)"
          fill="none"
          :stroke="box.color"
          stroke-width="1.6"
        />
      </svg>

      <div
        v-for="node in layout.nodes"
        :key="node.id"
        class="mm-node"
        :class="{
          'mm-node-root': node.depth === 0,
          'mm-node-selected': store.selectedIds.includes(node.id),
          'mm-node-editing': store.editingId === node.id,
          'mm-node-dragging': dragging?.id === node.id,
          'mm-node-drop-target': dragging?.targetId === node.id,
        }"
        :style="nodeStyle(node)"
        :data-node-id="node.id"
        @pointerdown="onNodePointerDown($event, node)"
        @click="onNodeClick($event, node)"
        @dblclick="onNodeDoubleClick($event, node)"
      >
        <div v-if="node.topic.markers?.length" class="mm-markers" contenteditable="false">
          <template v-for="markerId in node.topic.markers" :key="markerId">
            <span
              v-if="getMarker(markerId)"
              class="mm-marker"
              :class="{ 'mm-marker-plain': getMarker(markerId)?.group === 'smiley' }"
              :style="markerStyle(markerId)"
              :title="getMarker(markerId)?.label"
            >
              {{ getMarker(markerId)?.icon }}
            </span>
          </template>
        </div>

        <div v-if="node.topic.image?.src" class="mm-node-image" contenteditable="false">
          <img :src="node.topic.image.src" :alt="node.topic.image.alt || ''" draggable="false" />
        </div>

        <template v-if="store.editingId === node.id">
          <textarea
            :ref="setEditInput"
            class="mm-node-editor"
            :value="node.topic.title"
            rows="2"
            @input="onEditInput($event, node.topic)"
            @keydown="onEditKeydown($event, node.topic)"
            @blur="finishEditing(node.topic)"
            @pointerdown.stop
            @click.stop
            @dblclick.stop
          ></textarea>
        </template>
        <template v-else>
          <div class="mm-node-title">{{ node.topic.title }}</div>
        </template>

        <div v-if="node.topic.labels?.length" class="mm-labels" contenteditable="false">
          <span v-for="label in node.topic.labels" :key="label" class="mm-label">{{ label }}</span>
        </div>

        <div class="mm-node-icons" contenteditable="false">
          <span v-if="node.topic.notes" title="备注">📝</span>
          <button
            v-if="node.topic.href"
            type="button"
            class="mm-icon-btn"
            title="打开链接"
            @pointerdown.stop
            @click.stop="openLink(node.topic)"
          >
            🔗
          </button>
          <span v-if="node.topic.attachments?.length" title="附件">📎</span>
        </div>

        <button
          v-if="node.topic.children.length > 0"
          type="button"
          class="mm-collapse-btn"
          :title="node.topic.collapsed ? '展开子主题' : '收起子主题'"
          @pointerdown.stop
          @click.stop="store.toggleCollapse(node.id)"
        >
          {{ node.topic.collapsed ? '+' + (node.hiddenChildren || node.topic.children.length) : '−' }}
        </button>
      </div>

      <div
        v-for="box in summaries"
        :key="box.summary.id"
        class="mm-summary-card"
        :class="{ 'mm-summary-selected': store.selectedSummaryId === box.summary.id }"
        :style="{
          left: box.x + 'px',
          top: box.y + 'px',
          width: box.width + 'px',
          height: box.height + 'px',
          borderColor: box.color,
          color: box.color,
          background: box.color + '1f',
        }"
        @pointerdown.stop
        @click.stop="onSummaryClick(box.summary.id)"
      >
        <div v-for="(line, i) in box.lines" :key="i">{{ line }}</div>
      </div>

      <svg class="mm-svg-layer mm-svg-over">
        <g v-for="line in relationships" :key="line.relationship.id">
          <path
            class="mm-rel-path"
            :class="{ 'mm-rel-selected': store.selectedRelationshipId === line.relationship.id }"
            :d="line.path"
            fill="none"
            :stroke="line.color"
            stroke-width="1.8"
            stroke-linecap="round"
            :stroke-dasharray="line.relationship.lineStyle === 'solid' ? undefined : line.relationship.lineStyle === 'dotted' ? '2 4' : '7 5'"
            marker-end="url(#mm-arrow)"
          />
          <path
            class="mm-rel-hit"
            :d="line.path"
            fill="none"
            stroke="transparent"
            stroke-width="14"
            @pointerdown.stop
            @click.stop="store.selectRelationship(line.relationship.id)"
          />
          <template v-if="line.label">
            <rect
              :x="line.labelX - Math.max(36, line.label.length * 12 + 14) / 2"
              :y="line.labelY - 11"
              :width="Math.max(36, line.label.length * 12 + 14)"
              height="22"
              rx="11"
              :fill="theme.background"
              :stroke="line.color"
              stroke-width="1"
              pointer-events="none"
            />
            <text
              :x="line.labelX"
              :y="line.labelY"
              font-size="11.5"
              :fill="line.color"
              text-anchor="middle"
              dominant-baseline="central"
              pointer-events="none"
            >
              {{ line.label }}
            </text>
          </template>
        </g>
        <defs>
          <marker id="mm-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" :fill="theme.lineColor" />
          </marker>
        </defs>
      </svg>
    </div>

    <div
      v-if="dragging"
      class="mm-drag-ghost"
      :style="{ left: dragging.x + 'px', top: dragging.y + 'px' }"
    >
      {{ store.findTopic(dragging.id)?.title || '主题' }}
      <span class="mm-drag-hint">
        {{ dragging.targetId ? (dragging.placement === 'child' ? '作为子主题' : dragging.placement === 'before' ? '移到前面' : '移到后面') : '移动主题' }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.mm-viewport {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  cursor: grab;
  background-image: radial-gradient(circle, rgba(148, 163, 184, 0.22) 1px, transparent 1px);
  background-size: 22px 22px;
  touch-action: none;
}
.mm-viewport:active {
  cursor: grabbing;
}
.mm-stage {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  transform-origin: 0 0;
}
.mm-svg-layer {
  position: absolute;
  left: 0;
  top: 0;
  width: 1px;
  height: 1px;
  overflow: visible;
  pointer-events: none;
}
.mm-svg-under {
  z-index: 1;
}
.mm-svg-over {
  z-index: 4;
}
.mm-rel-hit {
  pointer-events: stroke;
  cursor: pointer;
}
.mm-rel-selected {
  stroke-width: 2.8;
}
.mm-node {
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 6px 12px;
  box-sizing: border-box;
  cursor: pointer;
  user-select: none;
  transition: box-shadow 0.15s, transform 0.12s;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
  line-height: 1.38;
}
.mm-node:hover {
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.16);
}
.mm-node-selected {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 45%, transparent), 0 8px 24px rgba(15, 23, 42, 0.18);
}
.mm-node-dragging {
  opacity: 0.55;
}
.mm-node-drop-target {
  box-shadow: 0 0 0 3px #22c55e;
}
.mm-node-title {
  max-width: 100%;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.38;
  pointer-events: none;
}
.mm-node-editor {
  width: 100%;
  height: 100%;
  min-height: 30px;
  resize: none;
  border: none;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;
  line-height: 1.38;
  padding: 0;
}
.mm-markers {
  position: absolute;
  top: -9px;
  left: 6px;
  display: flex;
  align-items: center;
  gap: 3px;
  pointer-events: none;
}
.mm-marker {
  display: inline-flex;
  width: 16px;
  height: 16px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}
.mm-marker-plain {
  width: auto;
  height: auto;
  background: transparent !important;
  font-size: 13px;
  box-shadow: none;
}
.mm-node-image {
  max-width: 100%;
  margin-bottom: 3px;
  border-radius: 6px;
  overflow: hidden;
  pointer-events: none;
}
.mm-node-image img {
  display: block;
  max-width: 100%;
  max-height: 90px;
  object-fit: contain;
  width: auto;
}
.mm-labels {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 3px;
  margin-top: 2px;
  max-width: 100%;
}
.mm-label {
  display: inline-flex;
  align-items: center;
  border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
  border-radius: 999px;
  padding: 0 6px;
  font-size: 10px;
  line-height: 16px;
  opacity: 0.85;
  white-space: nowrap;
}
.mm-node-icons {
  position: absolute;
  top: 3px;
  right: 5px;
  display: flex;
  gap: 2px;
  font-size: 10px;
  line-height: 1;
  opacity: 0.8;
}
.mm-icon-btn {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 10px;
  cursor: pointer;
}
.mm-collapse-btn {
  position: absolute;
  right: -9px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 5;
  display: inline-flex;
  min-width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  border: 1.5px solid var(--border);
  background: var(--background);
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  padding: 0 4px;
  cursor: pointer;
}
.mm-collapse-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
}
.mm-summary-card {
  position: absolute;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 1.5px solid;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  text-align: center;
  cursor: pointer;
  box-sizing: border-box;
  user-select: none;
}
.mm-summary-selected {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 35%, transparent);
}
.mm-drag-ghost {
  position: fixed;
  z-index: 80;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: 220px;
  padding: 6px 12px;
  border-radius: 10px;
  background: var(--background);
  border: 1px solid var(--border);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.25);
  font-size: 12px;
  transform: translate(12px, 12px);
}
.mm-drag-hint {
  font-size: 10px;
  color: var(--muted);
}
</style>
