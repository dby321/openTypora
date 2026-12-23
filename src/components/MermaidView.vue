<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { isDark } from '../composables/useTheme'
import { settings } from '../composables/useSettings'
import { renderMermaidDiagram } from '../utils/mermaid'
import AppIcon from './AppIcon.vue'
import MermaidViewer from './MermaidViewer.vue'

const props = defineProps(nodeViewProps)
const code = computed(() => String(props.node.attrs.code ?? ''))
const editing = ref(false)
const draft = ref('')
const svg = ref('')
const error = ref('')
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const previewSvg = ref('')
const previewError = ref('')
const previewLoading = ref(false)
let renderToken = 0
let previewToken = 0
let previewTimer: number | null = null

async function renderDiagram() {
  const token = ++renderToken
  const source = code.value.trim()
  if (!source) {
    svg.value = ''
    error.value = ''
    return
  }
  try {
    const rendered = await renderMermaidDiagram(source, isDark.value)
    if (token !== renderToken) return
    svg.value = rendered
    error.value = ''
  } catch (err) {
    if (token !== renderToken) return
    svg.value = ''
    error.value = err instanceof Error ? err.message : String(err)
  }
}

async function updatePreview() {
  const token = ++previewToken
  const source = draft.value.trim()
  if (!source) {
    previewSvg.value = ''
    previewError.value = ''
    previewLoading.value = false
    return
  }
  previewLoading.value = true
  try {
    const rendered = await renderMermaidDiagram(source, isDark.value, 'opentypora-mermaid-edit')
    if (token !== previewToken) return
    previewSvg.value = rendered
    previewError.value = ''
  } catch (err) {
    if (token !== previewToken) return
    previewSvg.value = ''
    previewError.value = err instanceof Error ? err.message : String(err)
  } finally {
    if (token === previewToken) previewLoading.value = false
  }
}

function schedulePreview() {
  if (previewTimer !== null) window.clearTimeout(previewTimer)
  previewTimer = window.setTimeout(() => {
    previewTimer = null
    void updatePreview()
  }, 260)
}

function clearPreviewTimer() {
  if (previewTimer !== null) {
    window.clearTimeout(previewTimer)
    previewTimer = null
  }
}

function startEdit() {
  if (settings.readOnly) return
  draft.value = code.value
  editing.value = true
  previewSvg.value = ''
  previewError.value = ''
  void updatePreview()
  nextTick(() => textareaRef.value?.focus())
}

function cancel() {
  if (!editing.value) return
  clearPreviewTimer()
  previewToken++
  editing.value = false
  void renderDiagram()
}

function commit() {
  if (!editing.value) return
  clearPreviewTimer()
  previewToken++
  const value = draft.value
  editing.value = false
  if (value !== code.value) props.updateAttributes({ code: value })
  else void renderDiagram()
}

function handleTab(shiftKey: boolean) {
  const el = textareaRef.value
  if (!el) return
  const value = draft.value
  const start = el.selectionStart
  const end = el.selectionEnd
  if (shiftKey) {
    const lineStart = value.lastIndexOf('\n', start - 1) + 1
    const match = /^ {1,2}/.exec(value.slice(lineStart))
    if (!match) return
    const remove = match[0].length
    draft.value = value.slice(0, lineStart) + value.slice(lineStart + remove)
    nextTick(() => {
      const target = textareaRef.value
      if (!target) return
      target.selectionStart = Math.max(lineStart, start - remove)
      target.selectionEnd = Math.max(lineStart, end - remove)
    })
    return
  }
  draft.value = value.slice(0, start) + '  ' + value.slice(end)
  nextTick(() => {
    const target = textareaRef.value
    if (!target) return
    target.selectionStart = target.selectionEnd = start + 2
  })
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === 'Tab') {
    event.preventDefault()
    handleTab(event.shiftKey)
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    cancel()
  } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    commit()
  } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    // Commit the draft first, then let the global save shortcut run.
    commit()
  }
}

function onInput(event: Event) {
  draft.value = (event.target as HTMLTextAreaElement).value
  schedulePreview()
}

watch(code, () => {
  if (!editing.value) void renderDiagram()
})

watch(isDark, () => {
  if (!editing.value) void renderDiagram()
  else {
    clearPreviewTimer()
    void updatePreview()
  }
})

onMounted(() => {
  draft.value = code.value
  void renderDiagram()
})

onBeforeUnmount(() => {
  renderToken++
  previewToken++
  clearPreviewTimer()
})
</script>

