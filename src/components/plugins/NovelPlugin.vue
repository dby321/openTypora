<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import AppIcon from '../AppIcon.vue'
import { showToast } from '../../composables/useToast'
import {
  NOVEL_FONT_FAMILIES,
  NOVEL_LINE_HEIGHTS,
  NOVEL_MAX_FILE_SIZE,
  NOVEL_THEMES,
  chapterContent,
  chapterParagraphs,
  clampNumber,
  deriveBookTitle,
  extractAuthor,
  extractAuthorFromFileName,
  formatFileSize,
  formatPercent,
  formatReadTime,
  normalizeProgress,
  parseChapterMarks,
  progressPercent,
  searchChapterIndexes,
  type NovelBookMeta,
  type NovelBookmark,
  type NovelChapterMark,
  type NovelFontFamily,
  type NovelReaderSettings,
  type NovelTheme,
} from '../../plugins/novel'
import {
  deleteNovelBook,
  listNovelBooks,
  loadActiveNovelId,
  loadNovelSettings,
  migrateLegacyNovel,
  readNovelContent,
  saveActiveNovelId,
  saveNovelBook,
  saveNovelSettings,
  updateNovelMeta,
} from '../../plugins/novelStorage'
import { BOOK_ACCEPT, BOOK_FORMAT_LABELS, importBookFile, isSupportedBookFile, type BookFormat } from '../../plugins/bookImport'
import { createId } from '../../plugins/todo'

const books = ref<NovelBookMeta[]>([])
const activeBookId = ref<string | null>(null)
const content = shallowRef('')
const marks = shallowRef<NovelChapterMark[]>([])
const chapterIndex = ref(0)
const scrollRatio = ref(0)
const currentPercent = ref(0)
const initializing = ref(true)
const importing = ref(false)

const settings = ref<NovelReaderSettings>(loadNovelSettings())
const showSettings = ref(false)
const showCatalog = ref(false)
const catalogTab = ref<'chapters' | 'bookmarks'>('chapters')
const catalogQuery = ref('')
const catalogLimit = ref(120)
const deleteConfirmId = ref<string | null>(null)
const dragActive = ref(false)

const panelRef = ref<HTMLElement | null>(null)
const readerRef = ref<HTMLElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const catalogListRef = ref<HTMLElement | null>(null)

let progressPersistTimer: number | null = null
let scrollRestoring = false
let storageErrorShown = false

const activeBook = computed(() => books.value.find((book) => book.id === activeBookId.value) ?? null)
const sortedBooks = computed(() => [...books.value].sort((a, b) => b.lastReadAt - a.lastReadAt))
const currentChapter = computed(() => marks.value[chapterIndex.value] ?? null)
const chapterTitle = computed(() => currentChapter.value?.title ?? '')
const paragraphs = computed(() => chapterParagraphs(chapterContent(content.value, currentChapter.value)))
const progressLabel = computed(() =>
  marks.value.length > 0 ? `第 ${chapterIndex.value + 1} / ${marks.value.length} 章` : '',
)
const currentPercentLabel = computed(() => formatPercent(currentPercent.value))
const activeBookmarks = computed(() => activeBook.value?.bookmarks ?? [])
const hasBookmarkHere = computed(() => activeBookmarks.value.some((item) => item.chapterIndex === chapterIndex.value))
const filteredChapterIndexes = computed(() => searchChapterIndexes(marks.value, catalogQuery.value))
const visibleChapterIndexes = computed(() => filteredChapterIndexes.value.slice(0, catalogLimit.value))
const hasMoreChapters = computed(() => filteredChapterIndexes.value.length > catalogLimit.value)
const readerStyle = computed(() => ({
  fontSize: `${settings.value.fontSize}px`,
  lineHeight: String(settings.value.lineHeight),
}))
const panelClass = computed(() => {
  if (!activeBook.value) return {}
  return {
    [`novel-theme-${settings.value.theme}`]: true,
    [`novel-font-${settings.value.fontFamily}`]: true,
  }
})

watch(
  settings,
  (value) => {
    saveNovelSettings(value)
  },
  { deep: true },
)

watch(catalogQuery, () => {
  catalogLimit.value = 120
})

function errorMessage(error: unknown, fallback = '操作失败'): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function handleStorageError() {
  if (storageErrorShown) return
  storageErrorShown = true
  showToast('阅读进度保存失败：本地存储不可用', 'error')
}

async function init() {
  initializing.value = true
  try {
    let list = await listNovelBooks()
    if (list.length === 0) {
      const migrated = await migrateLegacyNovel()
      if (migrated) {
        books.value = [migrated]
        initializing.value = false
        await openBook(migrated.id)
        return
      }
    }
    books.value = list
    const storedId = loadActiveNovelId()
    if (storedId && list.some((book) => book.id === storedId)) {
      initializing.value = false
      await openBook(storedId)
    }
  } catch (error) {
    showToast(errorMessage(error, '初始化本地书架失败'), 'error')
  } finally {
    initializing.value = false
  }
}

