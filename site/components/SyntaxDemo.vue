<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppSelect from './AppSelect.vue'
import SiteIcon from './SiteIcon.vue'
import ZoomLightbox from './ZoomLightbox.vue'
import { SYNTAX_DEMOS, type SyntaxDemoItem } from '../data/syntaxDemos'
import { renderDemoMarkdown, tokenizeDemoMarkdown } from '../utils/markdownDemo'
import { useSiteTheme } from '../composables/useSiteTheme'

const { theme } = useSiteTheme()
const rootRef = ref<HTMLElement | null>(null)
const codeScrollRef = ref<HTMLElement | null>(null)

const selectedId = ref(SYNTAX_DEMOS[3].id)
const autoLoop = ref(false)
const freeEdit = ref(false)
const editSource = ref('')
const typedSource = ref('')
const previewHtml = ref('')
const previewSvg = ref('')
const previewImage = ref('')
const typingDone = ref(false)
const lightboxOpen = ref(false)

let typeTimer: number | null = null
let nextTimer: number | null = null
let previewTimer: number | null = null
let previewToken = 0
let mermaidSeq = 0
let playedOnce = false
let observer: IntersectionObserver | null = null

const currentItem = computed<SyntaxDemoItem>(
  () => SYNTAX_DEMOS.find((d) => d.id === selectedId.value) || SYNTAX_DEMOS[0],
)
const sourceText = computed(() => (freeEdit.value ? editSource.value : typedSource.value))
const options = computed(() =>
  SYNTAX_DEMOS.map((d) => ({ value: d.id, label: d.name, description: d.hint, group: d.group })),
)
const quickIds = ['heading', 'task', 'table', 'math', 'mermaid']
const quickItems = computed(() => quickIds.map((id) => SYNTAX_DEMOS.find((d) => d.id === id)).filter((d): d is SyntaxDemoItem => Boolean(d)))
const tokenLines = computed(() => sourceText.value.split('\n').map((line) => tokenizeDemoMarkdown(line)))
const canZoomPreview = computed(() => Boolean(previewSvg.value || previewImage.value || currentItem.value.zoomImage))

function clearTimers() {
  if (typeTimer !== null) window.clearInterval(typeTimer)
  typeTimer = null
  if (nextTimer !== null) window.clearTimeout(nextTimer)
  nextTimer = null
}

function reducedMotion(): boolean {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
}

function startTyping() {
  clearTimers()
  freeEdit.value = false
  const item = currentItem.value
  editSource.value = item.code
  if (reducedMotion()) {
    typedSource.value = item.code
    typingDone.value = true
    schedulePreview(true)
    return
  }
  typedSource.value = ''
  typingDone.value = false
  let pos = 0
  typeTimer = window.setInterval(() => {
    pos += 2
    typedSource.value = item.code.slice(0, pos)
    if (pos >= item.code.length) {
      typedSource.value = item.code
      typingDone.value = true
      if (typeTimer !== null) window.clearInterval(typeTimer)
      typeTimer = null
      schedulePreview(true)
      if (autoLoop.value) {
        nextTimer = window.setTimeout(() => {
          const idx = SYNTAX_DEMOS.findIndex((d) => d.id === selectedId.value)
          selectedId.value = SYNTAX_DEMOS[(idx + 1) % SYNTAX_DEMOS.length].id
          startTyping()
        }, 3000)
      }
    }
  }, 24)
}

function onSelect(id: string) {
  selectedId.value = id
  startTyping()
}

function toggleFreeEdit() {
  freeEdit.value = !freeEdit.value
  if (freeEdit.value) {
    clearTimers()
    editSource.value = typedSource.value || currentItem.value.code
    typingDone.value = true
    schedulePreview(true)
  } else {
    startTyping()
  }
}

function toggleAutoLoop() {
  autoLoop.value = !autoLoop.value
  if (autoLoop.value && typingDone.value) {
    const idx = SYNTAX_DEMOS.findIndex((d) => d.id === selectedId.value)
    selectedId.value = SYNTAX_DEMOS[(idx + 1) % SYNTAX_DEMOS.length].id
    startTyping()
  } else if (!autoLoop.value && nextTimer !== null) {
    window.clearTimeout(nextTimer)
    nextTimer = null
  }
}

