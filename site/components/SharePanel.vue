<script setup lang="ts">
import { computed, ref } from 'vue'
import { SHARE_PLATFORMS, type SharePlatform } from '../data/sharePlatforms'
import SiteIcon from './SiteIcon.vue'

withDefaults(defineProps<{ showClose?: boolean }>(), { showClose: false })
const emit = defineEmits<{ (e: 'close'): void }>()

const group = ref('全部')
const groups = ['全部', '国内', '海外']
const selected = ref<SharePlatform>(SHARE_PLATFORMS[0])
const draftText = ref(SHARE_PLATFORMS[0].text)
const copyFeedback = ref('')

const filtered = computed(() =>
  SHARE_PLATFORMS.filter((p) => group.value === '全部' || p.group === group.value),
)

function choose(p: SharePlatform) {
  selected.value = p
  draftText.value = p.text
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text)
    copyFeedback.value = label
    window.setTimeout(() => {
      copyFeedback.value = ''
    }, 1800)
  } catch {
    copyFeedback.value = '复制失败，请手动选择复制'
  }
}
</script>

<template>
  <div class="share-panel-inner">
    <div class="sp-head">
      <div>
        <span class="sp-title">一键分享 openTypora</span>
        <p style="margin:2px 0 0;font-size:11.5px;color:var(--muted)">已为 22 个国内外平台写好差异化文案，可直接编辑</p>
      </div>
      <div class="sp-links">
        <button type="button" class="sp-link-btn" @click="copyText('https://dby321.github.io/openTypora/', '官网链接已复制')">复制官网</button>
        <button type="button" class="sp-link-btn" @click="copyText('https://github.com/dby321/openTypora', 'GitHub 链接已复制')">复制仓库</button>
        <button v-if="showClose" type="button" class="sp-link-btn" aria-label="关闭分享面板" @click="emit('close')">✕</button>
      </div>
    </div>
    <div class="sp-tabs" role="group" aria-label="分享平台分组">
      <button
        v-for="g in groups"
        :key="g"
        type="button"
        class="seg-pill"
        :class="{ active: group === g }"
        @click="group = g"
      >{{ g === '全部' ? '全部平台' : g + '平台' }}</button>
      <span class="sp-count">{{ filtered.length }} 个平台</span>
    </div>
    <div class="sp-grid">
      <button
        v-for="p in filtered"
        :key="p.id"
        type="button"
        class="sp-chip"
        :class="{ active: selected.id === p.id }"
        :title="p.name + '（' + p.group + '）'"
        @click="choose(p)"
      >{{ p.name }}</button>
    </div>
    <textarea v-model="draftText" class="sp-textarea" aria-label="分享文案内容" spellcheck="false"></textarea>
    <div class="sp-actions">
      <button type="button" class="btn btn-primary btn-sm" @click="copyText(draftText, '已复制 ' + selected.name + ' 文案')">
        <SiteIcon name="copy" :size="14" />
        <span>{{ copyFeedback || '复制文案' }}</span>
      </button>
      <a
        v-if="selected.url"
        :href="selected.url"
        target="_blank"
        rel="noopener"
        class="btn btn-secondary btn-sm"
      >打开分享页 ↗</a>
      <span v-if="copyFeedback && copyFeedback !== '已复制 ' + selected.name + ' 文案'" style="font-size:11.5px;color:var(--success)">{{ copyFeedback }}</span>
    </div>
    <div class="sp-note">
      {{ selected.url ? '可直接跳转分享页，或复制文案后粘贴发布。' : '该平台不支持网页一键跳转，复制文案后前往平台粘贴即可。' }}
      当前已选：{{ selected.name }}
    </div>
  </div>
</template>
