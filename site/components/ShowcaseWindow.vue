<script setup lang="ts">
import { computed, ref } from 'vue'
import SiteIcon from './SiteIcon.vue'
import ZoomLightbox from './ZoomLightbox.vue'

const shots = [
  { key: 'dark', label: '深色主题', src: './assets/screenshot-dark.jpg', caption: '深色主题 · 大纲侧栏、Mermaid 图表与内置缩放工具栏' },
  { key: 'light', label: '浅色主题', src: './assets/screenshot-light.jpg', caption: '浅色主题 · 清爽排版与即时渲染效果' },
  { key: 'source', label: '源码模式', src: './assets/screenshot-source.jpg', caption: '源码模式 · Ctrl+/ 一键切换 Markdown 原文' },
  { key: 'mindmap', label: '思维导图', src: './assets/screenshot-mindmap.jpg', caption: 'XMind 思维导图 · Markdown 一键转导图与布局编辑' },
]

const activeKey = ref('dark')
const zoomOpen = ref(false)
const active = computed(() => shots.find((s) => s.key === activeKey.value) || shots[0])
</script>

<template>
  <div>
    <div class="window-card">
      <div class="window-bar">
        <div class="window-dots"><span></span><span></span><span></span></div>
        <div class="window-title">openTypora — {{ active.label }}</div>
        <div class="seg-tabs" role="tablist" aria-label="切换软件预览图">
          <button
            v-for="s in shots"
            :key="s.key"
            type="button"
            role="tab"
            class="seg-tab"
            :class="{ active: s.key === active.key }"
            :aria-selected="s.key === active.key"
            @click="activeKey = s.key"
          >{{ s.label }}</button>
        </div>
      </div>
      <div class="window-body" title="点击放大查看界面细节" @click="zoomOpen = true">
        <img :src="active.src" :alt="active.caption" width="1600" height="1000" />
      </div>
    </div>
    <p style="display:flex;align-items:center;justify-content:center;gap:6px;margin:12px 0 0;color:var(--muted);font-size:12.5px">
      {{ active.caption }} · 点击画面放大查看 <SiteIcon name="zoom" :size="14" />
    </p>
    <ZoomLightbox v-model:open="zoomOpen" :src="active.src" :title="active.caption" />
  </div>
</template>
