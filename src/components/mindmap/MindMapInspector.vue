<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { open as openDialog } from '@tauri-apps/plugin-dialog'
import { useMindmapStore, type StylePatch } from '../../stores/mindmap'
import { MARKERS, MARKER_GROUPS } from '../../mindmap/markers'
import { MAP_THEMES, resolveMapTheme } from '../../mindmap/themes'
import { isDark } from '../../composables/useTheme'
import { openExternalUrl } from '../../composables/useBrowser'
import { showToast } from '../../composables/useToast'
import type { LineStyle, StructureType, Topic, TopicShape } from '../../mindmap/types'
import AppIcon from '../AppIcon.vue'

type InspectorTab = 'style' | 'markers' | 'content' | 'objects' | 'map'

const store = useMindmapStore()
const activeTab = ref<InspectorTab>('style')
const labelInput = ref('')
const imageUrl = ref('')
const relFrom = ref('')
const relTo = ref('')
const themeQuery = ref('')

const theme = computed(() => resolveMapTheme(store.activeSheet.theme, isDark.value))
const filteredMapThemes = computed(() => {
  const q = themeQuery.value.trim().toLowerCase()
  if (!q) return MAP_THEMES
  return MAP_THEMES.filter(
    (t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q),
  )
})
const selectedTopics = computed(() => store.selectedTopics)
const primaryTopic = computed<Topic | null>(() => selectedTopics.value[0] ?? null)
const selectedCount = computed(() => selectedTopics.value.length)
const isRootSelected = computed(() => selectedCount.value === 1 && primaryTopic.value?.id === store.root.id)
const defaultFill = computed(() => (isRootSelected.value ? theme.value.rootFill : theme.value.topicFill))
const defaultText = computed(() => (isRootSelected.value ? theme.value.rootText : theme.value.topicText))
const defaultStroke = computed(() => (isRootSelected.value ? theme.value.rootStroke : theme.value.topicStroke))

const selectedRelationship = computed(() =>
  store.activeSheet.relationships.find((r) => r.id === store.selectedRelationshipId) ?? null,
)
const selectedBoundary = computed(() =>
  store.activeSheet.boundaries.find((b) => b.id === store.selectedBoundaryId) ?? null,
)
const selectedSummary = computed(() =>
  (store.activeSheet.summaries || []).find((s) => s.id === store.selectedSummaryId) ?? null,
)

const shapeOptions: Array<{ value: TopicShape; label: string }> = [
  { value: 'rounded', label: '圆角矩形' },
  { value: 'rect', label: '矩形' },
  { value: 'capsule', label: '胶囊' },
  { value: 'ellipse', label: '椭圆' },
  { value: 'cloud', label: '云朵' },
  { value: 'callout', label: '标注框' },
  { value: 'underline', label: '下划线' },
  { value: 'none', label: '无边框' },
]

const structureOptions: Array<{ value: StructureType; label: string }> = [
  { value: 'mindmap', label: '思维导图（左右平衡）' },
  { value: 'logic-right', label: '逻辑图（向右）' },
  { value: 'logic-left', label: '逻辑图（向左）' },
  { value: 'org', label: '组织结构图（向下）' },
  { value: 'tree', label: '树状图' },
  { value: 'timeline', label: '时间线' },
  { value: 'fishbone', label: '鱼骨图' },
]

const lineStyles: Array<{ value: LineStyle; label: string }> = [
  { value: 'solid', label: '实线' },
  { value: 'dashed', label: '虚线' },
  { value: 'dotted', label: '点线' },
]

interface FlatTopicItem {
  id: string
  title: string
  depth: number
}

const flatTopics = computed<FlatTopicItem[]>(() => {
  const out: FlatTopicItem[] = []
  const walk = (topic: Topic, depth: number) => {
    out.push({ id: topic.id, title: topic.title || '主题', depth })
    for (const child of topic.children || []) walk(child, depth + 1)
  }
  walk(store.root, 0)
  return out
})

const topicCount = computed(() => flatTopics.value.length)

function topicTitle(id: string): string {
  return store.findTopic(id)?.title || '未知主题'
}

function styleValue<K extends keyof NonNullable<Topic['style']>>(key: K) {
  return primaryTopic.value?.style?.[key]
}

function apply(patch: StylePatch) {
  if (selectedCount.value === 0) {
    showToast('请先选择一个主题', 'info')
    return
  }
  store.applyStyle(store.selectedIds, patch)
}

