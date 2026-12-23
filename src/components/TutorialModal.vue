<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { editorRef, sourceMode } from '../composables/useEditor'
import { settings } from '../composables/useSettings'
import { isDark } from '../composables/useTheme'
import { showToast } from '../composables/useToast'
import {
  closeTutorial,
  tutorialOpen,
  tutorialTab,
} from '../composables/useTutorial'
import {
  MARKDOWN_SECTIONS,
  MARKDOWN_TIPS,
  MERMAID_SECTIONS,
  MERMAID_TIPS,
  type TutorialExample,
} from '../tutorials/content'
import { renderMermaidDiagram } from '../utils/mermaid'
import MermaidViewer from './MermaidViewer.vue'
import AppIcon from './AppIcon.vue'

interface PreviewState {
  loading: boolean
  svg?: string
  error?: string
}

const query = ref('')
const searchOpen = ref(false)
const suggestionIndex = ref(0)
const highlightedId = ref('')
const searchWrapRef = ref<HTMLElement | null>(null)
const previews = reactive<Record<string, PreviewState>>({})
let previewToken = 0

interface SuggestionItem {
  key: string
  tab: 'markdown' | 'mermaid'
  sectionTitle: string
  exampleId: string
  title: string
  description: string
  code: string
}

const allExamples = computed<SuggestionItem[]>(() => [
  ...MARKDOWN_SECTIONS.flatMap((section) =>
    section.examples.map((example) => ({
      key: 'md-' + example.id,
      tab: 'markdown' as const,
      sectionTitle: section.title,
      exampleId: example.id,
      title: example.title,
      description: example.description,
      code: example.code,
    })),
  ),
  ...MERMAID_SECTIONS.flatMap((section) =>
    section.examples.map((example) => ({
      key: 'mm-' + example.id,
      tab: 'mermaid' as const,
      sectionTitle: section.title,
      exampleId: example.id,
      title: example.title,
      description: example.description,
      code: example.code,
    })),
  ),
])

const suggestions = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return allExamples.value.slice(0, 12)
  const scored = allExamples.value
    .map((item) => {
      const title = item.title.toLowerCase()
      let score = 0
      if (title === q) score = 100
      else if (title.startsWith(q)) score = 80
      else if (title.includes(q)) score = 60
      else {
        const rest = `${item.description} ${item.sectionTitle} ${item.code}`.toLowerCase()
        if (rest.includes(q)) score = 20
      }
      return { item, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
  return scored.slice(0, 12).map((entry) => entry.item)
})

function openSearch() {
  searchOpen.value = true
  suggestionIndex.value = 0
}

function selectSuggestion(item: SuggestionItem) {
  searchOpen.value = false
  query.value = ''
  highlightedId.value = item.exampleId
  if (tutorialTab.value !== item.tab) tutorialTab.value = item.tab
  nextTick(() => {
    requestAnimationFrame(() => {
      const target = document.querySelector(`[data-example-id="${item.exampleId}"]`)
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  })
}

function onSearchKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!searchOpen.value) searchOpen.value = true
    event.preventDefault()
    const count = suggestions.value.length
    if (count === 0) return
    suggestionIndex.value =
      (suggestionIndex.value + (event.key === 'ArrowDown' ? 1 : -1) + count) % count
    return
  }
  if (event.key === 'Enter') {
    if (searchOpen.value && suggestions.value[suggestionIndex.value]) {
      event.preventDefault()
      selectSuggestion(suggestions.value[suggestionIndex.value])
    }
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    if (searchOpen.value) searchOpen.value = false
    else closeTutorial()
  }
}

function onDocumentMouseDown(event: MouseEvent) {
  if (!searchOpen.value) return
  const target = event.target as Node | null
  if (target && searchWrapRef.value?.contains(target)) return
  searchOpen.value = false
}

const sections = computed(() =>
  tutorialTab.value === 'mermaid' ? MERMAID_SECTIONS : MARKDOWN_SECTIONS,
)
const tips = computed(() =>
  tutorialTab.value === 'mermaid' ? MERMAID_TIPS : MARKDOWN_TIPS,
)
const filteredSections = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return sections.value
  return sections.value
    .map((section) => ({
      ...section,
      examples: section.examples.filter((example) =>
        `${example.title} ${example.description} ${example.code}`
          .toLowerCase()
          .includes(q),
      ),
    }))
    .filter((section) => section.examples.length > 0)
})

