<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  enabledOrderedPlugins,
  activeRightPlugin,
  pluginPanelOpen,
  pluginPanelWidth,
  pluginModalOpen,
  openPluginMarket,
  toggleRightPlugin,
  closePluginPanel,
  disablePlugin,
  movePlugin,
  stepPluginOrder,
  setPluginPanelWidth,
  persistPluginPanelWidth,
  type PluginDefinition,
} from '../composables/usePlugins'
import AppIcon from './AppIcon.vue'
import TodoPlugin from './plugins/TodoPlugin.vue'
import NovelPlugin from './plugins/NovelPlugin.vue'
import CalendarPlugin from './plugins/CalendarPlugin.vue'

const MIME = 'application/x-opentypora-plugin'

const visitedIds = ref<string[]>(activeRightPlugin.value ? [activeRightPlugin.value.id] : [])
watch(
  () => activeRightPlugin.value?.id,
  (id) => {
    if (id && !visitedIds.value.includes(id)) visitedIds.value = [...visitedIds.value, id]
  },
)
function isVisited(id: string): boolean {
  return visitedIds.value.includes(id)
}

const dragSourceId = ref<string | null>(null)
const dropTarget = ref<{ id: string; position: 'before' | 'after' } | null>(null)
const menuOpen = ref(false)

const activeIndex = computed(() => {
  if (!activeRightPlugin.value) return -1
  return enabledOrderedPlugins.value.findIndex((p) => p.id === activeRightPlugin.value?.id)
})

function onDragStart(e: DragEvent, id: string) {
  dragSourceId.value = id
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData(MIME, id)
    e.dataTransfer.setData('text/plain', id)
  }
}

function positionFromEvent(e: DragEvent): 'before' | 'after' {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return 'after'
  const rect = el.getBoundingClientRect()
  return e.clientY - rect.top < rect.height / 2 ? 'before' : 'after'
}

function onDragOver(e: DragEvent, id: string) {
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  dropTarget.value = { id, position: positionFromEvent(e) }
}

function onDrop(e: DragEvent, targetId: string) {
  e.preventDefault()
  e.stopPropagation()
  const source = e.dataTransfer?.getData(MIME) || dragSourceId.value || ''
  const pos = positionFromEvent(e)
  if (source && source !== targetId) movePlugin(source, targetId, pos)
  clearDrag()
}

function onDragLeave(e: DragEvent, id: string) {
  const related = e.relatedTarget as Node | null
  const current = e.currentTarget as HTMLElement | null
  if (current && related && current.contains(related)) return
  if (dropTarget.value?.id === id) dropTarget.value = null
}

function clearDrag() {
  dragSourceId.value = null
  dropTarget.value = null
}

function onRailDragOverEmpty(e: DragEvent) {
  e.preventDefault()
}

function onRailDropEmpty(e: DragEvent) {
  e.preventDefault()
  const source = e.dataTransfer?.getData(MIME) || dragSourceId.value || ''
  const list = enabledOrderedPlugins.value
  const lastId = list[list.length - 1]?.id
  if (source && lastId && source !== lastId) movePlugin(source, lastId, 'after')
  clearDrag()
}

let resizing = false
let startX = 0
let startW = 0

function onResizeDown(e: PointerEvent) {
  resizing = true
  startX = e.clientX
  startW = pluginPanelWidth.value
  try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* ignore */ }
}
function onResizeMove(e: PointerEvent) {
  if (!resizing) return
  setPluginPanelWidth(startW + (startX - e.clientX))
}
function onResizeUp() {
  if (!resizing) return
  resizing = false
  persistPluginPanelWidth()
}

function step(direction: -1 | 1) {
  if (!activeRightPlugin.value) return
  stepPluginOrder(activeRightPlugin.value.id, direction)
  menuOpen.value = false
}

function stopCurrent() {
  if (!activeRightPlugin.value) return
  disablePlugin(activeRightPlugin.value.id)
  menuOpen.value = false
}

function openMarket() {
  menuOpen.value = false
  openPluginMarket()
}
</script>