async function openBook(id: string) {
  const meta = books.value.find((book) => book.id === id)
  if (!meta) return
  try {
    const text = await readNovelContent(id)
    if (text === null) {
      showToast(`找不到《${meta.title}》的正文内容`, 'error')
      return
    }
    const nextMarks = parseChapterMarks(text)
    content.value = text
    marks.value = nextMarks
    const progress = normalizeProgress(meta.progress, nextMarks.length)
    chapterIndex.value = progress.chapterIndex
    scrollRatio.value = progress.scrollRatio
    currentPercent.value = progressPercent(nextMarks, progress.chapterIndex, progress.scrollRatio, text.length)
    activeBookId.value = id
    saveActiveNovelId(id)
    showCatalog.value = false
    showSettings.value = false
    catalogQuery.value = ''
    updateBookMeta({ progress: { ...progress, percent: currentPercent.value }, lastReadAt: Date.now(), chapterCount: nextMarks.length })
    await applyScrollRatio(progress.scrollRatio)
  } catch (error) {
    showToast(errorMessage(error, '打开小说失败'), 'error')
  }
}

async function backToLibrary() {
  flushProgressNow()
  saveActiveNovelId('')
  activeBookId.value = null
  content.value = ''
  marks.value = []
  chapterIndex.value = 0
  scrollRatio.value = 0
  currentPercent.value = 0
  showCatalog.value = false
  showSettings.value = false
}

async function applyScrollRatio(ratio: number) {
  scrollRestoring = true
  await nextTick()
  const el = readerRef.value
  if (el) {
    const max = Math.max(0, el.scrollHeight - el.clientHeight)
    el.scrollTop = max * clampNumber(ratio, 0, 1)
  }
  window.setTimeout(() => {
    scrollRestoring = false
  }, 80)
}

function computeScrollRatio(): number {
  const el = readerRef.value
  if (!el) return 0
  const max = el.scrollHeight - el.clientHeight
  if (max <= 4) return 1
  return clampNumber(el.scrollTop / max, 0, 1)
}

function onReaderScroll() {
  if (scrollRestoring || !activeBookId.value) return
  scrollRatio.value = computeScrollRatio()
  currentPercent.value = progressPercent(marks.value, chapterIndex.value, scrollRatio.value, content.value.length)
  scheduleProgressPersist()
}

function scheduleProgressPersist() {
  if (progressPersistTimer !== null) window.clearTimeout(progressPersistTimer)
  progressPersistTimer = window.setTimeout(() => {
    progressPersistTimer = null
    flushProgressNow()
  }, 600)
}

function flushProgressNow() {
  const id = activeBookId.value
  if (!id) return
  const index = books.value.findIndex((book) => book.id === id)
  if (index < 0) return
  const next: NovelBookMeta = {
    ...books.value[index],
    lastReadAt: Date.now(),
    progress: { chapterIndex: chapterIndex.value, scrollRatio: scrollRatio.value, percent: currentPercent.value },
  }
  books.value.splice(index, 1, next)
  updateNovelMeta(next).catch(handleStorageError)
}

function updateBookMeta(patch: Partial<NovelBookMeta>) {
  const id = activeBookId.value
  if (!id) return
  const index = books.value.findIndex((book) => book.id === id)
  if (index < 0) return
  const next: NovelBookMeta = { ...books.value[index], ...patch, updatedAt: Date.now() }
  books.value.splice(index, 1, next)
  updateNovelMeta(next).catch(handleStorageError)
}

function goToChapter(index: number, ratio = 0) {
  if (marks.value.length === 0) return
  if (progressPersistTimer !== null) {
    window.clearTimeout(progressPersistTimer)
    progressPersistTimer = null
  }
  const next = Math.round(clampNumber(index, 0, marks.value.length - 1))
  chapterIndex.value = next
  scrollRatio.value = clampNumber(ratio, 0, 1)
  currentPercent.value = progressPercent(marks.value, next, scrollRatio.value, content.value.length)
  showCatalog.value = false
  catalogQuery.value = ''
  void applyScrollRatio(scrollRatio.value)
  flushProgressNow()
}

function prevChapter() {
  if (chapterIndex.value > 0) goToChapter(chapterIndex.value - 1, 0)
}

function nextChapter() {
  if (chapterIndex.value < marks.value.length - 1) goToChapter(chapterIndex.value + 1, 0)
}

function onReaderKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    prevChapter()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    nextChapter()
  }
}

function onPanelKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (showCatalog.value) {
    showCatalog.value = false
    event.stopPropagation()
  } else if (showSettings.value) {
    showSettings.value = false
    event.stopPropagation()
  }
}

function toggleCatalog() {
  if (showCatalog.value) {
    showCatalog.value = false
    return
  }
  showSettings.value = false
  showCatalog.value = true
  catalogTab.value = 'chapters'
  catalogQuery.value = ''
  catalogLimit.value = 120
  nextTick(() => {
    const active = catalogListRef.value?.querySelector<HTMLElement>('.novel-catalog-item.active')
    active?.scrollIntoView({ block: 'center' })
  })
}

function toggleSettings() {
  showCatalog.value = false
  showSettings.value = !showSettings.value
}

function jumpBookmark(bookmark: NovelBookmark) {
  goToChapter(bookmark.chapterIndex, bookmark.scrollRatio)
}

