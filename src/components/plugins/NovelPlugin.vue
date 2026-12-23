<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'

interface Chapter {
  title: string
  content: string
}

interface NovelStore {
  title: string
  text: string
  chapterIndex: number
  fontSize: number
}

const STORAGE_KEY = 'opentypora-plugin-novel-v1'
const SAMPLE = [
  '第一章 初到小镇',
  '清晨的薄雾还没有散去，林舟背着一只旧帆布包走下车。',
  '小镇的街道不宽，两侧是安静的店铺和刚刚开门的茶馆。',
  '他抬头看了看远处的山，决定先找个地方住下。',
  '',
  '第二章 茶馆里的老人',
  '茶馆里只有一位老人，正慢悠悠地擦着茶杯。',
  '“年轻人，是来旅行，还是来找什么东西？”老人问。',
  '林舟笑了笑，没有立刻回答。',
  '',
  '第三章 山上的灯火',
  '傍晚时分，山腰亮起了一排温暖的灯火。',
  '老人说，那是守山人点的灯，已经亮了很多年。',
  '林舟望着那片光，忽然觉得这一趟来得值得。',
].join('\n')

function loadStore(): Partial<NovelStore> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const stored = loadStore()
const docTitle = ref(typeof stored.title === 'string' ? stored.title : '')
const fullText = ref(typeof stored.text === 'string' ? stored.text : '')
const fontSize = ref(Number(stored.fontSize) || 16)
const chapterIndex = ref(0)
const filterText = ref('')
const readerRef = ref<HTMLElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

function parseChapters(text: string): Chapter[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
  if (!normalized) return []
  const pattern = /(?:^|\n)\s*((?:第[零一二三四五六七八九十百千万两\d]+[章回卷节部篇集][^\n]{0,30})|(?:Chapter\s+\d+[^\n]{0,30}))\s*(?=\n|$)/g
  const marks: Array<{ index: number; title: string; end: number }> = []
  let match: RegExpExecArray | null
  while ((match = pattern.exec(normalized)) !== null) {
    marks.push({ index: match.index, title: match[1].trim(), end: match.index + match[0].length })
  }
  if (marks.length === 0) return [{ title: docTitle.value || '全文', content: normalized }]
  const chapters: Chapter[] = []
  const preface = normalized.slice(0, marks[0].index).trim()
  if (preface) chapters.push({ title: '序章', content: preface })
  for (let i = 0; i < marks.length; i++) {
    const start = marks[i].end
    const end = i + 1 < marks.length ? marks[i + 1].index : normalized.length
    chapters.push({ title: marks[i].title, content: normalized.slice(start, end).trim() })
  }
  return chapters
}

const chapters = computed(() => parseChapters(fullText.value))
const currentChapter = computed(() => chapters.value[chapterIndex.value] ?? null)
const paragraphs = computed(() =>
  (currentChapter.value?.content ?? '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean),
)

const progressLabel = computed(() =>
  chapters.value.length > 0
    ? `第 ${chapterIndex.value + 1} / ${chapters.value.length} 章`
    : '未加载内容',
)

watch(
  [docTitle, fullText, fontSize, chapterIndex],
  () => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          title: docTitle.value,
          text: fullText.value.length < 1_500_000 ? fullText.value : '',
          chapterIndex: chapterIndex.value,
          fontSize: fontSize.value,
        }),
      )
    } catch {
      // ignore storage quota errors
    }
  },
)

if (typeof stored.chapterIndex === 'number') {
  chapterIndex.value = Math.max(0, stored.chapterIndex)
}

function applyText(title: string, text: string) {
  docTitle.value = title
  fullText.value = text
  chapterIndex.value = 0
  filterText.value = ''
  nextTick(() => readerRef.value?.scrollTo({ top: 0 }))
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    applyText(file.name.replace(/\.txt$/i, ''), String(reader.result ?? ''))
  }
  reader.readAsText(file, 'utf-8')
  input.value = ''
}