function toggleBooleanStyle(key: 'bold' | 'italic' | 'underline') {
  const current = selectedTopics.value.some((t) => t.style?.[key])
  apply({ [key]: current ? null : true })
}

function onFontSizeInput(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) apply({ fontSize: value })
}

function onWidthInput(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) apply({ width: value })
}

function onColorInput(key: 'fill' | 'stroke' | 'color' | 'branchColor', event: Event) {
  apply({ [key]: (event.target as HTMLInputElement).value })
}

function clearStyleKey(key: 'fill' | 'stroke' | 'color' | 'branchColor' | 'shape' | 'width' | 'fontSize') {
  apply({ [key]: null } as StylePatch)
}

function markerActive(id: string): boolean {
  return selectedTopics.value.length > 0 && selectedTopics.value.every((t) => t.markers?.includes(id))
}

function toggleMarker(id: string) {
  if (store.selectedIds.length === 0) {
    showToast('请先选择主题', 'info')
    return
  }
  store.toggleMarkerMany(store.selectedIds, id)
}

function addLabel() {
  const value = labelInput.value.trim()
  if (!value) return
  if (store.selectedIds.length === 0) {
    showToast('请先选择主题', 'info')
    return
  }
  for (const id of store.selectedIds) store.addLabel(id, value)
  labelInput.value = ''
}

function removeLabel(value: string) {
  for (const id of store.selectedIds) store.removeLabel(id, value)
}

function onNotesInput(event: Event) {
  if (!primaryTopic.value) return
  store.updateNotes(primaryTopic.value.id, (event.target as HTMLTextAreaElement).value)
}

function onHrefChange(event: Event) {
  if (!primaryTopic.value) return
  store.updateHref(primaryTopic.value.id, (event.target as HTMLInputElement).value)
}

async function openHref() {
  const href = primaryTopic.value?.href
  if (!href) return
  try {
    await openExternalUrl(href)
  } catch (err) {
    showToast(`打开链接失败：${String(err)}`, 'error')
  }
}

function insertImageUrl() {
  const topic = primaryTopic.value
  const src = imageUrl.value.trim()
  if (!topic || !src) return
  store.setImage(topic.id, { src, alt: '', width: topic.image?.width || 140 })
  imageUrl.value = ''
}

async function pickLocalImage() {
  const topic = primaryTopic.value
  if (!topic || !isTauri()) return
  try {
    const path = await openDialog({
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'] }],
      multiple: false,
    })
    if (typeof path !== 'string') return
    const base64 = await invoke<string>('read_binary_base64', { path })
    const ext = path.split('.').pop()?.toLowerCase() || 'png'
    const mimeMap: Record<string, string> = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp',
      bmp: 'image/bmp',
      svg: 'image/svg+xml',
    }
    const mime = mimeMap[ext] || 'image/png'
    store.setImage(topic.id, { src: `data:${mime};base64,${base64}`, alt: path.split(/[\\/]/).pop() || '', width: 160 })
  } catch (err) {
    showToast(`插入图片失败：${String(err)}`, 'error')
  }
}

function removeImage() {
  if (primaryTopic.value) store.setImage(primaryTopic.value.id, null)
}

function onImageWidthInput(event: Event) {
  const topic = primaryTopic.value
  if (!topic?.image) return
  const width = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(width)) store.setImage(topic.id, { ...topic.image, width })
}

async function addAttachment() {
  const topic = primaryTopic.value
  if (!topic || !isTauri()) return
  try {
    const path = await openDialog({ multiple: false })
    if (typeof path !== 'string') return
    const name = path.split(/[\\/]/).pop() || '附件'
    store.addAttachment(topic.id, { name, path })
  } catch (err) {
    showToast(`添加附件失败：${String(err)}`, 'error')
  }
}

async function openAttachment(path: string) {
  if (!isTauri()) return
  try {
    await invoke('open_path', { path })
  } catch (err) {
    showToast(`打开附件失败：${String(err)}`, 'error')
  }
}

function addRelationship() {
  if (!relFrom.value || !relTo.value) {
    showToast('请选择关系的起点和终点主题', 'info')
    return
  }
  if (relFrom.value === relTo.value) {
    showToast('起点和终点不能是同一个主题', 'info')
    return
  }
  const id = store.addRelationship(relFrom.value, relTo.value)
  if (!id) {
    showToast('这两个主题之间已存在关系', 'info')
  } else {
    relFrom.value = ''
    relTo.value = ''
  }
}