function toggleBookmark() {
  const book = activeBook.value
  if (!book) return
  const existing = book.bookmarks.find((item) => item.chapterIndex === chapterIndex.value)
  if (existing) {
    updateBookMeta({ bookmarks: book.bookmarks.filter((item) => item.id !== existing.id) })
    showToast('已移除本章书签', 'info')
    return
  }
  const mark = marks.value[chapterIndex.value]
  const bookmark: NovelBookmark = {
    id: createId(),
    chapterIndex: chapterIndex.value,
    scrollRatio: scrollRatio.value,
    percent: currentPercent.value,
    label: mark?.title ?? `第 ${chapterIndex.value + 1} 章`,
    createdAt: Date.now(),
  }
  updateBookMeta({
    bookmarks: [...book.bookmarks, bookmark].sort((a, b) => a.chapterIndex - b.chapterIndex),
  })
  showToast('已添加书签', 'success')
}

function removeBookmark(id: string) {
  const book = activeBook.value
  if (!book) return
  updateBookMeta({ bookmarks: book.bookmarks.filter((item) => item.id !== id) })
}

function adjustFontSize(delta: number) {
  settings.value = {
    ...settings.value,
    fontSize: clampNumber(settings.value.fontSize + delta, 12, 32),
  }
}

function setFontFamily(fontFamily: NovelFontFamily) {
  settings.value = { ...settings.value, fontFamily }
}

function setLineHeight(lineHeight: number) {
  settings.value = { ...settings.value, lineHeight }
}

function setTheme(theme: NovelTheme) {
  settings.value = { ...settings.value, theme }
}

function bookFormatLabel(book: NovelBookMeta): string {
  const format = (book.format || 'TXT').toUpperCase() as BookFormat
  if (format === 'TXT' && book.encoding) return `${format} · ${book.encoding}`
  return BOOK_FORMAT_LABELS[format] ?? format
}

async function importFiles(fileList: FileList | File[] | null) {
  const files = Array.from(fileList ?? []).filter((file) => isSupportedBookFile(file.name, file.type))
  if (files.length === 0) {
    showToast('请选择支持的电子书格式：TXT、EPUB、MOBI、AZW3、PDF、FB2、DOCX、HTML、RTF 等', 'info')
    return
  }
  importing.value = true
  let firstImportedId: string | null = null
  try {
    for (const file of files) {
      const fallbackTitle = deriveBookTitle(file.name)
      if (file.size > NOVEL_MAX_FILE_SIZE) {
        showToast(`《${fallbackTitle}》超过 ${formatFileSize(NOVEL_MAX_FILE_SIZE)}，未导入`, 'error')
        continue
      }
      try {
        const buffer = await file.arrayBuffer()
        const parsed = await importBookFile(file.name, buffer, file.type)
        const nextMarks = parseChapterMarks(parsed.text)
        const now = Date.now()
        const meta: NovelBookMeta = {
          id: createId(),
          title: parsed.title || fallbackTitle,
          author:
            parsed.author ||
            extractAuthor(parsed.text) ||
            extractAuthorFromFileName(file.name),
          size: file.size || new TextEncoder().encode(parsed.text).length,
          format: parsed.format,
          encoding: parsed.encoding,
          chapterCount: nextMarks.length,
          createdAt: now,
          updatedAt: now,
          lastReadAt: now,
          progress: { chapterIndex: 0, scrollRatio: 0, percent: 0 },
          bookmarks: [],
        }
        await saveNovelBook(meta, parsed.text)
        books.value = [...books.value, meta]
        if (!firstImportedId) firstImportedId = meta.id
        const formatNote = parsed.format === 'TXT' && parsed.encoding !== 'UTF-8' ? ` ${parsed.encoding}` : ` ${parsed.format}`
        showToast(`已导入《${meta.title}》· ${nextMarks.length} 章 ·${formatNote}`, 'success')
      } catch (error) {
        showToast(`导入《${fallbackTitle}》失败：${errorMessage(error)}`, 'error')
      }
    }
  } finally {
    importing.value = false
    if (fileInput.value) fileInput.value.value = ''
  }
  if (firstImportedId) await openBook(firstImportedId)
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  void importFiles(input.files)
}

function onPanelDragOver(event: DragEvent) {
  if (!event.dataTransfer?.types?.includes('Files')) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
  dragActive.value = true
}

function onPanelDragLeave(event: DragEvent) {
  const related = event.relatedTarget as Node | null
  if (related && panelRef.value?.contains(related)) return
  dragActive.value = false
}

function onPanelDrop(event: DragEvent) {
  dragActive.value = false
  const files = event.dataTransfer?.files
  if (files && files.length > 0) void importFiles(files)
}

async function confirmDeleteBook(id: string) {
  const book = books.value.find((item) => item.id === id)
  if (!book) return
  try {
    await deleteNovelBook(id)
    books.value = books.value.filter((item) => item.id !== id)
    if (activeBookId.value === id) {
      activeBookId.value = null
      content.value = ''
      marks.value = []
      saveActiveNovelId('')
    }
    deleteConfirmId.value = null
    showToast(`已删除《${book.title}》`, 'info')
  } catch (error) {
    showToast(errorMessage(error, '删除书籍失败'), 'error')
  }
}