async function renderPreviews() {
  const token = ++previewToken
  for (const key of Object.keys(previews)) delete previews[key]
  for (const section of MERMAID_SECTIONS) {
    for (const example of section.examples) {
      if (!example.mermaid) continue
      previews[example.id] = { loading: true }
      try {
        const svg = await renderMermaidDiagram(example.code, isDark.value, 'opentypora-tutorial')
        if (token !== previewToken) return
        previews[example.id] = { loading: false, svg }
      } catch (err) {
        if (token !== previewToken) return
        previews[example.id] = {
          loading: false,
          error: err instanceof Error ? err.message : String(err),
        }
      }
    }
  }
}

watch(tutorialOpen, (open) => {
  if (open) {
    query.value = ''
    searchOpen.value = false
    highlightedId.value = ''
    suggestionIndex.value = 0
  } else previewToken++
})

watch([tutorialOpen, tutorialTab, isDark], ([open, tab]) => {
  if (open && tab === 'mermaid') void renderPreviews()
  else previewToken++
})

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    showToast('已复制到剪贴板', 'success')
  } catch {
    try {
      const helper = document.createElement('textarea')
      helper.value = text
      helper.style.position = 'fixed'
      helper.style.opacity = '0'
      document.body.appendChild(helper)
      helper.select()
      const ok = document.execCommand('copy')
      helper.remove()
      showToast(ok ? '已复制到剪贴板' : '复制失败', ok ? 'success' : 'error')
    } catch {
      showToast('复制失败', 'error')
    }
  }
}

