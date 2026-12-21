import { ref } from 'vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { isTauri } from '@tauri-apps/api/core'

export type ThemeMode = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'opentypora-theme'

const theme = ref<ThemeMode>(readInitial())
const isDark = ref(false)
let initialized = false

function readInitial(): ThemeMode {
  const saved = localStorage.getItem(STORAGE_KEY)
  return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
}

function apply() {
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  const dark = theme.value === 'dark' || (theme.value === 'system' && systemDark)
  isDark.value = dark
  document.documentElement.classList.toggle('dark', dark)
  if (isTauri()) {
    getCurrentWindow()
      .setTheme(dark ? 'dark' : 'light')
      .catch(() => {})
  }
}

export { theme, isDark }

export function initTheme() {
  if (initialized) return
  initialized = true
  apply()
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (theme.value === 'system') apply()
  })
}

export function setTheme(mode: ThemeMode) {
  theme.value = mode
  localStorage.setItem(STORAGE_KEY, mode)
  apply()
}

export function toggleTheme() {
  setTheme(isDark.value ? 'light' : 'dark')
}