function onBeforeUnload() {
  flushProgressNow()
}

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload)
  void init()
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  if (progressPersistTimer !== null) window.clearTimeout(progressPersistTimer)
  flushProgressNow()
})
</script>

<template>
  <div
    ref="panelRef"
    class="novel-panel"
    :class="panelClass"
    @keydown="onPanelKeydown"
    @dragover="onPanelDragOver"
    @dragleave="onPanelDragLeave"
    @drop.prevent="onPanelDrop"
  >
    <input
      ref="fileInput"
      type="file"
      :accept="BOOK_ACCEPT"
      multiple
      class="novel-file-input"
      @change="onFileChange"
    />

    <div v-if="initializing" class="novel-loading">正在加载本地书架…</div>

    <div v-else-if="!activeBook" class="novel-library">
      <div class="novel-library-head">
        <div class="min-w-0">
          <h3 class="novel-library-title">我的书架</h3>
          <p class="novel-library-sub">{{ books.length > 0 ? `${books.length} 本书 · 仅保存在本机` : '导入本地电子书开始阅读' }}</p>
        </div>
        <button type="button" class="btn-base btn-primary novel-import-btn" :disabled="importing" @click="fileInput?.click()">
          <AppIcon name="folder-open" :size="14" />
          <span>{{ importing ? '解析中…' : '导入书籍' }}</span>
        </button>
      </div>

      <div v-if="books.length === 0" class="novel-library-empty">
        <div class="novel-empty-icon"><AppIcon name="book-open" :size="26" /></div>
        <p class="novel-empty-title">书架还是空的</p>
        <p class="novel-empty-hint">
          支持 TXT、EPUB、MOBI、AZW / AZW3、PDF、FB2、DOCX、HTML、RTF、Markdown 等主流格式，自动识别章节、编码与元数据，并记住阅读进度与书签。
        </p>
        <button type="button" class="btn-base btn-primary novel-empty-import" :disabled="importing" @click="fileInput?.click()">
          <AppIcon name="folder-open" :size="14" />
          <span>选择电子书文件</span>
        </button>
        <p class="novel-drop-hint">也可以把电子书文件直接拖到面板中</p>
      </div>

      <div v-else class="novel-shelf">
        <div
          v-for="book in sortedBooks"
          :key="book.id"
          class="novel-book-card"
          :class="{ 'novel-book-confirm': deleteConfirmId === book.id }"
        >
          <button type="button" class="novel-book-open" @click="openBook(book.id)">
            <span class="novel-book-cover"><AppIcon name="book-open" :size="18" /></span>
            <span class="novel-book-info">
              <span class="novel-book-name">
                <span class="novel-book-format">{{ bookFormatLabel(book) }}</span>
                {{ book.title }}
              </span>
              <span class="novel-book-author">
                {{ book.author || '未知作者' }} · {{ book.chapterCount }} 章 · {{ formatFileSize(book.size) }}
              </span>
              <span class="novel-book-progress-row">
                <span class="novel-book-progress-track">
                  <span class="novel-book-progress-fill" :style="{ width: book.progress.percent + '%' }"></span>
                </span>
                <span class="novel-book-progress-text">{{ formatPercent(book.progress.percent) }}</span>
              </span>
              <span class="novel-book-time">
                {{ book.progress.percent > 0 ? `上次阅读 ${formatReadTime(book.lastReadAt)}` : '尚未开始阅读' }} · {{ book.chapterCount }} 章
              </span>
            </span>
          </button>
          <div class="novel-book-actions">
            <template v-if="deleteConfirmId === book.id">
              <button type="button" class="btn-base novel-btn-sm novel-danger-btn" @click="confirmDeleteBook(book.id)">确认删除</button>
              <button type="button" class="btn-base novel-btn-sm" @click="deleteConfirmId = null">取消</button>
            </template>
            <template v-else>
              <button
                type="button"
                class="icon-btn novel-icon-sm"
                title="删除书籍"
                aria-label="删除书籍"
                @click="deleteConfirmId = book.id"
              >
                <AppIcon name="trash" :size="13" />
              </button>
              <button type="button" class="btn-base novel-btn-sm" @click="openBook(book.id)">
                {{ book.progress.percent > 0 ? '继续阅读' : '开始阅读' }}
              </button>
            </template>
          </div>
        </div>
      </div>

      <p v-if="books.length > 0" class="novel-library-foot">
        TXT / EPUB / MOBI / AZW3 / PDF / FB2 / DOCX / HTML / RTF · 正文与进度保存在本机 IndexedDB
      </p>
    </div>

    <template v-else>
      <div class="novel-reader-head">
        <button type="button" class="icon-btn novel-head-btn" title="返回书架" aria-label="返回书架" @click="backToLibrary">
          <AppIcon name="arrow-left" :size="15" />
        </button>
        <div class="novel-head-meta">
          <div class="novel-head-title" :title="activeBook.title">{{ activeBook.title }}</div>
          <div class="novel-head-sub">{{ activeBook.author || '未知作者' }} · {{ activeBook.format || 'TXT' }} · {{ progressLabel }}</div>
        </div>
        <button
          type="button"
          class="icon-btn novel-head-btn"
          :class="{ 'novel-head-active': hasBookmarkHere }"
          :title="hasBookmarkHere ? '移除本章书签' : '为当前位置添加书签'"
          :aria-label="hasBookmarkHere ? '移除本章书签' : '为当前位置添加书签'"
          :aria-pressed="hasBookmarkHere"
          @click="toggleBookmark"
        >
          <AppIcon name="bookmark" :size="15" />
        </button>
        <button type="button" class="icon-btn novel-head-btn" title="目录" aria-label="打开目录" @click="toggleCatalog">
          <AppIcon name="list" :size="15" />
        </button>
        <button
          type="button"
          class="icon-btn novel-head-btn"
          :class="{ 'novel-head-active': showSettings }"
          title="阅读设置"
          aria-label="阅读设置"
          @click="toggleSettings"
        >
          <AppIcon name="settings" :size="15" />
        </button>
      </div>

      <div class="novel-progress-track" aria-hidden="true">
        <div class="novel-progress-fill" :style="{ width: currentPercent + '%' }"></div>
      </div>

      <div v-if="showSettings" class="novel-settings-panel" role="dialog" aria-label="阅读设置">
        <div class="novel-setting-row">
          <span class="novel-setting-label">字号</span>
          <div class="novel-stepper">
            <button type="button" :disabled="settings.fontSize <= 12" aria-label="减小字号" @click="adjustFontSize(-1)">A-</button>
            <span class="novel-stepper-value">{{ settings.fontSize }}px</span>
            <button type="button" :disabled="settings.fontSize >= 32" aria-label="增大字号" @click="adjustFontSize(1)">A+</button>
          </div>
        </div>
        <div class="novel-setting-row">
          <span class="novel-setting-label">字体</span>
          <div class="novel-seg">
            <button
              v-for="font in NOVEL_FONT_FAMILIES"
              :key="font.id"
              type="button"
              :class="{ active: settings.fontFamily === font.id }"
              @click="setFontFamily(font.id)"
            >
              {{ font.label }}
            </button>
          </div>
        </div>
        <div class="novel-setting-row">
          <span class="novel-setting-label">行距</span>
          <div class="novel-seg">
            <button
              v-for="item in NOVEL_LINE_HEIGHTS"
              :key="item.value"
              type="button"
              :class="{ active: settings.lineHeight === item.value }"
              @click="setLineHeight(item.value)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>
        <div class="novel-setting-row">
          <span class="novel-setting-label">主题</span>
          <div class="novel-theme-list">
            <button
              v-for="item in NOVEL_THEMES"
              :key="item.id"
              type="button"
              class="novel-theme-swatch"
              :class="['novel-swatch-' + item.id, { active: settings.theme === item.id }]"
              :title="item.label"
              :aria-label="item.label"
              @click="setTheme(item.id)"
            >
              <span>{{ item.label }}</span>
            </button>
          </div>
        </div>
      </div>

      <div v-if="showCatalog" class="novel-drawer" role="dialog" aria-label="目录与书签">
        <div class="novel-drawer-head">
          <div class="novel-drawer-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              :class="{ active: catalogTab === 'chapters' }"
              :aria-selected="catalogTab === 'chapters'"
              @click="catalogTab = 'chapters'"
            >
              目录
            </button>
            <button
              type="button"
              role="tab"
              :class="{ active: catalogTab === 'bookmarks' }"
              :aria-selected="catalogTab === 'bookmarks'"
              @click="catalogTab = 'bookmarks'"
            >
              书签
              <span v-if="activeBookmarks.length > 0" class="novel-tab-count">{{ activeBookmarks.length }}</span>
            </button>
          </div>
          <button type="button" class="icon-btn novel-head-btn" title="关闭" aria-label="关闭目录" @click="showCatalog = false">
            <AppIcon name="x" :size="14" />
          </button>
        </div>

        <template v-if="catalogTab === 'chapters'">
          <label class="novel-catalog-search">
            <AppIcon name="search" :size="13" />
            <input v-model="catalogQuery" type="text" placeholder="搜索章节标题…" aria-label="搜索章节" spellcheck="false" />
            <button v-if="catalogQuery" type="button" aria-label="清空搜索" @click="catalogQuery = ''">
              <AppIcon name="x" :size="11" />
            </button>
          </label>
          <div ref="catalogListRef" class="novel-catalog-list">
            <div v-if="filteredChapterIndexes.length === 0" class="novel-drawer-empty">没有匹配的章节</div>
            <button
              v-for="idx in visibleChapterIndexes"
              :key="idx"
              type="button"
              class="novel-catalog-item"
              :class="{ active: idx === chapterIndex }"
              @click="goToChapter(idx, 0)"
            >
              <span class="novel-catalog-index">{{ idx + 1 }}</span>
              <span class="novel-catalog-title">{{ marks[idx]?.title }}</span>
            </button>
            <button v-if="hasMoreChapters" type="button" class="novel-more-btn" @click="catalogLimit += 120">
              加载更多（剩余 {{ filteredChapterIndexes.length - visibleChapterIndexes.length }} 章）
            </button>
          </div>
        </template>

        <template v-else>
          <div class="novel-catalog-list">
            <div v-if="activeBookmarks.length === 0" class="novel-drawer-empty">
              还没有书签<br />
              <span>阅读时点击顶部书签图标即可记录当前位置</span>
            </div>
            <div v-for="mark in activeBookmarks" :key="mark.id" class="novel-bookmark-row">
              <button type="button" class="novel-bookmark-main" @click="jumpBookmark(mark)">
                <span class="novel-bookmark-label">{{ mark.label || `第 ${mark.chapterIndex + 1} 章` }}</span>
                <span class="novel-bookmark-sub">
                  全书 {{ formatPercent(mark.percent) }} · {{ formatReadTime(mark.createdAt) }}
                </span>
              </button>
              <button type="button" class="icon-btn novel-icon-sm" title="删除书签" aria-label="删除书签" @click="removeBookmark(mark.id)">
                <AppIcon name="trash" :size="12" />
              </button>
            </div>
          </div>
        </template>
      </div>

      <div
        ref="readerRef"
        class="novel-reader"
        tabindex="0"
        :style="readerStyle"
        aria-label="小说正文"
        @scroll="onReaderScroll"
        @keydown="onReaderKeydown"
      >
        <h3 class="novel-chapter-title">{{ chapterTitle }}</h3>
        <p v-for="(paragraph, index) in paragraphs" :key="index" class="novel-paragraph">{{ paragraph }}</p>
        <div v-if="chapterIndex >= marks.length - 1" class="novel-end">
          {{ marks.length === 1 ? '全文完' : '已到最后一章' }}
        </div>
      </div>

      <div class="novel-reader-foot">
        <button type="button" class="btn-base novel-nav-btn" :disabled="chapterIndex <= 0" @click="prevChapter">
          <AppIcon name="chevron-left" :size="14" />
          <span>上一章</span>
        </button>
        <button type="button" class="novel-foot-center" :title="`当前进度 ${currentPercentLabel}`" @click="toggleCatalog">
          {{ chapterIndex + 1 }} / {{ marks.length }} · 目录
        </button>
        <button type="button" class="btn-base novel-nav-btn" :disabled="chapterIndex >= marks.length - 1" @click="nextChapter">
          <span>下一章</span>
          <AppIcon name="chevron-right" :size="14" />
        </button>
      </div>
    </template>

    <div v-if="dragActive" class="novel-drop-overlay">
      <div class="novel-drop-card">
        <AppIcon name="folder-open" :size="24" />
        <p>松开鼠标导入电子书</p>
        <span>支持 TXT / EPUB / MOBI / AZW3 / PDF / FB2 / DOCX / HTML / RTF</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.novel-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--background);
  color: var(--foreground);
}