function insertExample(example: TutorialExample) {
  const editor = editorRef.value
  if (!editor) return
  if (sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  closeTutorial()
  if (example.mermaid) {
    editor
      .chain()
      .focus()
      .insertContent({ type: 'mermaidBlock', attrs: { code: example.code } })
      .run()
  } else {
    editor.chain().focus().insertContent(example.code, { contentType: 'markdown' }).run()
  }
  showToast('已插入教程示例，可以继续修改', 'success')
}

function onKeydown(event: KeyboardEvent) {
  if (!tutorialOpen.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    closeTutorial()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('mousedown', onDocumentMouseDown, true)
})
onBeforeUnmount(() => {
  previewToken++
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('mousedown', onDocumentMouseDown, true)
})
</script>

<template>
  <div
    v-if="tutorialOpen"
    class="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 p-3 pt-[3vh] backdrop-blur-sm sm:p-5 sm:pt-[4vh]"
    @click.self="closeTutorial"
  >
    <div class="tutorial-panel flex max-h-[90vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl">
      <header class="tutorial-header">
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="tutorial-icon">
            <AppIcon name="book-open" :size="19" />
          </span>
          <div class="min-w-0">
            <h2 class="text-sm font-semibold text-foreground">使用教程</h2>
            <p class="truncate text-[11px] text-muted">Markdown 与 Mermaid 入门指南 · 边看边插入示例</p>
          </div>
        </div>
        <div class="tutorial-tabs">
          <button
            type="button"
            class="tutorial-tab"
            :class="{ 'tutorial-tab-active': tutorialTab === 'markdown' }"
            @click="tutorialTab = 'markdown'"
          >
            <AppIcon name="type" :size="14" />
            <span>Markdown 入门</span>
          </button>
          <button
            type="button"
            class="tutorial-tab"
            :class="{ 'tutorial-tab-active': tutorialTab === 'mermaid' }"
            @click="tutorialTab = 'mermaid'"
          >
            <AppIcon name="diagram" :size="14" />
            <span>Mermaid 图表</span>
          </button>
        </div>
        <div class="flex items-center gap-2">
          <div ref="searchWrapRef" class="tutorial-search-wrap">
            <div class="tutorial-search">
              <AppIcon name="search" :size="13" />
              <input
                v-model="query"
                type="text"
                placeholder="搜索教程，如：泳道图"
                aria-label="搜索教程内容"
                spellcheck="false"
                @focus="openSearch"
                @input="openSearch"
                @keydown="onSearchKeydown"
              />
              <button
                type="button"
                class="tutorial-search-toggle"
                title="展开搜索下拉列表"
                @click="searchOpen = !searchOpen"
              >
                <AppIcon name="chevron-down" :size="13" />
              </button>
            </div>
            <div v-if="searchOpen" class="tutorial-search-dropdown">
              <div v-if="suggestions.length === 0" class="tutorial-search-empty">
                没有找到匹配的教程，试试搜索「泳道图」「表格」「公式」等关键词
              </div>
              <template v-else>
                <div class="tutorial-search-group">
                  {{ query.trim() ? `找到 ${suggestions.length} 个结果` : '推荐教程' }}
                </div>
                <button
                  v-for="(item, index) in suggestions"
                  :key="item.key"
                  type="button"
                  class="tutorial-search-item"
                  :class="{ 'tutorial-search-item-active': index === suggestionIndex }"
                  @mouseenter="suggestionIndex = index"
                  @mousedown.prevent
                  @click="selectSuggestion(item)"
                >
                  <span class="tutorial-search-badge" :class="'tutorial-search-badge-' + item.tab">
                    {{ item.tab === 'mermaid' ? 'Mermaid' : 'Markdown' }}
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="tutorial-search-title">{{ item.title }}</span>
                    <span class="tutorial-search-sub">{{ item.sectionTitle }} · {{ item.description }}</span>
                  </span>
                </button>
              </template>
            </div>
          </div>
          <button class="icon-btn" title="关闭教程 (Esc)" @click="closeTutorial">
            <AppIcon name="x" :size="16" />
          </button>
        </div>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
        <div class="tutorial-tips">
          <div class="tutorial-tips-title">快速上手</div>
          <ul>
            <li v-for="tip in tips" :key="tip">{{ tip }}</li>
          </ul>
        </div>

        <div v-if="filteredSections.length === 0" class="tutorial-empty">
          没有找到匹配的教程内容，试试搜索「标题」「表格」「流程图」等关键词。
        </div>

        <section
          v-for="section in filteredSections"
          :key="section.id"
          class="tutorial-section"
        >
          <div class="tutorial-section-head">
            <h3>{{ section.title }}</h3>
            <p v-if="section.intro">{{ section.intro }}</p>
          </div>
          <div class="tutorial-grid">
            <article
              v-for="example in section.examples"
              :key="example.id"
              class="tutorial-card"
              :class="{ 'tutorial-card-highlight': highlightedId === example.id }"
              :data-example-id="example.id"
            >
              <div>
                <h4 class="tutorial-card-title">{{ example.title }}</h4>
                <p class="tutorial-card-desc">{{ example.description }}</p>
              </div>
              <MermaidViewer
                v-if="example.mermaid && previews[example.id]?.svg"
                :svg="previews[example.id]?.svg || ''"
                :inline-max-height="230"
                compact
                class="tutorial-mv-card"
              />
              <div v-else-if="example.mermaid" class="tutorial-preview">
                <div v-if="previews[example.id]?.loading" class="tutorial-preview-status">
                  正在渲染预览…
                </div>
                <div
                  v-else-if="previews[example.id]?.error"
                  class="tutorial-preview-error"
                >
                  <strong>语法错误：</strong>{{ previews[example.id]?.error }}
                </div>
                <div v-else class="tutorial-preview-status">切换后自动生成预览</div>
              </div>
              <pre class="tutorial-code"><code>{{ example.code }}</code></pre>
              <div class="tutorial-card-actions">
                <button type="button" class="tutorial-action" @click="copyText(example.code)">
                  <AppIcon name="copy" :size="13" />
                  <span>{{ example.mermaid ? '复制源码' : '复制 Markdown' }}</span>
                </button>
                <button
                  type="button"
                  class="tutorial-action tutorial-action-primary"
                  @click="insertExample(example)"
                >
                  <AppIcon name="plus" :size="13" />
                  <span>插入到文档</span>
                </button>
              </div>
            </article>
          </div>
        </section>
      </div>

      <footer class="tutorial-footer">
        <span>提示：可以先插入示例，再根据自己的内容修改；所有语法也可以在源码模式 (Ctrl+/) 中直接书写。</span>
        <span class="hidden sm:inline">Esc 关闭</span>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.tutorial-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--background);
}
.tutorial-icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: var(--primary-soft);
  color: var(--primary);
}
.tutorial-tabs {
  display: flex;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel);
}
.tutorial-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.tutorial-tab:hover {
  color: var(--foreground);
}
.tutorial-tab-active {
  background: var(--background);
  color: var(--primary);
  font-weight: 600;
  box-shadow: 0 1px 3px var(--shadow-color);
}
.tutorial-search-wrap {
  position: relative;
}
.tutorial-search {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 4px 0 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  color: var(--muted);
}
.tutorial-search-toggle {
  display: inline-flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  border-radius: 5px;
  color: var(--muted);
}
.tutorial-search-toggle:hover {
  background: var(--panel);
  color: var(--foreground);
}
.tutorial-search-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  width: 360px;
  max-height: 320px;
  overflow-y: auto;
  padding: 5px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--background);
  box-shadow: 0 16px 40px var(--shadow-color), 0 2px 8px var(--shadow-color);
}
.tutorial-search-group {
  padding: 5px 8px 3px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--muted);
}
.tutorial-search-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 7px 8px;
  border-radius: 7px;
  text-align: left;
  color: var(--foreground);
}
.tutorial-search-item:hover,
.tutorial-search-item-active {
  background: var(--primary-soft);
}
.tutorial-search-badge {
  flex-shrink: 0;
  margin-top: 1px;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 600;
  line-height: 1.5;
}
.tutorial-search-badge-markdown {
  background: var(--panel);
  color: var(--muted);
  border: 1px solid var(--border);
}
.tutorial-search-badge-mermaid {
  background: var(--primary-soft);
  color: var(--primary);
}
.tutorial-search-title {
  display: block;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
}
.tutorial-search-sub {
  display: block;
  margin-top: 1px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10.5px;
  color: var(--muted);
}
.tutorial-search-empty {
  padding: 16px 10px;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}
