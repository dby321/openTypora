import { ref } from 'vue'

export interface ToastItem {
  id: number
  message: string
  kind: 'info' | 'success' | 'error'
}

export const toasts = ref<ToastItem[]>([])
let nextId = 1

export function showToast(message: string, kind: ToastItem['kind'] = 'info', duration = 3200) {
  const id = nextId++
  toasts.value.push({ id, message, kind })
  window.setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }, duration)
}