.novel-file-input {
  display: none;
}

.novel-loading {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
  font-size: 12px;
  color: var(--muted);
}

/* ---------- library ---------- */
.novel-library {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  gap: 10px;
}

.novel-library-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.novel-library-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--foreground);
}

.novel-library-sub {
  margin: 2px 0 0;
  font-size: 10.5px;
  color: var(--muted);
}

.novel-import-btn {
  flex-shrink: 0;
  padding: 0.36rem 0.6rem;
  font-size: 11.5px;
  border-radius: 8px;
}

.novel-library-empty {
  display: flex;
  flex: 1;
  min-height: 260px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 26px 14px;
  text-align: center;
}

.novel-empty-icon {
  display: flex;
  width: 52px;
  height: 52px;
  align-items: center;
  justify-content: center;
  border-radius: 15px;
  border: 1px solid var(--border);
  background: var(--panel);
  color: var(--muted);
  margin-bottom: 4px;
}

.novel-empty-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--foreground);
}

.novel-empty-hint {
  margin: 0;
  max-width: 250px;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--muted);
}

.novel-empty-import {
  margin-top: 8px;
  padding: 0.42rem 0.75rem;
  font-size: 12px;
}

.novel-drop-hint {
  margin: 4px 0 0;
  font-size: 10.5px;
  color: var(--muted);
}