<template>
  <NodeViewWrapper class="mermaid-node" contenteditable="false">
    <div class="mermaid-header">
      <span class="diagram-label">Mermaid 图表</span>
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="mini-btn"
          title="编辑 Mermaid 源码"
          @mousedown.prevent.stop
          @click.stop="startEdit"
        >
          编辑源码
        </button>
      </div>
    </div>
    <div v-if="error" class="mermaid-output">
      <div class="mermaid-error">
        <strong>Mermaid 语法错误：</strong>
        <pre>{{ error }}</pre>
      </div>
    </div>
    <MermaidViewer v-else-if="svg" :svg="svg" :inline-max-height="480" />
    <div v-else class="mermaid-output">
      <div class="mermaid-empty">空图表，点击「编辑源码」输入 Mermaid 代码</div>
    </div>

    <Teleport to="body">
      <div v-if="editing" class="modal-overlay" @mousedown.stop @click.stop>
        <div class="modal-panel mermaid-edit-panel" role="dialog" aria-modal="true">
          <div class="mermaid-edit-head">
            <div class="flex items-center gap-2.5">
              <span class="mermaid-edit-icon">
                <AppIcon name="diagram" :size="17" />
              </span>
              <div>
                <h3 class="text-sm font-semibold text-foreground">编辑 Mermaid 源码</h3>
                <p class="text-[11px] text-muted">在弹窗中编辑，避免编辑器抢占焦点 · 右侧实时预览</p>
              </div>
            </div>
            <button type="button" class="icon-btn" title="取消编辑 (Esc)" @click="cancel">
              <AppIcon name="x" :size="15" />
            </button>
          </div>
          <div class="mermaid-edit-body">
            <div class="mermaid-edit-col">
              <label class="mermaid-edit-label" for="mermaid-edit-textarea">Mermaid 源码</label>
              <textarea
                id="mermaid-edit-textarea"
                ref="textareaRef"
                class="mermaid-edit-textarea"
                :value="draft"
                spellcheck="false"
                placeholder="例如：&#10;flowchart TD&#10;  A[开始] --> B[结束]"
                @input="onInput"
                @keydown="onKeydown"
              ></textarea>
              <p class="mermaid-edit-hint">Tab 缩进 · Shift+Tab 取消缩进 · Ctrl+Enter 完成 · Esc 取消</p>
            </div>
            <div class="mermaid-edit-col">
              <label class="mermaid-edit-label">实时预览（支持缩放与放大查看）</label>
              <div v-if="previewLoading && !previewSvg" class="mermaid-edit-preview">
                <div class="mermaid-edit-preview-status">正在渲染预览…</div>
              </div>
              <div v-else-if="previewError" class="mermaid-edit-preview">
                <div class="mermaid-edit-preview-error"><strong>语法错误：</strong>{{ previewError }}</div>
              </div>
              <MermaidViewer v-else-if="previewSvg" :svg="previewSvg" :inline-max-height="340" class="mermaid-edit-preview-live" />
              <div v-else class="mermaid-edit-preview">
                <div class="mermaid-edit-preview-status">输入 Mermaid 代码后显示实时预览</div>
              </div>
            </div>
          </div>
          <div class="mermaid-edit-foot">
            <button type="button" class="btn-base" @click="cancel">取消</button>
            <button type="button" class="btn-base btn-primary" @click="commit">完成</button>
          </div>
        </div>
      </div>
    </Teleport>
  </NodeViewWrapper>
</template>

<style scoped>
.mermaid-edit-panel {
  max-width: 920px;
  max-height: 88vh;
  display: flex;
  flex-direction: column;
}
.mermaid-edit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}
.mermaid-edit-icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: var(--primary-soft);
  color: var(--primary);
}
.mermaid-edit-body {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  gap: 14px;
  padding: 14px 16px;
  overflow: auto;
  min-height: 0;
}
.mermaid-edit-col {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  gap: 6px;
}
.mermaid-edit-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--muted);
}
.mermaid-edit-textarea {
  flex: 1;
  min-height: 320px;
  width: 100%;
  resize: vertical;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel);
  color: var(--foreground);
  padding: 10px 12px;
  outline: none;
  font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.6;
  tab-size: 2;
}
.mermaid-edit-textarea:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-ring);
}
.mermaid-edit-hint {
  font-size: 10.5px;
  color: var(--muted);
}
.mermaid-edit-preview {
  flex: 1;
  min-height: 320px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel);
}
.mermaid-edit-preview-live {
  flex: 1;
  min-height: 320px;
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
}
.mermaid-edit-preview-svg {
  width: 100%;
  display: flex;
  justify-content: center;
}
.mermaid-edit-preview-svg :deep(svg) {
  max-width: 100%;
  height: auto;
}
.mermaid-edit-preview-status {
  font-size: 12px;
  color: var(--muted);
}
.mermaid-edit-preview-error {
  width: 100%;
  font-size: 11.5px;
  line-height: 1.55;
  color: #b91c1c;
  white-space: pre-wrap;
  word-break: break-word;
}
:global(.dark) .mermaid-edit-preview-error {
  color: #fca5a5;
}
.mermaid-edit-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 16px;
  border-top: 1px solid var(--border);
  background: var(--panel);
}
@media (max-width: 720px) {
  .mermaid-edit-body {
    grid-template-columns: minmax(0, 1fr);
  }
  .mermaid-edit-textarea,
  .mermaid-edit-preview {
    min-height: 200px;
  }
}
</style>