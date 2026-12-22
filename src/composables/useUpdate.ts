import { ref } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { APP_VERSION } from '../constants'
import { settings } from './useSettings'

export interface UpdateAsset {
  name: string
  url: string
  size: number
}

export interface UpdateInfo {
  current: string
  latest: string
  hasUpdate: boolean
  name: string
  notes: string
  url: string
  publishedAt: string
  assets: UpdateAsset[]
}

const LAST_CHECK_KEY = 'opentypora-last-update-check'

export const updateDialogOpen = ref(false)
export const updateChecking = ref(false)
export const updateInfo = ref<UpdateInfo | null>(null)
export const updateError = ref('')

function errorMessage(err: unknown): string {
  if (typeof err === 'string') return err
  if (err instanceof Error) return err.message
  return String(err)
}

export async function checkForUpdate(
  options: { silent?: boolean; showDialog?: boolean } = {},
): Promise<UpdateInfo | null> {
  if (updateChecking.value) return null
  if (!isTauri()) {
    updateError.value = '更新检查仅在桌面端可用'
    if (!options.silent) updateDialogOpen.value = true
    return null
  }
  updateChecking.value = true
  updateError.value = ''
  try {
    const info = await invoke<UpdateInfo>('check_update', { currentVersion: APP_VERSION })
    updateInfo.value = info
    try {
      localStorage.setItem(LAST_CHECK_KEY, String(Date.now()))
    } catch {
      // 忽略持久化失败
    }
    if (options.showDialog !== false && (!options.silent || info.hasUpdate)) {
      updateDialogOpen.value = true
    }
    return info
  } catch (err) {
    updateError.value = errorMessage(err)
    if (!options.silent && options.showDialog !== false) updateDialogOpen.value = true
    return null
  } finally {
    updateChecking.value = false
  }
}

export function openUpdateDialog() {
  updateDialogOpen.value = true
  if (!updateInfo.value && !updateChecking.value) {
    void checkForUpdate({ showDialog: true })
  }
}

export function closeUpdateDialog() {
  updateDialogOpen.value = false
}

export function autoCheckUpdateOnStartup() {
  if (!settings.autoCheckUpdate) return
  try {
    const last = Number(localStorage.getItem(LAST_CHECK_KEY) ?? 0)
    if (Date.now() - last < 24 * 60 * 60 * 1000) return
  } catch {
    // 忽略
  }
  window.setTimeout(() => {
    void checkForUpdate({ silent: true })
  }, 2500)
}