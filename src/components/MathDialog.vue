<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { editorRef, sourceMode } from '../composables/useEditor'
import {
  closeMathDialog,
  mathDialogLatex,
  mathDialogMode,
  mathDialogOpen,
} from '../composables/useMathDialog'
import { settings } from '../composables/useSettings'
import { showToast } from '../composables/useToast'
import AppIcon from './AppIcon.vue'

const inputRef = ref<HTMLInputElement | HTMLTextAreaElement | null>(null)
const isBlock = () => mathDialogMode.value === 'block'

watch(mathDialogOpen, (open) => {
  if (open) nextTick(() => inputRef.value?.focus())
})

function submit() {
  const latex = mathDialogLatex.value.trim()
  if (!latex) return
  const editor = editorRef.value
  if (!editor || sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    closeMathDialog()
    return
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    closeMathDialog()
    return
  }
  const node =
    mathDialogMode.value === 'inline'
      ? { type: 'mathInline', attrs: { latex } }
      : { type: 'mathBlock', attrs: { latex } }
  editor.chain().focus().insertContent(node).run()
  closeMathDialog()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeMathDialog()
  } else if (event.key === 'Enter' && (isBlock() ? event.ctrlKey || event.metaKey : !event.shiftKey)) {
    event.preventDefault()
    submit()
  }
}
</script>

<template>
  <div
    v-if="mathDialogOpen"
    class="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-24 backdrop-blur-sm"
    @click.self="closeMathDialog"
  >
    <div class="w-full max-w-[480px] rounded-2xl border border-border bg-background p-5 shadow-2xl">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span
            class="flex size-8 items-center justify-center rounded-lg font-serif text-base"
            style="background: var(--primary-soft); color: var(--primary)"
          >
            ∑
          </span>
          <h2 class="text-sm font-semibold text-foreground">
            {{ isBlock() ? '插入公式块' : '插入行内公式' }}
          </h2>
        </div>
        <button class="icon-btn" title="关闭" @click="closeMathDialog">
          <AppIcon name="x" :size="15" />
        </button>
      </div>
      <div class="mt-4">
        <label class="text-xs font-medium text-muted" for="math-latex-input">LaTeX 公式</label>
        <textarea
          v-if="isBlock()"
          id="math-latex-input"
          ref="inputRef"
          v-model="mathDialogLatex"
          class="input-base mt-1.5 min-h-[110px] resize-y font-mono text-xs"
          spellcheck="false"
          placeholder="例如：E = mc^2&#10;或：\int_0^\infty e^{-x^2} dx = \frac{\sqrt{\pi}}{2}"
          @keydown="onKeydown"
        ></textarea>
        <input
          v-else
          id="math-latex-input"
          ref="inputRef"
          v-model="mathDialogLatex"
          type="text"
          class="input-base mt-1.5 font-mono text-xs"
          spellcheck="false"
          placeholder="例如：E = mc^2"
          @keydown="onKeydown"
        />
        <p class="mt-2 text-[11px] leading-relaxed text-muted">
          公式使用 KaTeX 渲染；插入后可点击公式继续编辑。块级公式也可在文档中输入 <code>$ $ 包裹内容</code>。
        </p>
      </div>
      <div class="mt-5 flex justify-end gap-2">
        <button type="button" class="btn-base" @click="closeMathDialog">取消</button>
        <button
          type="button"
          class="btn-base btn-primary"
          :disabled="!mathDialogLatex.trim()"
          @click="submit"
        >
          插入
        </button>
      </div>
    </div>
  </div>
</template>
