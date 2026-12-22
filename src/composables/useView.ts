import { ref } from 'vue'
import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { showToast } from './useToast'

export const isFullscreen = ref(false)
export const zoomLevel = ref(1)

export async function initViewState() {
  if (!isTauri()) return
  try {
    isFullscreen.value = await getCurrentWindow().isFullscreen()
  } catch {
    // ignore
  }
}

export async function toggleFullscreen() {
  if (isTauri()) {
    try {
      const win = getCurrentWindow()
      const next = !(await win.isFullscreen())
      await win.setFullscreen(next)
      isFullscreen.value = next
      showToast(next ? '已进入全屏模式' : '已退出全屏模式')
    } catch (err) {
      showToast(`切换全屏失败：${typeof err === 'string' ? err : String(err)}`, 'error')
    }
    return
  }
  if (document.fullscreenElement) {
    await document.exitFullscreen()
    isFullscreen.value = false
  } else {
    await document.documentElement.requestFullscreen()
    isFullscreen.value = true
  }
}

async function applyZoom() {
  if (isTauri()) {
    try {
      await getCurrentWebview().setZoom(zoomLevel.value)
    } catch (err) {
      showToast(`调整缩放失败：${typeof err === 'string' ? err : String(err)}`, 'error')
    }
  } else {
    document.documentElement.style.zoom = String(zoomLevel.value)
  }
}

export async function zoomIn() {
  zoomLevel.value = Math.min(2, Math.round((zoomLevel.value + 0.1) * 10) / 10)
  await applyZoom()
  showToast(`界面缩放：${Math.round(zoomLevel.value * 100)}%`)
}

export async function zoomOut() {
  zoomLevel.value = Math.max(0.5, Math.round((zoomLevel.value - 0.1) * 10) / 10)
  await applyZoom()
  showToast(`界面缩放：${Math.round(zoomLevel.value * 100)}%`)
}

export async function resetZoom() {
  zoomLevel.value = 1
  await applyZoom()
  showToast('界面缩放已重置为 100%')
}

export function openNewWindow() {
  if (!isTauri()) {
    window.open(window.location.href, '_blank', 'noopener,noreferrer')
    return
  }
  const label = `main-${Date.now()}`
  const win = new WebviewWindow(label, {
    url: '/',
    title: 'openTypora',
    width: 1200,
    height: 800,
    minWidth: 360,
    minHeight: 480,
  })
  win.once('tauri://error', (event) => {
    showToast(`新建窗口失败：${String(event.payload)}`, 'error')
  })
}