.novel-shelf {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.novel-book-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel);
  overflow: hidden;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.novel-book-card:hover {
  border-color: var(--primary);
  box-shadow: 0 3px 10px var(--primary-softer);
}

.novel-book-confirm {
  border-color: #f43f5e;
}

.novel-book-open {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  width: 100%;
  padding: 10px 10px 8px;
  text-align: left;
  color: var(--foreground);
}

.novel-book-cover {
  display: inline-flex;
  width: 34px;
  height: 42px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  background: var(--primary-soft);
  color: var(--primary);
}

.novel-book-info {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: 3px;
}

.novel-book-name {
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.novel-book-format {
  display: inline-block;
  margin-right: 4px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 9px;
  font-weight: 600;
  line-height: 1.55;
  vertical-align: 1px;
}

.novel-book-author,
.novel-book-time {
  font-size: 10.5px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.novel-book-progress-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 1px 0;
}

.novel-book-progress-track {
  flex: 1;
  height: 3px;
  border-radius: 999px;
  background: var(--border);
  overflow: hidden;
}

.novel-book-progress-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--primary);
}

.novel-book-progress-text {
  flex-shrink: 0;
  font-size: 10px;
  color: var(--primary);
  font-variant-numeric: tabular-nums;
}

.novel-book-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  padding: 0 8px 8px;
}

