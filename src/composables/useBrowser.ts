import { invoke, isTauri } from '@tauri-apps/api/core'
import { showToast } from './useToast'

export function openExternalUrl(url: string) {
  if (!/^(https?:|mailto:)/i.test(url)) {
    showToast('不支持的链接地址', 'error')
    return
  }
  if (isTauri()) {
    invoke('open_external', { url }).catch((err) => {
      showToast(`打开链接失败：${typeof err === 'string' ? err : String(err)}`, 'error')
    })
  } else {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

export function revealInFolder(path: string) {
  if (!isTauri()) return
  invoke('reveal_in_folder', { path }).catch((err) => {
    showToast(`打开文件夹失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  })
}