function addBoundary() {
  if (store.selectedIds.length === 0) {
    showToast('请先选择要添加边界的主题', 'info')
    return
  }
  store.addBoundary(store.selectedIds[0])
}

function addSummary() {
  const id = store.addSummary()
  if (!id) {
    showToast('请选择同一父主题下的一个或多个主题', 'info')
  }
}

function onSheetTitleInput(event: Event) {
  store.renameSheet(store.activeSheetId, (event.target as HTMLInputElement).value)
}

function onMapBackgroundInput(event: Event) {
  store.updateSheet({ background: (event.target as HTMLInputElement).value || undefined })
}

function onRelationshipLabelInput(event: Event) {
  if (selectedRelationship.value) {
    store.updateRelationship(selectedRelationship.value.id, {
      label: (event.target as HTMLInputElement).value,
    })
  }
}

function onRelationshipColorInput(event: Event) {
  if (selectedRelationship.value) {
    store.updateRelationship(selectedRelationship.value.id, {
      color: (event.target as HTMLInputElement).value,
    })
  }
}

function onRelationshipLineStyle(event: Event) {
  if (selectedRelationship.value) {
    store.updateRelationship(selectedRelationship.value.id, {
      lineStyle: (event.target as HTMLSelectElement).value as LineStyle,
    })
  }
}

function toggleRelationshipArrow() {
  if (selectedRelationship.value) {
    store.updateRelationship(selectedRelationship.value.id, {
      arrow: !(selectedRelationship.value.arrow !== false),
    })
  }
}

function onBoundaryPatch(patch: Record<string, unknown>) {
  if (selectedBoundary.value) store.updateBoundary(selectedBoundary.value.id, patch)
}

function onSummaryPatch(patch: Record<string, unknown>) {
  if (selectedSummary.value) store.updateSummary(selectedSummary.value.id, patch)
}

watch(
  [activeTab, () => store.selectedIds, () => store.selectedRelationshipId],
  () => {
    if (activeTab.value === 'objects' && store.selectedIds.length > 0) {
      relFrom.value = store.selectedIds[0]
      relTo.value = store.selectedIds[1] || ''
    }
  },
  { deep: true },
)

watch(
  () => store.selectedIds,
  () => {
    activeTab.value = activeTab.value === 'objects' || activeTab.value === 'map' ? activeTab.value : activeTab.value
  },
  { deep: true },
)
</script>

