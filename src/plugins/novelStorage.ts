import {
  DEFAULT_NOVEL_SETTINGS,
  NOVEL_ACTIVE_BOOK_KEY,
  NOVEL_LEGACY_KEY,
  NOVEL_SETTINGS_KEY,
  extractAuthor,
  normalizeBookMeta,
  normalizeProgress,
  parseChapterMarks,
  parseReaderSettings,
  progressPercent,
  serializeReaderSettings,
  type NovelBookMeta,
  type NovelReaderSettings,
} from './novel'
import { createId } from './todo'

const DB_NAME = 'opentypora-novel'
const DB_VERSION = 1
const LIBRARY_STORE = 'library'
const CONTENT_STORE = 'contents'

interface NovelContentRecord {
  id: string
  text: string
}

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('当前环境不支持 IndexedDB'))
  }
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(LIBRARY_STORE)) {
          db.createObjectStore(LIBRARY_STORE, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(CONTENT_STORE)) {
          db.createObjectStore(CONTENT_STORE, { keyPath: 'id' })
        }
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          dbPromise = null
        }
        resolve(db)
      }
      request.onerror = () => reject(request.error ?? new Error('无法打开本地书架'))
      request.onblocked = () => reject(new Error('本地书架被其他窗口占用，请关闭后重试'))
    }).catch((error) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('本地书架读写失败'))
  })
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('本地书架事务失败'))
    tx.onabort = () => reject(tx.error ?? new Error('本地书架事务已中止'))
  })
}

export async function listNovelBooks(): Promise<NovelBookMeta[]> {
  const db = await openDb()
  const tx = db.transaction(LIBRARY_STORE, 'readonly')
  const rows = await requestToPromise(tx.objectStore(LIBRARY_STORE).getAll() as IDBRequest<NovelBookMeta[]>)
  const result: NovelBookMeta[] = []
  for (const row of rows) {
    const meta = normalizeBookMeta(row)
    if (meta) result.push(meta)
  }
  return result.sort((a, b) => b.lastReadAt - a.lastReadAt)
}

export async function readNovelContent(id: string): Promise<string | null> {
  const db = await openDb()
  const tx = db.transaction(CONTENT_STORE, 'readonly')
  const row = await requestToPromise(
    tx.objectStore(CONTENT_STORE).get(id) as IDBRequest<NovelContentRecord | undefined>,
  )
  return row && typeof row.text === 'string' ? row.text : null
}

export async function saveNovelBook(meta: NovelBookMeta, text: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction([LIBRARY_STORE, CONTENT_STORE], 'readwrite')
  tx.objectStore(LIBRARY_STORE).put(meta)
  tx.objectStore(CONTENT_STORE).put({ id: meta.id, text } satisfies NovelContentRecord)
  await transactionDone(tx)
}

export async function updateNovelMeta(meta: NovelBookMeta): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(LIBRARY_STORE, 'readwrite')
  tx.objectStore(LIBRARY_STORE).put(meta)
  await transactionDone(tx)
}

export async function deleteNovelBook(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction([LIBRARY_STORE, CONTENT_STORE], 'readwrite')
  tx.objectStore(LIBRARY_STORE).delete(id)
  tx.objectStore(CONTENT_STORE).delete(id)
  await transactionDone(tx)
}

export function loadNovelSettings(): NovelReaderSettings {
  try {
    return parseReaderSettings(localStorage.getItem(NOVEL_SETTINGS_KEY))
  } catch {
    return { ...DEFAULT_NOVEL_SETTINGS }
  }
}

export function saveNovelSettings(settings: NovelReaderSettings): void {
  try {
    localStorage.setItem(NOVEL_SETTINGS_KEY, serializeReaderSettings(settings))
  } catch {
    // Settings are best-effort; reading still works without persistence.
  }
}

export function loadActiveNovelId(): string {
  try {
    return localStorage.getItem(NOVEL_ACTIVE_BOOK_KEY) || ''
  } catch {
    return ''
  }
}

export function saveActiveNovelId(id: string): void {
  try {
    if (id) localStorage.setItem(NOVEL_ACTIVE_BOOK_KEY, id)
    else localStorage.removeItem(NOVEL_ACTIVE_BOOK_KEY)
  } catch {
    // ignore
  }
}

/** Migrates the old single-book localStorage payload into the IndexedDB library. */
export async function migrateLegacyNovel(): Promise<NovelBookMeta | null> {
  try {
    const raw = localStorage.getItem(NOVEL_LEGACY_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    const data = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    const text = typeof data.text === 'string' ? data.text : ''
    if (!text.trim()) {
      localStorage.removeItem(NOVEL_LEGACY_KEY)
      return null
    }
    const marks = parseChapterMarks(text)
    const now = Date.now()
    const storedIndex = typeof data.chapterIndex === 'number' && Number.isFinite(data.chapterIndex)
      ? data.chapterIndex
      : 0
    const progress = normalizeProgress({ chapterIndex: storedIndex, scrollRatio: 0 }, marks.length)
    const meta: NovelBookMeta = {
      id: createId(),
      title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : '我的小说',
      author: extractAuthor(text),
      size: new TextEncoder().encode(text).length,
      format: 'TXT',
      encoding: 'UTF-8',
      chapterCount: marks.length,
      createdAt: now,
      updatedAt: now,
      lastReadAt: now,
      progress: {
        ...progress,
        percent: progressPercent(marks, progress.chapterIndex, 0, text.length),
      },
      bookmarks: [],
    }
    await saveNovelBook(meta, text)
    localStorage.removeItem(NOVEL_LEGACY_KEY)
    return meta
  } catch {
    return null
  }
}