function loadSample() {
  applyText('示例小说', SAMPLE)
}

function goChapter(delta: number) {
  const next = chapterIndex.value + delta
  if (next < 0 || next >= chapters.value.length) return
  chapterIndex.value = next
  nextTick(() => readerRef.value?.scrollTo({ top: 0 }))
}

function onChapterSelect(event: Event) {
  chapterIndex.value = Number((event.target as HTMLSelectElement).value)
  nextTick(() => readerRef.value?.scrollTo({ top: 0 }))
}
</script>

<template>
  <div class="novel-panel">
    <div class="novel-toolbar">
      <input
        ref="fileInput"
        type="file"
        accept=".txt,text/plain"
        class="hidden"
        @change="onFileChange"
      />
      <button type="button" class="btn-base btn-primary" @click="fileInput?.click()">
        <AppIcon name="folder-open" :size="14" />
        <span>选择 TXT 小说</span>
      </button>
      <button type="button" class="btn-base" @click="loadSample">载入示例</button>
      <span v-if="docTitle" class="novel-title truncate" :title="docTitle">{{ docTitle }}</span>
      <div class="flex-1"></div>
      <button type="button" class="icon-btn" title="减小字号" @click="fontSize = Math.max(12, fontSize - 1)">A-</button>
      <button type="button" class="icon-btn" title="增大字号" @click="fontSize = Math.min(28, fontSize + 1)">A+</button>
    </div>
    <div v-if="chapters.length > 0" class="novel-nav">
      <button type="button" class="btn-base" :disabled="chapterIndex <= 0" @click="goChapter(-1)">上一章</button>
      <select class="input-base novel-select" :value="chapterIndex" @change="onChapterSelect">
        <option v-for="(chapter, index) in chapters" :key="index" :value="index">
          {{ chapter.title }}
        </option>
      </select>
      <button type="button" class="btn-base" :disabled="chapterIndex >= chapters.length - 1" @click="goChapter(1)">下一章</button>
      <span class="text-xs text-muted">{{ progressLabel }}</span>
    </div>
    <div v-if="!currentChapter" class="novel-empty">
      <div class="novel-empty-icon"><AppIcon name="book-open" :size="26" /></div>
      <p class="text-sm font-medium text-foreground">还没有打开小说</p>
      <p class="mt-1 text-xs text-muted">选择一个本地 TXT 文件，或点击「载入示例」体验阅读模式。</p>
    </div>
    <div v-else ref="readerRef" class="novel-reader" :style="{ fontSize: fontSize + 'px' }">
      <h3 class="novel-chapter-title">{{ currentChapter.title }}</h3>
      <p v-for="(paragraph, index) in paragraphs" :key="index" class="novel-paragraph">
        {{ paragraph }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.novel-panel { display: flex; flex-direction: column; min-height: 0; flex: 1; }
.novel-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--border); }
.novel-title { max-width: 180px; font-size: 12.5px; font-weight: 600; color: var(--foreground); }
.novel-nav { display: flex; align-items: center; gap: 8px; padding: 8px 16px; border-bottom: 1px solid var(--border); background: var(--panel); }
.novel-select { flex: 1; min-width: 0; max-width: 360px; }
.novel-empty { display: flex; flex: 1; min-height: 240px; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 24px; }
.novel-empty-icon { display: flex; width: 52px; height: 52px; align-items: center; justify-content: center; border-radius: 16px; border: 1px solid var(--border); background: var(--panel); color: var(--muted); margin-bottom: 10px; }
.novel-reader { flex: 1; min-height: 240px; max-height: 56vh; overflow-y: auto; padding: 22px 30px 32px; background: var(--background); color: var(--foreground); line-height: 1.9; }
.novel-chapter-title { margin-bottom: 14px; font-size: 1.25em; font-weight: 700; text-align: center; }
.novel-paragraph { margin: 0 0 0.7em; text-indent: 2em; word-break: break-word; }
@media (max-width: 640px) {
  .novel-reader { padding: 16px 18px 24px; }
}
</style>