.novel-btn-sm {
  padding: 0.3rem 0.55rem;
  font-size: 11px;
  border-radius: 7px;
}

.novel-danger-btn {
  border-color: #f43f5e;
  background: rgba(244, 63, 94, 0.12);
  color: #e11d48;
}

.novel-icon-sm {
  width: 24px;
  height: 24px;
  border-radius: 6px;
}

.novel-library-foot {
  margin: 2px 0 0;
  padding-top: 8px;
  border-top: 1px solid var(--border);
  text-align: center;
  font-size: 10px;
  color: var(--muted);
}

/* ---------- reader chrome ---------- */
.novel-reader-head {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 8px 8px 6px;
  border-bottom: 1px solid var(--border);
  background: var(--panel);
  flex-shrink: 0;
}

.novel-head-btn {
  width: 27px;
  height: 27px;
  border-radius: 7px;
  flex-shrink: 0;
}

.novel-head-active {
  background: var(--primary-soft);
  color: var(--primary);
}

.novel-head-meta {
  flex: 1;
  min-width: 0;
  padding: 0 4px;
}

.novel-head-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.novel-head-sub {
  margin-top: 1px;
  font-size: 10px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.novel-progress-track {
  height: 2px;
  background: var(--panel);
  flex-shrink: 0;
}

.novel-progress-fill {
  height: 100%;
  background: var(--primary);
  transition: width 0.2s linear;
}

.novel-settings-panel {
  position: absolute;
  top: 44px;
  right: 8px;
  z-index: 9;
  width: min(252px, calc(100% - 20px));
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 11px 12px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: var(--background);
  color: var(--foreground);
  box-shadow: 0 14px 34px var(--shadow-color);
}

.novel-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.novel-setting-label {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--muted);
}

.novel-stepper {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.novel-stepper button {
  height: 22px;
  min-width: 28px;
  border-radius: 5px;
  font-size: 10.5px;
  color: var(--foreground);
}

.novel-stepper button:hover:not(:disabled) {
  background: var(--panel);
}

.novel-stepper button:disabled {
  opacity: 0.35;
}

.novel-stepper-value {
  min-width: 38px;
  text-align: center;
  font-size: 11px;
  color: var(--foreground);
  font-variant-numeric: tabular-nums;
}

.novel-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.novel-seg button {
  height: 22px;
  padding: 0 8px;
  border-radius: 5px;
  font-size: 10.5px;
  color: var(--muted);
}

.novel-seg button:hover {
  color: var(--foreground);
}

.novel-seg button.active {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.novel-theme-list {
  display: flex;
  align-items: center;
  gap: 4px;
}

.novel-theme-swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid var(--border);
  font-size: 9px;
  line-height: 1;
  transition: border-color 0.15s, transform 0.1s;
}

.novel-theme-swatch:hover {
  transform: translateY(-1px);
}

.novel-theme-swatch.active {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px var(--primary-ring);
}

.novel-swatch-auto {
  background: var(--background);
  color: var(--foreground);
}

.novel-swatch-paper {
  background: #fbf8ef;
  color: #3d3327;
}

.novel-swatch-sepia {
  background: #f3e7cf;
  color: #4a3820;
}

.novel-swatch-green {
  background: #e8f1e3;
  color: #243526;
}

.novel-swatch-night {
  background: #16171c;
  color: #c9cbd4;
}

/* ---------- catalog drawer ---------- */
.novel-drawer {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  flex-direction: column;
  background: var(--background);
  color: var(--foreground);
}

.novel-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 10px;
  border-bottom: 1px solid var(--border);
  background: var(--panel);
  flex-shrink: 0;
}

.novel-drawer-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
}

.novel-drawer-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 23px;
  padding: 0 11px;
  border-radius: 5px;
  font-size: 11.5px;
  color: var(--muted);
}

.novel-drawer-tabs button.active {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.novel-tab-count {
  font-size: 9.5px;
  opacity: 0.85;
}

.novel-catalog-search {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 9px 10px 6px;
  height: 29px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--panel);
  color: var(--muted);
  flex-shrink: 0;
}

.novel-catalog-search:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px var(--primary-ring);
}

.novel-catalog-search input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--foreground);
  font-size: 11.5px;
  font-family: inherit;
  outline: none;
}

.novel-catalog-search button {
  display: inline-flex;
  width: 16px;
  height: 16px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  color: var(--muted);
}

.novel-catalog-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 8px 14px;
}

.novel-catalog-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 7px;
  border-radius: 7px;
  text-align: left;
  color: var(--foreground);
  transition: background-color 0.15s;
}

.novel-catalog-item:hover {
  background: var(--panel);
}