<template>
  <aside class="mm-inspector" data-print="hide">
    <!-- Relationship editor -->
    <template v-if="selectedRelationship">
      <div class="mm-panel-head">
        <span class="mm-panel-title">编辑关系</span>
        <button class="mm-close-btn" title="返回" @click="store.selectRelationship(null)">返回</button>
      </div>
      <div class="mm-form">
        <label class="mm-field">
          <span>关系文字</span>
          <input class="input-base" :value="selectedRelationship.label || ''" placeholder="例如：影响" @input="onRelationshipLabelInput" />
        </label>
        <label class="mm-field">
          <span>线条颜色</span>
          <div class="mm-color-row">
            <input type="color" :value="selectedRelationship.color || theme.lineColor" @input="onRelationshipColorInput" />
            <button class="mm-link-btn" @click="store.updateRelationship(selectedRelationship.id, { color: undefined })">重置</button>
          </div>
        </label>
        <label class="mm-field">
          <span>线条样式</span>
          <select class="input-base" :value="selectedRelationship.lineStyle || 'dashed'" @change="onRelationshipLineStyle">
            <option v-for="ls in lineStyles" :key="ls.value" :value="ls.value">{{ ls.label }}</option>
          </select>
        </label>
        <label class="mm-check-row">
          <input type="checkbox" :checked="selectedRelationship.arrow !== false" @change="toggleRelationshipArrow" />
          <span>显示箭头</span>
        </label>
        <button class="btn-base mm-danger-btn" @click="store.deleteRelationship(selectedRelationship.id)">删除关系</button>
      </div>
    </template>

    <!-- Boundary editor -->
    <template v-else-if="selectedBoundary">
      <div class="mm-panel-head">
        <span class="mm-panel-title">编辑边界</span>
        <button class="mm-close-btn" title="返回" @click="store.selectBoundary(null)">返回</button>
      </div>
      <div class="mm-form">
        <label class="mm-field">
          <span>边界标题</span>
          <input class="input-base" :value="selectedBoundary.title || ''" placeholder="边界标题" @input="onBoundaryPatch({ title: ($event.target as HTMLInputElement).value })" />
        </label>
        <label class="mm-field">
          <span>边界颜色</span>
          <div class="mm-color-row">
            <input type="color" :value="selectedBoundary.color || '#0ea5e9'" @input="onBoundaryPatch({ color: ($event.target as HTMLInputElement).value })" />
          </div>
        </label>
        <label class="mm-field">
          <span>线条样式</span>
          <select class="input-base" :value="selectedBoundary.lineStyle || 'dashed'" @change="onBoundaryPatch({ lineStyle: ($event.target as HTMLSelectElement).value })">
            <option v-for="ls in lineStyles" :key="ls.value" :value="ls.value">{{ ls.label }}</option>
          </select>
        </label>
        <button class="btn-base mm-danger-btn" @click="store.deleteBoundary(selectedBoundary.id)">删除边界</button>
      </div>
    </template>

    <!-- Summary editor -->
    <template v-else-if="selectedSummary">
      <div class="mm-panel-head">
        <span class="mm-panel-title">编辑摘要</span>
        <button class="mm-close-btn" title="返回" @click="store.selectSummary(null)">返回</button>
      </div>
      <div class="mm-form">
        <label class="mm-field">
          <span>摘要文字</span>
          <input class="input-base" :value="selectedSummary.title" placeholder="摘要文字" @input="onSummaryPatch({ title: ($event.target as HTMLInputElement).value })" />
        </label>
        <label class="mm-field">
          <span>摘要颜色</span>
          <div class="mm-color-row">
            <input type="color" :value="selectedSummary.color || '#0ea5e9'" @input="onSummaryPatch({ color: ($event.target as HTMLInputElement).value })" />
          </div>
        </label>
        <button class="btn-base mm-danger-btn" @click="store.deleteSummary(selectedSummary.id)">删除摘要</button>
      </div>
    </template>

    <!-- Topic inspector tabs -->
    <template v-else>
      <div class="mm-tabs">
        <button
          v-for="tab in [
            { id: 'style', label: '样式' },
            { id: 'markers', label: '标记' },
            { id: 'content', label: '内容' },
            { id: 'objects', label: '关系' },
            { id: 'map', label: '画布' },
          ]"
          :key="tab.id"
          class="mm-tab"
          :class="{ 'mm-tab-active': activeTab === tab.id }"
          @click="activeTab = tab.id as InspectorTab"
        >
          {{ tab.label }}
        </button>
      </div>

      <div class="mm-panel-body">
        <div v-if="selectedCount > 0 && activeTab !== 'map'" class="mm-selection-bar">
          <span v-if="selectedCount === 1" class="truncate">{{ primaryTopic?.title }}</span>
          <span v-else>已选择 {{ selectedCount }} 个主题</span>
        </div>
        <div v-else-if="activeTab !== 'map'" class="mm-empty-hint">请选择一个主题以编辑属性</div>

        <!-- Style tab -->
        <div v-if="activeTab === 'style'" class="mm-form">
          <div v-if="selectedCount > 0">
            <span class="mm-label-text">主题形状</span>
            <select
              class="input-base mt-1.5"
              :value="styleValue('shape') || 'rounded'"
              @change="apply({ shape: ($event.target as HTMLSelectElement).value === 'rounded' ? null : (($event.target as HTMLSelectElement).value as TopicShape) })"
            >
              <option v-for="opt in shapeOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
          </div>

          <div class="mm-color-grid">
            <div class="mm-color-item">
              <span>填充</span>
              <div class="mm-color-row">
                <input type="color" :value="styleValue('fill') || defaultFill" @input="onColorInput('fill', $event)" />
                <button class="mm-link-btn" @click="clearStyleKey('fill')">默认</button>
              </div>
            </div>
            <div class="mm-color-item">
              <span>边框</span>
              <div class="mm-color-row">
                <input type="color" :value="styleValue('stroke') || defaultStroke" @input="onColorInput('stroke', $event)" />
                <button class="mm-link-btn" @click="clearStyleKey('stroke')">默认</button>
              </div>
            </div>
            <div class="mm-color-item">
              <span>文字</span>
              <div class="mm-color-row">
                <input type="color" :value="styleValue('color') || defaultText" @input="onColorInput('color', $event)" />
                <button class="mm-link-btn" @click="clearStyleKey('color')">默认</button>
              </div>
            </div>
            <div class="mm-color-item">
              <span>分支颜色</span>
              <div class="mm-color-row">
                <input type="color" :value="styleValue('branchColor') || (primaryTopic?.style?.branchColor ?? theme.branchColors[0])" @input="onColorInput('branchColor', $event)" />
                <button class="mm-link-btn" @click="clearStyleKey('branchColor')">默认</button>
              </div>
            </div>
          </div>

          <div class="mm-field">
            <div class="flex items-center justify-between">
              <span class="mm-label-text">字号</span>
              <span class="mm-value">{{ styleValue('fontSize') || (isRootSelected ? 18 : 14) }} px</span>
            </div>
            <input
              type="range"
              min="10"
              max="36"
              step="1"
              :value="styleValue('fontSize') || (isRootSelected ? 18 : 14)"
              class="mm-range"
              @input="onFontSizeInput"
            />
          </div>

          <div class="mm-field">
            <div class="flex items-center justify-between">
              <span class="mm-label-text">主题宽度</span>
              <span class="mm-value">{{ styleValue('width') || '自动' }}</span>
            </div>
            <input
              type="range"
              min="70"
              max="360"
              step="10"
              :value="styleValue('width') || 140"
              class="mm-range"
              @input="onWidthInput"
            />
            <button class="mm-link-btn" @click="clearStyleKey('width')">恢复自动宽度</button>
          </div>

          <div class="mm-format-row">
            <button class="mm-format-btn" :class="{ active: selectedTopics.some((t) => t.style?.bold) }" title="粗体" @click="toggleBooleanStyle('bold')"><b>B</b></button>
            <button class="mm-format-btn" :class="{ active: selectedTopics.some((t) => t.style?.italic) }" title="斜体" @click="toggleBooleanStyle('italic')"><i>I</i></button>
            <button class="mm-format-btn" :class="{ active: selectedTopics.some((t) => t.style?.underline) }" title="下划线" @click="toggleBooleanStyle('underline')"><u>U</u></button>
            <select
              class="input-base mm-align-select"
              :value="styleValue('align') || 'center'"
              @change="apply({ align: ($event.target as HTMLSelectElement).value as any })"
            >
              <option value="left">左对齐</option>
              <option value="center">居中</option>
              <option value="right">右对齐</option>
            </select>
          </div>

          <button class="btn-base mt-1" @click="store.resetStyle(store.selectedIds)">重置选中主题样式</button>
        </div>

        <!-- Markers tab -->
        <div v-if="activeTab === 'markers'" class="mm-form">
          <div v-for="group in MARKER_GROUPS" :key="group.id" class="mm-marker-group">
            <div class="mm-label-text">{{ group.label }}</div>
            <div class="mm-marker-grid">
              <button
                v-for="marker in MARKERS.filter((m) => m.group === group.id)"
                :key="marker.id"
                class="mm-marker-btn"
                :class="{ active: markerActive(marker.id), 'mm-marker-emoji': marker.group === 'smiley' }"
                :style="marker.color ? { '--marker-color': marker.color } : undefined"
                :title="marker.label"
                @click="toggleMarker(marker.id)"
              >
                {{ marker.icon }}
              </button>
            </div>
          </div>
          <div class="mm-field">
            <span class="mm-label-text">标签</span>
            <div class="mm-tag-list">
              <span v-for="label in primaryTopic?.labels || []" :key="label" class="mm-tag">
                {{ label }}
                <button title="移除标签" @click="removeLabel(label)">×</button>
              </span>
            </div>
            <div class="flex gap-1.5">
              <input v-model="labelInput" class="input-base" placeholder="添加标签，回车确认" @keydown.enter.prevent="addLabel" />
              <button class="btn-base shrink-0" @click="addLabel">添加</button>
            </div>
          </div>
        </div>

        <!-- Content tab -->
        <div v-if="activeTab === 'content'" class="mm-form">
          <template v-if="selectedCount === 1 && primaryTopic">
            <label class="mm-field">
              <span class="mm-label-text">备注</span>
              <textarea
                class="input-base mm-notes"
                :value="primaryTopic.notes || ''"
                placeholder="添加主题备注…"
                rows="6"
                spellcheck="false"
                @input="onNotesInput"
              ></textarea>
            </label>
            <label class="mm-field">
              <span class="mm-label-text">超链接</span>
              <div class="flex gap-1.5">
                <input
                  class="input-base"
                  :value="primaryTopic.href || ''"
                  placeholder="https://example.com"
                  @change="onHrefChange"
                />
                <button v-if="primaryTopic.href" class="btn-base shrink-0" @click="openHref">打开</button>
              </div>
            </label>
            <div class="mm-field">
              <span class="mm-label-text">图片</span>
              <template v-if="primaryTopic.image?.src">
                <img :src="primaryTopic.image.src" class="mm-image-preview" alt="" />
                <div class="mm-field">
                  <div class="flex items-center justify-between">
                    <span class="mm-label-text">图片宽度</span>
                    <span class="mm-value">{{ primaryTopic.image.width || 160 }} px</span>
                  </div>
                  <input type="range" min="80" max="320" step="10" :value="primaryTopic.image.width || 160" class="mm-range" @input="onImageWidthInput" />
                </div>
                <button class="btn-base mm-danger-btn" @click="removeImage">移除图片</button>
              </template>
              <template v-else>
                <div class="flex gap-1.5">
                  <input v-model="imageUrl" class="input-base" placeholder="图片 URL 或 data URL" @keydown.enter.prevent="insertImageUrl" />
                  <button class="btn-base shrink-0" :disabled="!imageUrl.trim()" @click="insertImageUrl">插入</button>
                </div>
                <button class="btn-base mt-1.5" :disabled="!isTauri()" @click="pickLocalImage">选择本地图片…</button>
              </template>
            </div>
            <div class="mm-field">
              <span class="mm-label-text">附件</span>
              <div v-for="(att, index) in primaryTopic.attachments || []" :key="att.path + index" class="mm-attachment-row">
                <button class="mm-link-btn truncate" :title="att.path" @click="openAttachment(att.path)">📎 {{ att.name }}</button>
                <button class="mm-link-btn mm-danger-text" @click="store.removeAttachment(primaryTopic!.id, index)">移除</button>
              </div>
              <button class="btn-base mt-1" :disabled="!isTauri()" @click="addAttachment">添加附件…</button>
            </div>
          </template>
          <div v-else class="mm-empty-hint">内容与备注只能对单个主题进行编辑</div>
        </div>

        <!-- Objects tab -->
        <div v-if="activeTab === 'objects'" class="mm-form">
          <div class="mm-section-title">关系</div>
          <div class="mm-rel-builder">
            <select v-model="relFrom" class="input-base">
              <option value="">起点主题</option>
              <option v-for="item in flatTopics" :key="item.id" :value="item.id">{{ '　'.repeat(item.depth) }}{{ item.title }}</option>
            </select>
            <select v-model="relTo" class="input-base">
              <option value="">终点主题</option>
              <option v-for="item in flatTopics" :key="item.id" :value="item.id">{{ '　'.repeat(item.depth) }}{{ item.title }}</option>
            </select>
            <button class="btn-base btn-primary" @click="addRelationship">添加关系</button>
          </div>
          <div v-if="store.activeSheet.relationships.length === 0" class="mm-empty-hint">暂无关系连线</div>
          <div v-for="rel in store.activeSheet.relationships" :key="rel.id" class="mm-object-row">
            <button class="mm-object-main" @click="store.selectRelationship(rel.id)">
              {{ topicTitle(rel.from) }} → {{ topicTitle(rel.to) }}
              <span v-if="rel.label" class="mm-object-sub">「{{ rel.label }}」</span>
            </button>
            <button class="mm-remove-btn" title="删除" @click="store.deleteRelationship(rel.id)">×</button>
          </div>

          <div class="mm-section-title mt-3">边界</div>
          <button class="btn-base" @click="addBoundary">为选中主题添加边界</button>
          <div v-if="store.activeSheet.boundaries.length === 0" class="mm-empty-hint mt-2">暂无边界</div>
          <div v-for="b in store.activeSheet.boundaries" :key="b.id" class="mm-object-row">
            <button class="mm-object-main" @click="store.selectBoundary(b.id)">
              {{ b.title || '边界' }} · {{ topicTitle(b.topicId) }}
            </button>
            <button class="mm-remove-btn" title="删除" @click="store.deleteBoundary(b.id)">×</button>
          </div>

          <div class="mm-section-title mt-3">摘要</div>
          <button class="btn-base" @click="addSummary">为选中主题添加摘要</button>
          <div v-if="!(store.activeSheet.summaries || []).length" class="mm-empty-hint mt-2">暂无摘要</div>
          <div v-for="s in store.activeSheet.summaries || []" :key="s.id" class="mm-object-row">
            <button class="mm-object-main" @click="store.selectSummary(s.id)">
              {{ s.title }} · {{ s.targetIds.length }} 个主题
            </button>
            <button class="mm-remove-btn" title="删除" @click="store.deleteSummary(s.id)">×</button>
          </div>
        </div>

        <!-- Map tab -->
        <div v-if="activeTab === 'map'" class="mm-form">
          <label class="mm-field">
            <span class="mm-label-text">画布名称</span>
            <input class="input-base" :value="store.activeSheet.title" @input="onSheetTitleInput" />
          </label>
          <label class="mm-field">
            <span class="mm-label-text">布局结构</span>
            <select
              class="input-base"
              :value="store.activeSheet.structure"
              @change="store.updateSheet({ structure: ($event.target as HTMLSelectElement).value as StructureType })"
            >
              <option v-for="opt in structureOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
          </label>
          <div class="mm-field">
            <div class="flex items-center justify-between">
              <span class="mm-label-text">主题配色（共 {{ MAP_THEMES.length }} 套）</span>
            </div>
            <input
              v-model="themeQuery"
              class="input-base mt-1.5 text-xs"
              placeholder="搜索主题名称…"
              spellcheck="false"
            />
            <div class="mm-theme-grid">
              <button
                v-for="t in filteredMapThemes"
                :key="t.id"
                class="mm-theme-card"
                :class="{ active: store.activeSheet.theme === t.id }"
                :title="t.description"
                @click="store.updateSheet({ theme: t.id })"
              >
                <span class="mm-theme-swatches">
                  <span v-for="color in t.light.branchColors.slice(0, 5)" :key="color" :style="{ background: color }"></span>
                </span>
                <span class="mm-theme-name">{{ t.name }}</span>
              </button>
            </div>
            <div v-if="filteredMapThemes.length === 0" class="mm-empty-hint">没有匹配的主题</div>
          </div>
          <div class="mm-field">
            <span class="mm-label-text">分支线条</span>
            <div class="flex gap-1.5">
              <select
                class="input-base"
                :value="store.activeSheet.lineStyle || 'solid'"
                @change="store.updateSheet({ lineStyle: ($event.target as HTMLSelectElement).value as LineStyle })"
              >
                <option v-for="ls in lineStyles" :key="ls.value" :value="ls.value">{{ ls.label }}</option>
              </select>
              <input
                type="range"
                min="1"
                max="5"
                step="0.5"
                :value="store.activeSheet.lineWidth || 2"
                class="mm-range mm-range-inline"
                @input="store.updateSheet({ lineWidth: Number(($event.target as HTMLInputElement).value) }, 'lineWidth')"
              />
            </div>
          </div>
          <label class="mm-field">
            <span class="mm-label-text">画布背景色</span>
            <div class="mm-color-row">
              <input type="color" :value="store.activeSheet.background || theme.background" @input="onMapBackgroundInput" />
              <button class="mm-link-btn" @click="store.updateSheet({ background: undefined })">跟随主题</button>
            </div>
          </label>
          <div class="mm-stats">共 {{ topicCount }} 个主题 · {{ store.activeSheet.relationships.length }} 条关系 · {{ store.activeSheet.boundaries.length }} 个边界</div>
        </div>
      </div>
    </template>
  </aside>