let katexLoader: Promise<typeof import('katex')> | null = null
function getKatex() {
  if (!katexLoader) {
    katexLoader = Promise.all([
      import('katex'),
      import('katex/dist/katex.min.css'),
    ]).then(([mod]) => mod)
  }
  return katexLoader
}

async function buildMathHtml(src: string): Promise<string> {
  const katex = await getKatex()
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const block = /\$\$\s*([\s\S]+?)\s*\$\$/.exec(src)
  let html = ''
  if (block) html += '<div style="margin:8px 0;overflow-x:auto">' + katex.renderToString(block[1], { throwOnError: false, displayMode: true }) + '</div>'
  const rest = block ? src.replace(block[0], '') : src
  const inline = /\$([^$\n]+)\$/.exec(rest)
  if (inline) html += '<p>' + escape(rest.slice(0, inline.index)) + katex.renderToString(inline[1], { throwOnError: false }) + escape(rest.slice(inline.index + inline[0].length)) + '</p>'
  return html || '<div class="preview-placeholder">公式解析中…</div>'
}

async function renderMermaidSvg(code: string, dark: boolean): Promise<string> {
  const mod = await import('mermaid')
  const mermaid = mod.default
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'default' })
  const id = 'opentypora-site-mermaid-' + ++mermaidSeq
  const result = await mermaid.render(id, code)
  return result.svg
}

async function runPreview() {
  const token = ++previewToken
  const item = currentItem.value
  const src = sourceText.value
  previewImage.value = item.zoomImage || ''

  if (freeEdit.value) {
    previewSvg.value = ''
    previewHtml.value = renderDemoMarkdown(src)
    return
  }

  if (item.kind === 'mermaid') {
    previewHtml.value = ''
    const body = item.mermaidCode || ''
    if (!body) return
    if (!typingDone.value && src.length < 18) {
      if (token === previewToken) {
        previewSvg.value = ''
        previewHtml.value = '<div class="preview-placeholder">正在输入 Mermaid 源码，图表即将呈现…</div>'
      }
      return
    }
    try {
      const svg = await renderMermaidSvg(body, theme.value === 'dark')
      if (token !== previewToken) return
      previewSvg.value = svg
      previewHtml.value = ''
    } catch {
      if (token !== previewToken) return
      previewSvg.value = ''
      previewHtml.value = '<div class="preview-placeholder">正在绘制流程图节点…</div>'
    }
    return
  }

  previewSvg.value = ''
  if (item.kind === 'math') {
    if (!typingDone.value) {
      previewHtml.value = '<div class="preview-placeholder">正在输入 LaTeX 公式源码…</div>'
      return
    }
    try {
      const html = await buildMathHtml(item.code)
      if (token !== previewToken) return
      previewHtml.value = html
    } catch {
      if (token !== previewToken) return
      previewHtml.value = '<div class="preview-placeholder">正在解析公式…</div>'
    }
    return
  }

  if (item.previewOverride && (typingDone.value || src.length >= 16)) {
    previewHtml.value = item.previewOverride
  } else {
    previewHtml.value = renderDemoMarkdown(src)
  }
}

function schedulePreview(immediate = false) {
  if (previewTimer !== null) window.clearTimeout(previewTimer)
  previewTimer = window.setTimeout(() => {
    previewTimer = null
    void runPreview()
  }, immediate ? 0 : 70)
}

watch(sourceText, () => {
  schedulePreview()
  void nextTick(() => {
    if (codeScrollRef.value) codeScrollRef.value.scrollTop = codeScrollRef.value.scrollHeight
  })
}, { immediate: true })

watch(theme, () => {
  if (currentItem.value.kind === 'mermaid' || currentItem.value.kind === 'math') void runPreview()
})

function openZoom() {
  if (canZoomPreview.value) lightboxOpen.value = true
}

