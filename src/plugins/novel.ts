import { cleanSingleLine, createId } from './todo'

export type NovelTheme = 'auto' | 'paper' | 'sepia' | 'green' | 'night'
export type NovelFontFamily = 'sans' | 'serif' | 'kai'

export interface NovelChapterMark {
  title: string
  start: number
  end: number
}

export interface NovelProgress {
  chapterIndex: number
  scrollRatio: number
  percent: number
}

export interface NovelBookmark {
  id: string
  chapterIndex: number
  scrollRatio: number
  percent: number
  label: string
  createdAt: number
}

export interface NovelBookMeta {
  id: string
  title: string
  author: string
  size: number
  format: string
  encoding: string
  chapterCount: number
  createdAt: number
  updatedAt: number
  lastReadAt: number
  progress: NovelProgress
  bookmarks: NovelBookmark[]
}

export interface NovelReaderSettings {
  fontSize: number
  fontFamily: NovelFontFamily
  lineHeight: number
  theme: NovelTheme
}

export interface DecodedNovel {
  text: string
  encoding: string
}

export const NOVEL_SETTINGS_KEY = 'opentypora-plugin-novel-settings-v1'
export const NOVEL_LEGACY_KEY = 'opentypora-plugin-novel-v1'
export const NOVEL_ACTIVE_BOOK_KEY = 'opentypora-plugin-novel-active-v1'
export const NOVEL_MAX_FILE_SIZE = 150 * 1024 * 1024
export const NOVEL_PLAIN_CHUNK_SIZE = 8000
export const NOVEL_PLAIN_CHUNK_THRESHOLD = 12000

export const DEFAULT_NOVEL_SETTINGS: NovelReaderSettings = {
  fontSize: 17,
  fontFamily: 'serif',
  lineHeight: 1.9,
  theme: 'auto',
}

export const NOVEL_FONT_FAMILIES: Array<{ id: NovelFontFamily; label: string }> = [
  { id: 'sans', label: '黑体' },
  { id: 'serif', label: '宋体' },
  { id: 'kai', label: '楷体' },
]

export const NOVEL_LINE_HEIGHTS: Array<{ value: number; label: string }> = [
  { value: 1.6, label: '紧凑' },
  { value: 1.9, label: '适中' },
  { value: 2.2, label: '宽松' },
]

export const NOVEL_THEMES: Array<{ id: NovelTheme; label: string }> = [
  { id: 'auto', label: '跟随' },
  { id: 'paper', label: '纸张' },
  { id: 'sepia', label: '护眼' },
  { id: 'green', label: '青绿' },
  { id: 'night', label: '夜间' },
]

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function normalizeReaderSettings(raw: unknown): NovelReaderSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_NOVEL_SETTINGS }
  const item = raw as Record<string, unknown>
  const fontSize = typeof item.fontSize === 'number' && Number.isFinite(item.fontSize)
    ? Math.round(clampNumber(item.fontSize, 12, 32))
    : DEFAULT_NOVEL_SETTINGS.fontSize
  const fontFamily: NovelFontFamily =
    item.fontFamily === 'sans' || item.fontFamily === 'serif' || item.fontFamily === 'kai'
      ? item.fontFamily
      : DEFAULT_NOVEL_SETTINGS.fontFamily
  const lineHeight = typeof item.lineHeight === 'number' && Number.isFinite(item.lineHeight)
    ? clampNumber(item.lineHeight, 1.4, 2.6)
    : DEFAULT_NOVEL_SETTINGS.lineHeight
  const theme: NovelTheme =
    item.theme === 'auto' || item.theme === 'paper' || item.theme === 'sepia' || item.theme === 'green' || item.theme === 'night'
      ? item.theme
      : DEFAULT_NOVEL_SETTINGS.theme
  return { fontSize, fontFamily, lineHeight, theme }
}

export function parseReaderSettings(raw: string | null): NovelReaderSettings {
  if (!raw) return { ...DEFAULT_NOVEL_SETTINGS }
  try {
    return normalizeReaderSettings(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_NOVEL_SETTINGS }
  }
}

export function serializeReaderSettings(settings: NovelReaderSettings): string {
  return JSON.stringify(settings)
}