.novel-catalog-item.active {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.novel-catalog-index {
  flex-shrink: 0;
  width: 24px;
  text-align: right;
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.novel-catalog-item.active .novel-catalog-index {
  color: var(--primary);
}

.novel-catalog-title {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  line-height: 1.45;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.novel-more-btn {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 6px;
  border-radius: 7px;
  border: 1px dashed var(--border);
  color: var(--muted);
  font-size: 11px;
}

.novel-more-btn:hover {
  color: var(--foreground);
  border-color: var(--muted);
}

.novel-drawer-empty {
  padding: 34px 16px;
  text-align: center;
  font-size: 12px;
  line-height: 1.7;
  color: var(--muted);
}

.novel-drawer-empty span {
  font-size: 11px;
}

.novel-bookmark-row {
  display: flex;
  align-items: center;
  gap: 4px;
  border-bottom: 1px solid var(--border);
  padding: 2px 0;
}

.novel-bookmark-main {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  padding: 7px 6px;
  text-align: left;
  color: var(--foreground);
}

.novel-bookmark-label {
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.novel-bookmark-sub {
  font-size: 10px;
  color: var(--muted);
}

/* ---------- reader body ---------- */
.novel-reader {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 22px 24px 34px;
  outline: none;
  -webkit-overflow-scrolling: touch;
}

.novel-reader:focus-visible {
  box-shadow: inset 0 0 0 1px var(--primary-ring);
}

.novel-chapter-title {
  margin: 0 0 18px;
  font-size: 1.22em;
  font-weight: 700;
  line-height: 1.5;
  text-align: center;
  color: var(--foreground);
}

.novel-paragraph {
  margin: 0 0 0.72em;
  text-indent: 2em;
  word-break: break-word;
  color: inherit;
}

.novel-end {
  margin-top: 28px;
  padding-top: 14px;
  border-top: 1px dashed var(--border);
  text-align: center;
  font-size: 0.82em;
  color: var(--muted);
  letter-spacing: 0.08em;
}

.novel-reader-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 7px 9px calc(7px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--border);
  background: var(--panel);
  flex-shrink: 0;
}

.novel-nav-btn {
  flex-shrink: 0;
  padding: 0.36rem 0.55rem;
  font-size: 11.5px;
  border-radius: 7px;
}

.novel-foot-center {
  flex: 1;
  min-width: 0;
  height: 28px;
  border-radius: 7px;
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.novel-foot-center:hover {
  background: var(--background);
  color: var(--foreground);
}

/* ---------- reader themes ---------- */
.novel-font-sans .novel-reader {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}

.novel-font-serif .novel-reader {
  font-family: "Songti SC", "SimSun", "Noto Serif CJK SC", serif;
}

.novel-font-kai .novel-reader {
  font-family: "Kaiti SC", "KaiTi", "STKaiti", serif;
}

.novel-theme-paper {
  --background: #fbf8ef;
  --foreground: #3d3327;
  --panel: #f4eee0;
  --border: #e6dcc8;
  --muted: #8b7d68;
  --primary: #9a6a2f;
  --primary-soft: rgba(154, 106, 47, 0.14);
  --primary-softer: rgba(154, 106, 47, 0.08);
  --primary-ring: rgba(154, 106, 47, 0.26);
  --shadow-color: rgba(74, 56, 32, 0.18);
}

.novel-theme-sepia {
  --background: #f3e7cf;
  --foreground: #4a3820;
  --panel: #ecdfc2;
  --border: #d9c7a3;
  --muted: #8b7656;
  --primary: #99622d;
  --primary-soft: rgba(153, 98, 45, 0.15);
  --primary-softer: rgba(153, 98, 45, 0.08);
  --primary-ring: rgba(153, 98, 45, 0.26);
  --shadow-color: rgba(74, 56, 32, 0.2);
}

.novel-theme-green {
  --background: #e8f1e3;
  --foreground: #243526;
  --panel: #dfead9;
  --border: #c9dcbf;
  --muted: #65796a;
  --primary: #2f7d4f;
  --primary-soft: rgba(47, 125, 79, 0.14);
  --primary-softer: rgba(47, 125, 79, 0.08);
  --primary-ring: rgba(47, 125, 79, 0.26);
  --shadow-color: rgba(36, 53, 38, 0.18);
}

.novel-theme-night {
  --background: #16171c;
  --foreground: #c9cbd4;
  --panel: #1e2027;
  --border: #2c2f3a;
  --muted: #8f93a3;
  --primary: #8b9cff;
  --primary-soft: rgba(139, 156, 255, 0.16);
  --primary-softer: rgba(139, 156, 255, 0.08);
  --primary-ring: rgba(139, 156, 255, 0.3);
  --shadow-color: rgba(0, 0, 0, 0.55);
}

/* ---------- drag overlay ---------- */
.novel-drop-overlay {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  background: rgba(17, 20, 32, 0.55);
  backdrop-filter: blur(4px);
}

.novel-drop-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 28px 14px;
  border: 1.5px dashed var(--primary);
  border-radius: 14px;
  background: var(--background);
  color: var(--primary);
  text-align: center;
}

.novel-drop-card p {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
}

.novel-drop-card span {
  font-size: 10.5px;
  color: var(--muted);
}

@media (max-width: 640px) {
  .novel-reader {
    padding: 18px 16px 26px;
  }
}
</style>
