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

export const syncProviderLabel = computed(() => {
  if (settings.sync.provider === 'quark') return '夸克网盘'
  if (settings.sync.provider === 'baidu') return '百度网盘'
  return 'WebDAV'
})

export const isSyncConfigured = computed(() => {
  if (settings.sync.localDir.trim() === '') return false
  if (settings.sync.provider === 'webdav') {
    return settings.sync.remoteUrl.trim() !== ''
  }
  return settings.sync.cloudDir.trim() !== ''
})

export const syncStatusText = computed(() => {
  if (!settings.sync.enabled) return '云同步已关闭'
  if (!isSyncConfigured.value) return '未配置同步'
  if (syncing.value) return '同步中…'
  if (syncError.value && !syncSummary.value) return '同步失败'
  if (!syncSummary.value) return '尚未同步'
  if (syncSummary.value.errors.length > 0) return '部分失败'
  return `已同步 ${syncSummary.value.syncedAt.split(' ').pop() ?? ''}`
})

export const syncStatusTitle = computed(() => {
  if (!settings.sync.enabled) return '云同步默认关闭，点击在设置中开启'
  if (!isSyncConfigured.value) return `点击配置 ${syncProviderLabel.value} 云同步`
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
  if (!settings.sync.enabled) {
    testOk.value = ''
    testError.value = '请先在设置中开启云同步'
    showToast(testError.value, 'info')
    return false
  }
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
    const message =
      settings.sync.provider === 'webdav'
        ? await invoke<string>('webdav_test', {
            url: settings.sync.remoteUrl,
            username: settings.sync.username,
            password: settings.sync.password,
          })
        : await invoke<string>('cloud_folder_test', {
            cloudDir: settings.sync.cloudDir,
            remoteDir: settings.sync.remoteDir,
            provider: settings.sync.provider,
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
  if (!settings.sync.enabled) {
    if (!options.silent) showToast('云同步已在设置中关闭，请先开启', 'info')
    return null
  }
  if (!isTauri()) {
    if (!options.silent) showToast('云同步仅在桌面端可用', 'error')
    return null
  }
  if (!isSyncConfigured.value) {
    if (!options.silent) {
      showToast(
        settings.sync.provider === 'webdav'
          ? '请先在设置中填写 WebDAV 地址并选择本地同步目录'
          : `请先在设置中选择${syncProviderLabel.value}同步目录与本地同步目录`,
        'error',
      )
    }
    return null
  }
  syncing.value = true
  syncError.value = ''
  try {
    const config =
      settings.sync.provider === 'webdav'
        ? {
            localDir: settings.sync.localDir,
            remoteUrl: settings.sync.remoteUrl,
            username: settings.sync.username,
            password: settings.sync.password,
            remoteDir: settings.sync.remoteDir,
            propagateDeletes: settings.sync.propagateDeletes,
          }
        : {
            localDir: settings.sync.localDir,
            cloudDir: settings.sync.cloudDir,
            provider: settings.sync.provider,
            remoteDir: settings.sync.remoteDir,
            propagateDeletes: settings.sync.propagateDeletes,
          }
    const result = await invoke<SyncSummary>(
      settings.sync.provider === 'webdav' ? 'webdav_sync' : 'cloud_folder_sync',
      { config },
    )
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