const CHAPTER_NUM = '[零〇一二三四五六七八九十百千万两\\d]+'
const CHAPTER_TITLE = '[^。！？!?；;]{0,36}'
const CHAPTER_HEADING_RE = new RegExp(
  '^(?:正文\\s*)?(?:' +
    `第\\s*${CHAPTER_NUM}\\s*[章回卷部篇集](?:[\\s:：·、.．\\-—_]*${CHAPTER_TITLE})?` +
    '|(?:序章|楔子|引子|前言|尾声|终章|后记|番外)(?:[\\s:：·、.．\\-—_]+' + CHAPTER_TITLE + ')?' +
    '|(?:Chapter|CHAPTER|chapter)\\s+\\d{1,5}(?:[\\s:：·、.．\\-—_]+' + CHAPTER_TITLE + ')?' +
  ')$',
)

export function isChapterHeading(line: string): boolean {
  const trimmed = line.replace(/^\uFEFF/, '').replace(/\s+/g, ' ').trim()
  if (!trimmed || trimmed.length > 54) return false
  return CHAPTER_HEADING_RE.test(trimmed)
}

/**
 * Indexes chapter headings as byte-offset ranges into the original text so only the
 * current chapter needs to be sliced and rendered, even for multi-megabyte novels.
 */
export function parseChapterMarks(text: string): NovelChapterMark[] {
  const normalized = text.replace(/\r\n?/g, '\n')
  if (!normalized.trim()) return []
  const lines = normalized.split('\n')
  const headings: Array<{ title: string; lineStart: number; contentStart: number }> = []
  let offset = 0
  for (const line of lines) {
    const lineStart = offset
    const lineEnd = lineStart + line.length
    if (isChapterHeading(line)) {
      headings.push({
        title: cleanSingleLine(line.replace(/^\uFEFF/, '')),
        lineStart,
        contentStart: Math.min(normalized.length, lineEnd + 1),
      })
    }
    offset = lineEnd + 1
  }
  if (headings.length === 0) {
    return splitPlainTextChapters(normalized)
  }
  const marks: NovelChapterMark[] = []
  const preface = normalized.slice(0, headings[0].lineStart).trim()
  if (preface) {
    marks.push({ title: '序章', start: 0, end: headings[0].lineStart })
  }
  for (let i = 0; i < headings.length; i++) {
    const end = i + 1 < headings.length ? headings[i + 1].lineStart : normalized.length
    marks.push({
      title: headings[i].title,
      start: headings[i].contentStart,
      end,
    })
  }
  return marks
}

/** Keeps short headingless text as one chapter and paginates long PDF/HTML/TXT text at line boundaries. */
export function splitPlainTextChapters(text: string): NovelChapterMark[] {
  if (text.trim().length <= NOVEL_PLAIN_CHUNK_THRESHOLD) {
    return [{ title: '全文', start: 0, end: text.length }]
  }
  const marks: NovelChapterMark[] = []
  let start = 0
  let index = 1
  while (start < text.length) {
    let end = Math.min(text.length, start + NOVEL_PLAIN_CHUNK_SIZE)
    if (end < text.length) {
      const newline = text.lastIndexOf('\n', end)
      if (newline > start + NOVEL_PLAIN_CHUNK_SIZE / 3) end = newline + 1
    }
    marks.push({ title: `第 ${index} 节`, start, end })
    start = end
    index++
  }
  return marks
}

export function chapterContent(text: string, mark: NovelChapterMark | undefined): string {
  if (!mark) return ''
  return text.slice(mark.start, mark.end).trim()
}

export function chapterParagraphs(content: string): string[] {
  return content
    .split(/\n+/)
    .map((line) => line.replace(/\u3000/g, ' ').trim())
    .filter(Boolean)
}

export function normalizeProgress(raw: unknown, chapterCount: number): NovelProgress {
  const fallback: NovelProgress = { chapterIndex: 0, scrollRatio: 0, percent: 0 }
  if (!raw || typeof raw !== 'object') return fallback
  const item = raw as Record<string, unknown>
  const maxIndex = Math.max(0, chapterCount - 1)
  const chapterIndex = typeof item.chapterIndex === 'number' && Number.isFinite(item.chapterIndex)
    ? Math.round(clampNumber(item.chapterIndex, 0, maxIndex))
    : 0
  const scrollRatio = typeof item.scrollRatio === 'number' && Number.isFinite(item.scrollRatio)
    ? clampNumber(item.scrollRatio, 0, 1)
    : 0
  const percent = typeof item.percent === 'number' && Number.isFinite(item.percent)
    ? clampNumber(item.percent, 0, 100)
    : 0
  return { chapterIndex, scrollRatio, percent }
}