<template>
  <div class="pd-root" :class="{ 'pd-modal-open': pluginModalOpen }">
    <aside
      v-show="pluginPanelOpen && activeRightPlugin"
      class="pd-panel"
      :style="{ width: pluginPanelWidth + 'px' }"
      aria-label="插件面板"
      data-print="hide"
    >
      <div
        class="pd-resize-handle"
        title="拖动调整插件面板宽度"
        @pointerdown="onResizeDown"
        @pointermove="onResizeMove"
        @pointerup="onResizeUp"
        @pointercancel="onResizeUp"
      ></div>
      <header v-if="activeRightPlugin" class="pd-head">
        <span class="pd-head-icon"><AppIcon :name="activeRightPlugin.icon" :size="16" /></span>
        <div class="min-w-0 flex-1">
          <h3 class="truncate text-xs font-semibold text-foreground">{{ activeRightPlugin.name }}</h3>
          <p class="truncate text-[10px] text-muted">v{{ activeRightPlugin.version }} · 拖动右侧图标可调整顺序</p>
        </div>
        <div class="relative flex items-center gap-1">
          <button type="button" class="icon-btn icon-btn-sm" title="排序与管理菜单" aria-label="插件排序与管理菜单" @click="menuOpen = !menuOpen">⋯</button>
          <button type="button" class="icon-btn icon-btn-sm" title="收起插件面板" aria-label="收起插件面板" @click="closePluginPanel">
            <AppIcon name="chevron-right" :size="14" />
          </button>
          <div v-if="menuOpen" class="pd-menu" role="menu">
            <button type="button" :disabled="activeIndex <= 0" @click="step(-1)">上移一位</button>
            <button type="button" :disabled="activeIndex < 0 || activeIndex >= enabledOrderedPlugins.length - 1" @click="step(1)">下移一位</button>
            <div class="pd-menu-sep"></div>
            <button type="button" class="text-red-500" @click="stopCurrent">停用此插件</button>
          </div>
        </div>
      </header>
      <div class="pd-body" @mousedown.stop>
        <div v-if="isVisited('todo')" v-show="activeRightPlugin?.id === 'todo'" class="pd-tab-wrap">
          <TodoPlugin />
        </div>
        <div v-if="isVisited('novel')" v-show="activeRightPlugin?.id === 'novel'" class="pd-tab-wrap">
          <NovelPlugin />
        </div>
        <div v-if="isVisited('calendar')" v-show="activeRightPlugin?.id === 'calendar'" class="pd-tab-wrap">
          <CalendarPlugin />
        </div>
      </div>
    </aside>

    <div class="pd-rail" role="toolbar" aria-label="已启用插件栏（拖动图标调整顺序）" @dragover="onRailDragOverEmpty" @drop="onRailDropEmpty">
      <div
        v-for="p in enabledOrderedPlugins"
        :key="p.id"
        class="pd-icon-wrap"
        :class="{
          'drop-before': dropTarget && dropTarget.id === p.id && dropTarget.position === 'before',
          'drop-after': dropTarget && dropTarget.id === p.id && dropTarget.position === 'after',
        }"
      >
        <button
          type="button"
          draggable="true"
          class="pd-icon-btn"
          :class="{ 'pd-icon-active': pluginPanelOpen && activeRightPlugin?.id === p.id }"
          :title="p.name + '（点击在右侧打开，可拖动调整顺序）'"
          :aria-label="p.name"
          :data-plugin-id="p.id"
          @click="toggleRightPlugin(p.id)"
          @dragstart="onDragStart($event, p.id)"
          @dragover="onDragOver($event, p.id)"
          @dragleave="onDragLeave($event, p.id)"
          @drop="onDrop($event, p.id)"
          @dragend="clearDrag"
        >
          <AppIcon :name="p.icon" :size="19" />
        </button>
      </div>
      <div class="pd-rail-spacer"></div>
      <button
        type="button"
        class="pd-icon-btn pd-market-btn"
        title="打开插件市场（安装插件后会出现在右侧栏）"
        aria-label="打开插件市场"
        @click="openMarket"
      >
        <AppIcon name="puzzle" :size="19" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.pd-root {
  display: flex;
  flex-shrink: 0;
  height: 100%;
  min-height: 0;
  z-index: 25;
}
.pd-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 44px;
  flex-shrink: 0;
  padding: 8px 0 6px;
  border-left: 1px solid var(--border);
  background: var(--panel);
}
.pd-rail-spacer {
  flex: 1;
}
.pd-icon-wrap {
  position: relative;
  display: flex;
  justify-content: center;
  width: 100%;
}
.pd-icon-wrap.drop-before::before,
.pd-icon-wrap.drop-after::after {
  content: '';
  position: absolute;
  left: 8px;
  right: 8px;
  height: 2px;
  border-radius: 2px;
  background: var(--primary);
  z-index: 2;
}
.pd-icon-wrap.drop-before::before { top: -4px; }
.pd-icon-wrap.drop-after::after { bottom: -4px; }
.pd-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}
.pd-icon-btn:hover {
  background: var(--background);
  color: var(--foreground);
}
.pd-icon-active {
  background: var(--primary-soft);
  color: var(--primary);
  border-color: var(--border);
}
.pd-market-btn {
  border-top: 1px solid var(--border);
  border-radius: 0 0 8px 8px;
  padding-top: 4px;
  height: 38px;
}
.pd-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-left: 1px solid var(--border);
  background: var(--background);
  flex-shrink: 0;
  box-shadow: -12px 0 28px -24px rgba(0, 0, 0, 0.35);
}
.pd-resize-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  left: -3px;
  width: 6px;
  cursor: ew-resize;
  z-index: 3;
}
.pd-resize-handle:hover {
  background: var(--primary-soft);
}
.pd-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  border-bottom: 1px solid var(--border);
  background: var(--panel);
  flex-shrink: 0;
}
.pd-head-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--primary-soft);
  color: var(--primary);
  flex-shrink: 0;
}
.pd-menu {
  position: absolute;
  top: 30px;
  right: 0;
  min-width: 132px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  box-shadow: 0 14px 30px var(--shadow-color);
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.pd-menu button {
  text-align: left;
  padding: 6px 8px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--foreground);
  font-size: 11.5px;
  cursor: pointer;
}
.pd-menu button:hover:not(:disabled) {
  background: var(--panel);
}
.pd-menu button:disabled {
  opacity: 0.4;
  cursor: default;
}
.pd-menu-sep {
  height: 1px;
  background: var(--border);
  margin: 2px 0;
}
.pd-body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.pd-tab-wrap {
  height: 100%;
  overflow-y: auto;
}
@media (max-width: 860px) {
  .pd-rail {
    width: 40px;
  }
  .pd-panel {
    position: fixed;
    top: 52px;
    right: 40px;
    bottom: 28px;
    width: min(340px, calc(100vw - 52px)) !important;
    z-index: 45;
    box-shadow: -16px 0 40px rgba(0, 0, 0, 0.35);
  }
  .pd-resize-handle {
    display: none;
  }
}
</style>
