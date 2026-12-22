import { computed, ref } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { settings } from './useSettings'
import { showToast } from './useToast'

export interface SyncSummary {
  uploaded: number
  downloaded: number
  deleted: number
  skipped: number
  conflicts: number
  conflictFiles: string[]
  errors: string[]
  message: string
  syncedAt: string
}

const RESULT_KEY = 'opentypora-sync-result'

function readStoredResult(): { summary: SyncSummary | null; error: string } {
  try {
    const raw = localStorage.getItem(RESULT_KEY)
    if (!raw) return { summary: null, error: '' }
    const parsed = JSON.parse(raw) as { summary?: SyncSummary | null; error?: string }
    return { summary: parsed.summary ?? null, error: parsed.error ?? '' }
  } catch {
    return { summary: null, error: '' }
  }
}

const stored = readStoredResult()

export const syncing = ref(false)
export const testing = ref(false)
export const testOk = ref('')
export const testError = ref('')
export const syncSummary = ref<SyncSummary | null>(stored.summary)
export const syncError = ref(stored.error)

function persistResult() {
  try {
    localStorage.setItem(
      RESULT_KEY,
      JSON.stringify({ summary: syncSummary.value, error: syncError.value }),
    )
  } catch {
    // 忽略持久化失败
  }
}

function errorMessage(err: unknown): string {
  if (typeof err === 'string') return err
  if (err instanceof Error) return err.message
  return String(err)
}

export const isSyncConfigured = computed(
  () => settings.sync.remoteUrl.trim() !== '' && settings.sync.localDir.trim() !== '',
)

export const syncStatusText = computed(() => {
  if (!isSyncConfigured.value) return '未配置同步'
  if (syncing.value) return '同步中…'
  if (syncError.value && !syncSummary.value) return '同步失败'
  if (!syncSummary.value) return '尚未同步'
  if (syncSummary.value.errors.length > 0) return '部分失败'
  return `已同步 ${syncSummary.value.syncedAt.split(' ').pop() ?? ''}`
})

export const syncStatusTitle = computed(() => {
  if (!isSyncConfigured.value) return '点击配置 WebDAV 云同步'
  if (syncing.value) return '正在同步…'
  if (syncError.value) return `同步失败：${syncError.value}`
  if (syncSummary.value) {
    const parts = [`${syncSummary.value.syncedAt} ${syncSummary.value.message}`]
    if (syncSummary.value.conflictFiles.length > 0) {
      parts.push('冲突副本：' + syncSummary.value.conflictFiles.join('、'))
    }
    if (syncSummary.value.errors.length > 0) {
      parts.push('错误：' + syncSummary.value.errors.join('；'))
    }
    return parts.join('\n')
  }
  return '点击立即同步'
})

export async function testConnection(): Promise<boolean> {
  if (!isTauri()) {
    testError.value = '连接测试仅在桌面端可用'
    testOk.value = ''
    return false
  }
  if (testing.value) return false
  testing.value = true
  testOk.value = ''
  testError.value = ''
  try {
    const message = await invoke<string>('webdav_test', {
      url: settings.sync.remoteUrl,
      username: settings.sync.username,
      password: settings.sync.password,
    })
    testOk.value = message
    showToast(message, 'success')
    return true
  } catch (err) {
    testError.value = errorMessage(err)
    showToast(testError.value, 'error')
    return false
  } finally {
    testing.value = false
  }
}

export async function runSync(options: { silent?: boolean } = {}): Promise<SyncSummary | null> {
  if (syncing.value) return null
  if (!isTauri()) {
    if (!options.silent) showToast('云同步仅在桌面端可用', 'error')
    return null
  }
  if (!isSyncConfigured.value) {
    if (!options.silent) showToast('请先在设置中填写 WebDAV 地址并选择本地同步目录', 'error')
    return null
  }
  syncing.value = true
  syncError.value = ''
  try {
    const result = await invoke<SyncSummary>('webdav_sync', {
      config: {
        localDir: settings.sync.localDir,
        remoteUrl: settings.sync.remoteUrl,
        username: settings.sync.username,
        password: settings.sync.password,
        remoteDir: settings.sync.remoteDir,
        propagateDeletes: settings.sync.propagateDeletes,
      },
    })
    syncSummary.value = result
    persistResult()
    if (!options.silent || result.conflicts > 0 || result.errors.length > 0) {
      const kind = result.errors.length > 0 || result.conflicts > 0 ? 'error' : 'success'
      showToast(result.message, kind, 4200)
    }
    return result
  } catch (err) {
    syncError.value = errorMessage(err)
    if (!options.silent) showToast(`同步失败：${syncError.value}`, 'error', 4200)
    persistResult()
    return null
  } finally {
    syncing.value = false
  }
}

export function clearSyncResult() {
  syncSummary.value = null
  syncError.value = ''
  persistResult()
}