export function normalizeBookmark(raw: unknown, chapterCount: number, now = Date.now()): NovelBookmark | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const maxIndex = Math.max(0, chapterCount - 1)
  if (typeof item.chapterIndex === 'number' && item.chapterIndex < 0) return null
  const chapterIndex = typeof item.chapterIndex === 'number' && Number.isFinite(item.chapterIndex)
    ? Math.round(clampNumber(item.chapterIndex, 0, maxIndex))
    : -1
  if (chapterIndex < 0) return null
  const scrollRatio = typeof item.scrollRatio === 'number' && Number.isFinite(item.scrollRatio)
    ? clampNumber(item.scrollRatio, 0, 1)
    : 0
  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id : createId(),
    chapterIndex,
    scrollRatio,
    percent: typeof item.percent === 'number' && Number.isFinite(item.percent)
      ? clampNumber(item.percent, 0, 100)
      : 0,
    label: typeof item.label === 'string' ? item.label : '',
    createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) && item.createdAt > 0
      ? item.createdAt
      : now,
  }
}

export function normalizeBookMeta(raw: unknown, now = Date.now()): NovelBookMeta | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const id = typeof item.id === 'string' && item.id.trim() ? item.id : ''
  const title = typeof item.title === 'string' ? cleanSingleLine(item.title) : ''
  if (!id || !title) return null
  const chapterCount = typeof item.chapterCount === 'number' && Number.isFinite(item.chapterCount)
    ? Math.max(1, Math.round(item.chapterCount))
    : 1
  const bookmarks = Array.isArray(item.bookmarks)
    ? item.bookmarks
        .map((entry) => normalizeBookmark(entry, chapterCount, now))
        .filter((entry): entry is NovelBookmark => entry !== null)
    : []
  const createdAt = typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) && item.createdAt > 0
    ? item.createdAt
    : now
  const updatedAt = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) && item.updatedAt > 0
    ? item.updatedAt
    : createdAt
  const lastReadAt = typeof item.lastReadAt === 'number' && Number.isFinite(item.lastReadAt) && item.lastReadAt > 0
    ? item.lastReadAt
    : updatedAt
  return {
    id,
    title,
    author: typeof item.author === 'string' ? cleanSingleLine(item.author) : '',
    size: typeof item.size === 'number' && Number.isFinite(item.size) && item.size >= 0 ? item.size : 0,
    format: typeof item.format === 'string' && item.format.trim() ? item.format.trim().toUpperCase() : 'TXT',
    encoding: typeof item.encoding === 'string' ? item.encoding : 'UTF-8',
    chapterCount,
    createdAt,
    updatedAt,
    lastReadAt,
    progress: normalizeProgress(item.progress, chapterCount),
    bookmarks,
  }
}

export function progressPercent(
  marks: NovelChapterMark[],
  chapterIndex: number,
  scrollRatio: number,
  textLength: number,
): number {
  if (marks.length === 0 || textLength <= 0) return 0
  const index = Math.round(clampNumber(chapterIndex, 0, marks.length - 1))
  const ratio = clampNumber(scrollRatio, 0, 1)
  const mark = marks[index]
  const firstStart = marks[0].start
  const lastEnd = marks[marks.length - 1].end
  const span = Math.max(1, lastEnd - firstStart)
  const position = mark.start + (mark.end - mark.start) * ratio
  return Math.round(clampNumber(((position - firstStart) / span) * 100, 0, 100) * 10) / 10
}

export function formatPercent(percent: number): string {
  const clamped = clampNumber(percent, 0, 100)
  if (clamped > 0 && clamped < 0.1) return '<0.1%'
  return `${clamped.toFixed(clamped >= 99.95 ? 0 : 1)}%`
}

export function extractAuthor(text: string): string {
  const sample = text.slice(0, 6000)
  const match = /作\s*者\s*[:：]\s*([^\r\n]{1,40})/.exec(sample)
  if (!match) return ''
  const name = match[1]
    .split(/\s{2,}|\s+(?:状态|类别|分类|字数|更新|简介|来源|进度)/)[0]
    .replace(/^[《【\[(（]+|[》】\])）]+$/g, '')
    .trim()
  return name.length > 24 ? name.slice(0, 24) : name
}

