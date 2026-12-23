<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import {
  annotationDialog,
  pickAnnotationFile,
  readAnnotationFile,
  saveAnnotation,
} from '../composables/useAnnotations'
import AppIcon from './AppIcon.vue'

const comment = ref('')
const file = ref('')
const error = ref('')
const busy = ref(false)
const loadingFile = ref(false)
const loadedPath = ref('')
const commentRef = ref<HTMLTextAreaElement | null>(null)

function resetFromState() {
  const state = annotationDialog.value
  error.value = ''
  busy.value = false
  loadingFile.value = false
  loadedPath.value = ''
  if (!state) return
  comment.value = state.comment
  file.value = state.file
  if (state.file) void loadFile(true)
  else nextTick(() => commentRef.value?.focus())
}

watch(annotationDialog, (state) => {
  if (state) resetFromState()
}, { immediate: true })

function close() {
  if (busy.value) return
  annotationDialog.value = null
}

async function loadFile(silent = false) {
  const state = annotationDialog.value
  const path = file.value.trim().replace(/^@/, '')
  if (!state || !path) return
  loadingFile.value = true
  try {
    const result = await readAnnotationFile(path, state.basePath)
    if (result.ok) {
      comment.value = result.content ?? ''
      loadedPath.value = path
      if (!silent) error.value = ''
    } else if (result.missing) {
      loadedPath.value = path
      if (!silent) error.value = '批注文件尚不存在，保存时将按输入内容创建文件'
    } else {
      error.value = result.error ?? '读取批注文件失败'
    }
  } finally {
    loadingFile.value = false
  }
}

async function pickFile() {
  const state = annotationDialog.value
  if (!state) return
  error.value = ''
  const result = await pickAnnotationFile(state.basePath)
  if (result.error) {
    error.value = result.error
    return
  }
  if (result.relative) {
    file.value = result.relative
    await loadFile(true)
  }
}

async function submit() {
  const state = annotationDialog.value
  if (!state || busy.value) return
  error.value = ''
  const path = file.value.trim().replace(/^@/, '')
  if (path && !comment.value.trim() && loadedPath.value !== path) {
    await loadFile(true)
    if (error.value) return
  }
  busy.value = true
  try {
    const message = await saveAnnotation({
      comment: comment.value,
      file: path,
      basePath: state.basePath,
    })
    if (message) error.value = message
  } finally {
    busy.value = false
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
  } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    void submit()
  }
}
</script>

<template>
  <div
    v-if="annotationDialog"
    class="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-20 backdrop-blur-sm"
    @click.self="close"
  >
    <div
      class="w-full max-w-[520px] rounded-2xl border border-border bg-background p-5 shadow-2xl"
      @keydown="onKeydown"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span
            class="flex size-8 items-center justify-center rounded-lg"
            style="background: var(--primary-soft); color: var(--primary)"
          >
            <AppIcon name="annotation" :size="16" />
          </span>
          <h2 class="text-sm font-semibold text-foreground">
            {{ annotationDialog.mode === 'add' ? '添加批注' : '编辑批注' }}
          </h2>
        </div>
        <button class="icon-btn" title="关闭" @click="close">
          <AppIcon name="x" :size="15" />
        </button>
      </div>

      <div
        v-if="annotationDialog.mode === 'add' && annotationDialog.quote"
        class="annotation-dialog-quote mt-4"
      >
        <span class="annotation-dialog-quote-label">批注文字</span>
        <span class="annotation-dialog-quote-text">{{ annotationDialog.quote }}</span>
      </div>

      <div class="mt-4">
        <label class="text-xs font-medium text-muted" for="annotation-comment-input">
          批注内容
        </label>
        <textarea
          id="annotation-comment-input"
          ref="commentRef"
          v-model="comment"
          class="input-base mt-1.5 min-h-[96px] resize-y text-sm leading-relaxed"
          placeholder="输入批注内容，支持多行文字…"
        ></textarea>
      </div>

      <div class="mt-3">
        <label class="text-xs font-medium text-muted" for="annotation-file-input">
          引用批注文件（相对路径，可选）
        </label>
        <div class="mt-1.5 flex items-center gap-1.5">
          <input
            id="annotation-file-input"
            v-model="file"
            type="text"
            class="input-base min-w-0 flex-1 font-mono text-xs"
            spellcheck="false"
            placeholder="例如：notes/review.md"
          />
          <button
            type="button"
            class="btn-base shrink-0"
            :disabled="!file.trim() || loadingFile"
            @click="loadFile(false)"
          >
            {{ loadingFile ? '读取中…' : '读取' }}
          </button>
          <button
            type="button"
            class="btn-base shrink-0"
            :title="annotationDialog.basePath ? '选择本地批注文件并转换为相对路径' : '请先保存当前文档'"
            @click="pickFile"
          >
            <AppIcon name="folder-open" :size="14" />
            <span>选择文件…</span>
          </button>
        </div>
        <p class="mt-1.5 text-[11px] leading-relaxed text-muted">
          填写相对路径后，Markdown 中会以
          <code>{>>@相对路径<<}</code> 引用该文件，批注内容将保存在此文件中，修改路径后点击「读取」可载入文件内容。
        </p>
      </div>

      <div v-if="error" class="annotation-dialog-error mt-3">{{ error }}</div>

      <div class="mt-5 flex items-center justify-between gap-2">
        <span class="text-[11px] text-muted">Ctrl + Enter 保存</span>
        <div class="flex items-center gap-2">
          <button type="button" class="btn-base" :disabled="busy" @click="close">取消</button>
          <button
            type="button"
            class="btn-base btn-primary"
            :disabled="busy || (!comment.trim() && !file.trim())"
            @click="submit"
          >
            {{ busy ? '保存中…' : annotationDialog.mode === 'add' ? '添加批注' : '保存修改' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