onMounted(() => {
  schedulePreview(true)
  if (typeof IntersectionObserver !== 'undefined' && rootRef.value) {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && !playedOnce) {
          playedOnce = true
          startTyping()
          observer?.disconnect()
        }
      }
    }, { threshold: 0.25 })
    observer.observe(rootRef.value)
  } else {
    startTyping()
  }
})

onBeforeUnmount(() => {
  clearTimers()
  if (previewTimer !== null) window.clearTimeout(previewTimer)
  observer?.disconnect()
})
</script>

<template>
  <div ref="rootRef" class="demo-card">
    <div class="demo-toolbar">
      <AppSelect class="demo-select" :model-value="selectedId" :options="options" size="sm" searchable aria-label="选择要演示的 Markdown 语法" placeholder="选择语法" @update:model-value="onSelect" />
      <button v-for="q in quickItems" :key="q.id" type="button" class="chip-pill" :class="{ active: selectedId === q.id }" :title="q.hint" @click="onSelect(q.id)">{{ q.name.replace('Markdown ', '') }}</button>
      <div class="demo-toolbar-right">
        <button type="button" class="chip-pill" :class="{ active: freeEdit }" title="手动编辑源码查看实时渲染" @click="toggleFreeEdit">{{ freeEdit ? '返回演示' : '自由编辑' }}</button>
        <button type="button" class="chip-pill" title="重新播放当前语法打字过程" @click="startTyping">
          <SiteIcon name="replay" :size="13" /><span style="margin-left:4px">重播</span>
        </button>
        <button type="button" class="chip-pill quick-hide-sm" :class="{ active: autoLoop }" @click="toggleAutoLoop">自动连播 {{ autoLoop ? '开' : '关' }}</button>
      </div>
    </div>

    <div class="demo-stage">
      <div class="demo-pane">
        <div class="pane-head"><span>Markdown 源码{{ freeEdit ? '（可直接编辑）' : '' }}</span><span class="mono" style="font-size:11px">{{ sourceText.length }} 字符</span></div>
        <textarea v-if="freeEdit" v-model="editSource" class="demo-edit-area" spellcheck="false" aria-label="自由编辑 Markdown 源码"></textarea>
        <div v-else ref="codeScrollRef" class="code-scroll" aria-live="off">
          <div v-for="(tokens, idx) in tokenLines" :key="idx" class="code-line">
            <span class="line-no">{{ idx + 1 }}</span><span><span v-for="(t, ti) in tokens" :key="ti" :class="'tok-' + t.kind">{{ t.text }}</span><span v-if="idx === tokenLines.length - 1 && !typingDone" class="demo-caret"></span></span>
          </div>
          <div v-if="tokenLines.length === 0" class="code-line"><span class="line-no">1</span><span class="demo-caret"></span></div>
        </div>
      </div>

      <div class="demo-pane">
        <div class="pane-head">
          <span>实时排版效果</span>
          <button v-if="canZoomPreview" type="button" class="pane-link-btn" @click="openZoom">放大查看</button>
        </div>
        <div class="preview-scroll">
          <div v-if="previewSvg" class="mermaid-svg-wrap" v-html="previewSvg"></div>
          <div v-else class="md-preview" v-html="previewHtml"></div>
        </div>
      </div>
    </div>

    <ZoomLightbox v-model:open="lightboxOpen" :svg="previewSvg || undefined" :src="!previewSvg && previewImage ? previewImage : undefined" :title="currentItem.name + ' 预览'" />
  </div>
</template>

<style scoped>
.demo-select { width: 178px; flex-shrink: 0; }
.chip-pill { display: inline-flex; align-items: center; }
.demo-edit-area { flex: 1; min-height: 0; width: 100%; border: none; outline: none; resize: none; padding: 12px 14px; background: var(--bg); color: var(--text); font-family: "JetBrains Mono", Consolas, monospace; font-size: 13px; line-height: 1.7; }
.mermaid-svg-wrap { display: flex; align-items: center; justify-content: center; min-height: 100%; }
.mermaid-svg-wrap :deep(svg) { max-width: 100%; height: auto; max-height: 270px; }
</style>