</template>

<style scoped>
.mm-inspector {
  display: flex;
  flex-direction: column;
  width: 300px;
  flex-shrink: 0;
  border-left: 1px solid var(--border);
  background: var(--background);
  overflow: hidden;
}
.mm-tabs {
  display: flex;
  gap: 2px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.mm-tab {
  flex: 1;
  height: 28px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.mm-tab:hover {
  background: var(--panel);
  color: var(--foreground);
}
.mm-tab-active {
  background: var(--primary-soft);
  color: var(--primary);
}
.mm-panel-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 18px;
}
.mm-selection-bar {
  margin-bottom: 10px;
  border-radius: 8px;
  background: var(--panel);
  padding: 6px 9px;
  font-size: 12px;
  font-weight: 600;
  color: var(--foreground);
}
.mm-empty-hint {
  font-size: 11.5px;
  color: var(--muted);
  text-align: center;
  padding: 10px 4px;
}
.mm-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
}
.mm-panel-title {
  font-size: 12px;
  font-weight: 600;
}
.mm-close-btn {
  font-size: 11px;
  color: var(--primary);
  padding: 2px 6px;
  border-radius: 5px;
}
.mm-close-btn:hover {
  background: var(--primary-soft);
}
.mm-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  overflow-y: auto;
}
.mm-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.mm-label-text,
.mm-field > span:first-child {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--muted);
}
.mm-value {
  font-size: 11px;
  color: var(--muted);
}
.mm-color-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.mm-color-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  color: var(--muted);
}
.mm-color-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.mm-color-row input[type='color'] {
  width: 32px;
  height: 24px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: transparent;
  padding: 1px;
  cursor: pointer;
}
.mm-link-btn {
  font-size: 11px;
  color: var(--primary);
  padding: 1px 4px;
  border-radius: 4px;
}
.mm-link-btn:hover {
  background: var(--primary-soft);
}
.mm-danger-text {
  color: #ef4444;
}
.mm-range {
  width: 100%;
  accent-color: var(--primary);
}
.mm-range-inline {
  flex: 1;
  width: auto;
}
.mm-format-row {
  display: flex;
  align-items: center;
  gap: 4px;
}
.mm-format-btn {
  width: 30px;
  height: 28px;
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 12px;
  color: var(--foreground);
}
.mm-format-btn.active {
  border-color: var(--primary);
  background: var(--primary-soft);
  color: var(--primary);
}
.mm-align-select {
  height: 28px;
  flex: 1;
  padding: 0 6px;
  font-size: 11px;
}
.mm-marker-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mm-marker-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 4px;
}
.mm-marker-btn {
  display: inline-flex;
  height: 28px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  border: 1px solid transparent;
  font-size: 12px;
  font-weight: 700;
  color: var(--foreground);
  background: var(--panel);
  transition: border-color 0.15s, background-color 0.15s;
}
.mm-marker-btn:hover {
  border-color: var(--border);
}
.mm-marker-btn.active {
  border-color: var(--primary);
  background: var(--primary-soft);
  box-shadow: inset 0 0 0 1px var(--primary);
}
.mm-marker-emoji {
  font-size: 16px;
  font-weight: 400;
}
.mm-tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.mm-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--panel);
  padding: 1px 7px;
  font-size: 11px;
}
.mm-tag button {
  color: var(--muted);
  font-size: 12px;
  line-height: 1;
}
.mm-tag button:hover {
  color: #ef4444;
}
.mm-notes {
  min-height: 110px;
  resize: vertical;
  line-height: 1.5;
}
.mm-image-preview {
  max-width: 100%;
  max-height: 140px;
  border-radius: 8px;
  border: 1px solid var(--border);
  object-fit: contain;
  background: var(--panel);
}
.mm-attachment-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 4px 7px;
  background: var(--panel);
}
.mm-section-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--foreground);
}
.mm-rel-builder {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mm-object-row {
  display: flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--panel);
  padding: 4px 6px;
}
.mm-object-main {
  flex: 1;
  min-width: 0;
  text-align: left;
  font-size: 11.5px;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mm-object-main:hover {
  color: var(--primary);
}
.mm-object-sub {
  color: var(--muted);
}
.mm-remove-btn {
  color: var(--muted);
  font-size: 14px;
  line-height: 1;
  padding: 0 3px;
}
.mm-remove-btn:hover {
  color: #ef4444;
}
.mm-theme-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.mm-theme-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 6px 7px;
  background: var(--background);
  text-align: left;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.mm-theme-card:hover {
  border-color: var(--primary);
}
.mm-theme-card.active {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px var(--primary-ring);
}
.mm-theme-swatches {
  display: flex;
  gap: 3px;
}
.mm-theme-swatches span {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}
.mm-theme-name {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--foreground);
}
.mm-stats {
  font-size: 11px;
  color: var(--muted);
  border-top: 1px solid var(--border);
  padding-top: 8px;
}
.mm-danger-btn {
  color: #ef4444;
  border-color: color-mix(in srgb, #ef4444 35%, var(--border));
}
.mm-check-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--foreground);
}
.mm-check-row input {
  accent-color: var(--primary);
}
</style>