.tutorial-search:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-ring);
}
.tutorial-search input {
  width: 140px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--foreground);
  font-size: 12px;
}
.tutorial-search input::placeholder {
  color: var(--muted);
  opacity: 0.8;
}
.tutorial-tips {
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--panel);
  font-size: 12px;
  line-height: 1.7;
  color: var(--muted);
}
.tutorial-tips-title {
  margin-bottom: 4px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--foreground);
}
.tutorial-tips ul {
  margin: 0;
  padding-left: 1.15em;
  list-style: disc;
}
.tutorial-section {
  margin-top: 22px;
}
.tutorial-section-head h3 {
  font-size: 14px;
  font-weight: 700;
  color: var(--foreground);
}
.tutorial-section-head p {
  margin-top: 3px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--muted);
}
.tutorial-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 12px;
  margin-top: 10px;
}
.tutorial-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--background);
  transition: border-color 0.25s, box-shadow 0.25s;
}
.tutorial-card-highlight {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-ring);
}
.tutorial-card-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--foreground);
}
.tutorial-card-desc {
  margin-top: 3px;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--muted);
}
.tutorial-mv-card {
  min-height: 140px;
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
}
.tutorial-preview {
  display: flex;
  min-height: 100px;
  align-items: center;
  justify-content: center;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  overflow: auto;
  max-height: 250px;
}
.tutorial-preview-svg {
  display: flex;
  width: 100%;
  justify-content: center;
}
.tutorial-preview-svg :deep(svg) {
  max-width: 100%;
  height: auto;
}
.tutorial-preview-status {
  font-size: 11.5px;
  color: var(--muted);
}
.tutorial-preview-error {
  font-size: 11.5px;
  line-height: 1.5;
  color: #b91c1c;
  white-space: pre-wrap;
  word-break: break-word;
}
.dark .tutorial-preview-error {
  color: #fca5a5;
}
.tutorial-code {
  margin: 0;
  max-height: 180px;
  overflow: auto;
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  color: var(--foreground);
  font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace;
  font-size: 11px;
  line-height: 1.55;
  white-space: pre;
}
.tutorial-card-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  margin-top: auto;
}
.tutorial-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--background);
  color: var(--muted);
  font-size: 11.5px;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}
.tutorial-action:hover {
  background: var(--panel);
  color: var(--foreground);
  border-color: var(--muted);
}
.tutorial-action-primary {
  border-color: transparent;
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}
.tutorial-action-primary:hover {
  background: var(--primary-soft);
  color: var(--primary);
}
.tutorial-empty {
  padding: 32px 12px;
  text-align: center;
  font-size: 12.5px;
  color: var(--muted);
}
.tutorial-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 16px;
  border-top: 1px solid var(--border);
  background: var(--panel);
  font-size: 11px;
  color: var(--muted);
}
@media (max-width: 767px) {
  .tutorial-search input {
    width: 100px;
  }
  .tutorial-footer {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }
}
</style>