export function deriveBookTitle(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName
  let name = base.replace(/\.txt$/i, '').trim()
  name = name.replace(/[（(【\[]?\s*作\s*者\s*[:：].*$/, '').trim()
  name = name.replace(/^《\s*|\s*》$/g, '').replace(/[《》]/g, '').trim()
  return name || '未命名小说'
}

export function extractAuthorFromFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName
  const match = /作\s*者\s*[:：]\s*([^（(【\[]+)/.exec(base)
  if (!match) return ''
  return match[1].replace(/\.txt$/i, '').replace(/^《\s*|\s*》$/g, '').trim().slice(0, 24)
}

export function searchChapterIndexes(marks: NovelChapterMark[], query: string): number[] {
  const q = query.trim().toLowerCase()
  const result: number[] = []
  for (let i = 0; i < marks.length; i++) {
    if (!q || marks[i].title.toLowerCase().includes(q)) result.push(i)
  }
  return result
}

function tryDecode(label: string, bytes: Uint8Array): string | null {
  try {
    return new TextDecoder(label, { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

function normalizeDecodedText(text: string): string {
  return text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/\u000C/g, '')
}

/**
 * Decodes local TXT files exported on Windows/macOS. UTF-8 (with or without BOM)
 * and UTF-16 BOM are detected first; Chinese GBK/GB18030 and Big5 files fall back
 * through strict decoders so mojibake is avoided for the common web-novel encodings.
 */
export function decodeNovelBuffer(input: ArrayBuffer | Uint8Array): DecodedNovel {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length === 0) return { text: '', encoding: 'UTF-8' }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: normalizeDecodedText(new TextDecoder('utf-8').decode(bytes.subarray(3))), encoding: 'UTF-8' }
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: normalizeDecodedText(new TextDecoder('utf-16le').decode(bytes.subarray(2))), encoding: 'UTF-16LE' }
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: normalizeDecodedText(new TextDecoder('utf-16be').decode(bytes.subarray(2))), encoding: 'UTF-16BE' }
  }
  const utf8 = tryDecode('utf-8', bytes)
  if (utf8 !== null) return { text: normalizeDecodedText(utf8), encoding: 'UTF-8' }
  const candidates: Array<{ label: string; name: string }> = [
    { label: 'gb18030', name: 'GB18030' },
    { label: 'big5', name: 'Big5' },
  ]
  let best: { text: string; encoding: string; score: number } | null = null
  for (const candidate of candidates) {
    const decoded = tryDecode(candidate.label, bytes)
    if (decoded === null) continue
    const normalized = normalizeDecodedText(decoded)
    const score = scoreDecodedText(normalized)
    if (!best || score > best.score) {
      best = { text: normalized, encoding: candidate.name, score }
    }
  }
  if (best) return { text: best.text, encoding: best.encoding }
  try {
    return { text: normalizeDecodedText(new TextDecoder('gb18030').decode(bytes)), encoding: 'GB18030' }
  } catch {
    return { text: normalizeDecodedText(new TextDecoder('utf-8').decode(bytes)), encoding: 'UTF-8' }
  }
}

const COMMON_CJK = new Set(
  '的一是了我不人在他有这上们来到时大地为子中你说生国年着就那和要她出也得里后自以会家可下而过天去能对小多然于心学么之都好看起发当没成只如事把还用第样道想作种开美总从无情己面最女但现前些所同日手又行意动方期它头经长儿回位分爱老因很给名法间斯知世什两次使身者被高已亲其进此话常与活正感见明问力理尔点文几定本公特做外孩相西果走将月十实向声车全信重三机工物气每并别真打太新比才便夫再书部水像眼等体却加电主界门利海受听表德少克代员许先口由死安写性马光白或住难望教命花结乐色章卷篇回節' +
  '這們來時為說國著裡後會學麼樣長經兒動愛給間見問點實機電書頭體馬寫樂結節',
)

function scoreDecodedText(text: string): number {
  let score = 0
  const sample = text.length > 4000 ? text.slice(0, 4000) : text
  for (const char of sample) {
    if (COMMON_CJK.has(char)) score += 2
    else if ('，。！？、；：“”‘’「」『』《》'.includes(char)) score += 1
    else if (char === '\uFFFD') score -= 20
  }
  return score
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatReadTime(timestamp: number, now = Date.now()): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '未阅读'
  const diff = now - timestamp
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
