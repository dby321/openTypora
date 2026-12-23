<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import {
  applyLink,
  closeLinkDialog,
  linkDialog,
  removeLink,
} from '../composables/useLinkDialog'
import AppIcon from './AppIcon.vue'

const error = ref('')
const textRef = ref<HTMLInputElement | null>(null)
const hrefRef = ref<HTMLInputElement | null>(null)

watch(
  () => linkDialog.open,
  (open) => {
    if (!open) return
    error.value = ''
    nextTick(() => {
      if (linkDialog.text.trim()) hrefRef.value?.focus()
      else textRef.value?.focus()
    })
  },
)

function submit() {
  const message = applyLink({ text: linkDialog.text, href: linkDialog.href })
  if (message) {
    error.value = message
    return
  }
  closeLinkDialog()
}

function onRemove() {
  removeLink()
  closeLinkDialog()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeLinkDialog()
  } else if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    submit()
  }
}
</script>

<template>
  <div
    v-if="linkDialog.open"
    class="fixed inset-0 z-[70] flex items-start justify-center bg-black/35 p-4 pt-24 backdrop-blur-sm"
    @click.self="closeLinkDialog"
    @keydown="onKeydown"
  >
    <div class="w-full max-w-[460px] rounded-2xl border border-border bg-background p-5 text-foreground shadow-2xl">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span
            class="flex size-8 items-center justify-center rounded-lg"
            style="background: var(--primary-soft); color: var(--primary)"
          >
            <AppIcon name="link" :size="16" />
          </span>
          <div>
            <h2 class="text-sm font-semibold">{{ linkDialog.hasExisting ? '编辑超链接' : '插入超链接' }}</h2>
            <p class="text-[11px] text-muted">链接支持网页地址、邮箱、文档内锚点与相对路径</p>
          </div>
        </div>
        <button type="button" class="icon-btn" title="关闭" @click="closeLinkDialog">
          <AppIcon name="x" :size="15" />
        </button>
      </div>

      <div class="mt-4">
        <label class="text-xs font-medium text-muted" for="link-text-input">链接文字</label>
        <input
          id="link-text-input"
          ref="textRef"
          v-model="linkDialog.text"
          type="text"
          class="input-base mt-1.5"
          placeholder="显示在文档中的文字（留空时使用链接地址）"
          spellcheck="false"
        />
      </div>
      <div class="mt-3">
        <label class="text-xs font-medium text-muted" for="link-href-input">链接地址</label>
        <input
          id="link-href-input"
          ref="hrefRef"
          v-model="linkDialog.href"
          type="text"
          class="input-base mt-1.5 font-mono text-xs"
          placeholder="https://example.com"
          spellcheck="false"
        />
        <p class="mt-1.5 text-[11px] leading-relaxed text-muted">
          省略协议时会自动补全 https://，邮箱会自动转为 mailto:。
        </p>
      </div>

      <div
        v-if="error"
        class="mt-3 rounded-lg border border-red-300/50 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400"
      >
        {{ error }}
      </div>

      <div class="mt-5 flex items-center justify-between gap-2">
        <button
          v-if="linkDialog.hasExisting"
          type="button"
          class="text-xs text-red-600 transition-colors hover:text-red-700 dark:text-red-400"
          @click="onRemove"
        >
          移除链接
        </button>
        <span v-else></span>
        <div class="flex items-center gap-2">
          <button type="button" class="btn-base" @click="closeLinkDialog">取消</button>
          <button
            type="button"
            class="btn-base btn-primary"
            :disabled="!linkDialog.href.trim()"
            @click="submit"
          >
            {{ linkDialog.hasExisting ? '保存链接' : '插入链接' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
