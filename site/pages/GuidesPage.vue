<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppShell from '../components/AppShell.vue'
import AppSelect, { type AppSelectOption } from '../components/AppSelect.vue'
import { GUIDE_CHAPTERS, type GuideBlock } from '../data/guides'

const activeId = ref('')
const mobileSelected = ref('')
const copiedKey = ref('')
let observer: IntersectionObserver | null = null

const jumpOptions = computed<AppSelectOption[]>(() => {
  const list: AppSelectOption[] = []
  for (const ch of GUIDE_CHAPTERS) {
    for (const sec of ch.sections) list.push({ value: sec.id, label: sec.title, group: ch.title })
  }
  return list
})

function scrollToId(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function onMobileJump(id: string) {
  mobileSelected.value = id
  scrollToId(id)
}

function handleLocationHash() {
  const raw = window.location.hash || ''
  const clean = raw.replace(/^#\/?/, '')
  if (!clean) return
  window.setTimeout(() => scrollToId(clean), 60)
}

function copyCode(block: GuideBlock, key: string) {
  navigator.clipboard?.writeText(block.code || '').then(() => {
    copiedKey.value = key
    window.setTimeout(() => { if (copiedKey.value === key) copiedKey.value = '' }, 1600)
  })
}

onMounted(() => {
  if (!mobileSelected.value && GUIDE_CHAPTERS[0]?.sections[0]) mobileSelected.value = GUIDE_CHAPTERS[0].sections[0].id
  window.addEventListener('hashchange', handleLocationHash)
  handleLocationHash()
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          activeId.value = entry.target.id
          mobileSelected.value = entry.target.id
        }
      }
    }, { rootMargin: '-12% 0px -72% 0px', threshold: 0 })
    document.querySelectorAll('.doc-card[id]').forEach((el) => observer?.observe(el))
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('hashchange', handleLocationHash)
  observer?.disconnect()
})
</script>

<template>
  <AppShell page="guides">
    <section class="page-hero" style="padding-bottom:22px">
      <div class="container">
        <span class="eyebrow">DOCUMENTATION</span>
        <h1 style="font-size:clamp(1.9rem,3.2vw,2.8rem)">使用与开发教程</h1>
        <p class="lead">从安装与 Markdown 排版到思维导图、右侧插件栏、云同步、AI 配置、集成终端，以及自研同类编辑器的技术路线。全部章节展开可读、可搜索、可直接跳转。</p>
      </div>
    </section>

    <div class="docs-mobile-bar">
      <div class="container" style="width:100%">
        <AppSelect :model-value="mobileSelected" :options="jumpOptions" size="sm" aria-label="跳转到教程小节" placeholder="选择教程小节" @update:model-value="onMobileJump" />
      </div>
    </div>

    <div class="container">
      <div class="docs-layout">
        <aside class="docs-sidebar" aria-label="教程目录">
          <div v-for="ch in GUIDE_CHAPTERS" :key="ch.id" class="ds-chapter">
            <a :href="'#' + ch.id" class="ds-chapter-title">{{ ch.title }}</a>
            <a v-for="sec in ch.sections" :key="sec.id" :href="'#' + sec.id" class="ds-link" :class="{ active: activeId === sec.id }">{{ sec.title }}</a>
          </div>
        </aside>

        <div class="docs-content">
          <section v-for="ch in GUIDE_CHAPTERS" :key="ch.id" :id="ch.id" class="doc-chapter" style="scroll-margin-top:92px">
            <h2 class="chapter-heading">{{ ch.title }}</h2>
            <article v-for="sec in ch.sections" :key="sec.id" :id="sec.id" class="doc-card">
              <h3>{{ sec.title }}</h3>
              <template v-for="(b, bi) in sec.blocks" :key="bi">
                <div v-if="b.type === 'html' || b.type === 'list'" v-html="b.html"></div>
                <div v-else-if="b.type === 'callout'" class="doc-callout">{{ b.text }}</div>
                <div v-else-if="b.type === 'table'" class="table-scroll">
                  <table class="doc-table">
                    <thead><tr><th v-for="h in b.headers" :key="h">{{ h }}</th></tr></thead>
                    <tbody><tr v-for="(row, ri) in b.rows" :key="ri"><td v-for="(cell, ci) in row" :key="ci">{{ cell }}</td></tr></tbody>
                  </table>
                </div>
                <div v-else-if="b.type === 'code'" class="doc-code-card">
                  <div class="doc-code-head">
                    <span class="mono">{{ b.lang || 'code' }}</span>
                    <button type="button" class="dc-copy-btn" @click="copyCode(b, sec.id + '-' + bi)">{{ copiedKey === sec.id + '-' + bi ? '已复制' : '复制' }}</button>
                  </div>
                  <pre><code>{{ b.code }}</code></pre>
                </div>
                <div v-else-if="b.type === 'roadmap'" class="roadmap-grid">
                  <div v-for="c in b.cards" :key="c.title" class="road-card"><strong>{{ c.title }}</strong><p>{{ c.text }}</p></div>
                </div>
              </template>
            </article>
          </section>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<style>
.doc-code-card { margin: 12px 0; border: 1px solid var(--border); border-radius: 10px; background: #0d0e14; color: #e8e8ee; overflow: hidden; }
.doc-code-head { display: flex; align-items: center; justify-content: space-between; padding: 7px 12px; background: #161824; border-bottom: 1px solid #272732; color: #9ca3af; font-size: 12px; }
.doc-code-card pre { margin: 0; padding: 13px 15px; overflow-x: auto; font-size: 12.5px; line-height: 1.7; }
.doc-code-card code { font-family: "JetBrains Mono", Consolas, monospace; }
.dc-copy-btn { border: 1px solid #34364a; background: #1c1e2b; color: #c7d2fe; border-radius: 6px; padding: 2px 9px; font-size: 11.5px; cursor: pointer; }
.dc-copy-btn:hover { border-color: #818cf8; }
.doc-card code { font-family: "JetBrains Mono", Consolas, monospace; }
</style>
