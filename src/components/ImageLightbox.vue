<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import {
  closeImagePreview,
  previewImageAlt,
  previewImageSrc,
} from '../composables/useEditor'
import AppIcon from './AppIcon.vue'

const zoomed = ref(false)

watch(previewImageSrc, () => {
  zoomed.value = false
})

function onKeydown(event: KeyboardEvent) {
  if (!previewImageSrc.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    closeImagePreview()
  } else if (event.key === '+' || event.key === '=') {
    zoomed.value = true
  } else if (event.key === '-') {
    zoomed.value = false
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div
    v-if="previewImageSrc"
    class="image-lightbox fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    data-print="hide"
    @click.self="closeImagePreview"
  >
    <div class="lightbox-toolbar">
      <button
        type="button"
        class="lightbox-btn"
        :title="zoomed ? '缩小' : '放大'"
        @click="zoomed = !zoomed"
      >
        <AppIcon :name="zoomed ? 'search' : 'zoom-in'" :size="16" />
      </button>
      <button
        type="button"
        class="lightbox-btn"
        title="重置缩放"
        @click="zoomed = false"
      >
        100%
      </button>
      <button
        type="button"
        class="lightbox-btn"
        title="关闭 (Esc)"
        @click="closeImagePreview"
      >
        <AppIcon name="x" :size="16" />
      </button>
    </div>
    <div class="lightbox-stage" @click="zoomed = !zoomed">
      <img
        :src="previewImageSrc"
        :alt="previewImageAlt"
        class="lightbox-image"
        :class="{ 'lightbox-image-zoomed': zoomed }"
        @click.stop="zoomed = !zoomed"
      />
    </div>
    <div v-if="previewImageAlt" class="lightbox-caption">{{ previewImageAlt }}</div>
  </div>
</template>
