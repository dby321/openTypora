import { ref, watch } from 'vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { isTauri } from '@tauri-apps/api/core'
import { settings, type EditorWidth, type ThemeMode } from './useSettings'
import { THEMES, getTheme, type ThemeId } from '../themes'

export type { ThemeId, ThemeMode }

const WIDTH_MAP: Record<EditorWidth, string> = {
  narrow: '680px',
  medium: '768px',
  wide: '940px',
  full: '100%',
}

export const isDark = ref(false)
let initialized = false

function systemDark(): boolean {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

function apply() {
  const dark =
    settings.themeMode === 'dark' || (settings.themeMode === 'system' && systemDark())
  isDark.value = dark
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.dataset.theme = settings.themeId
  const palette = getTheme(settings.themeId)[dark ? 'dark' : 'light']
  root.style.setProperty('--background', palette.background)
  root.style.setProperty('--foreground', palette.foreground)
  root.style.setProperty('--panel', palette.panel)
  root.style.setProperty('--border', palette.border)
  root.style.setProperty('--muted', palette.muted)
  root.style.setProperty('--primary', palette.primary)
  root.style.setProperty('--selection', palette.selection)
  root.style.setProperty('--editor-font-size', `${settings.fontSize}px`)
  root.style.setProperty('--editor-max-width', WIDTH_MAP[settings.editorWidth] ?? WIDTH_MAP.medium)
  root.classList.toggle('focus-mode', settings.focusMode)
  root.classList.toggle('typewriter-mode', settings.typewriterMode)
  if (isTauri()) {
    const target = settings.themeMode === 'system' ? null : dark ? 'dark' : 'light'
    getCurrentWindow()
      .setTheme(target)
      .catch(() => {})
  }
}

export { THEMES }

export function initTheme() {
  if (initialized) return
  initialized = true
  apply()
  const media = window.matchMedia?.('(prefers-color-scheme: dark)')
  media?.addEventListener('change', () => {
    if (settings.themeMode === 'system') apply()
  })
  watch(
    () => [
      settings.themeId,
      settings.themeMode,
      settings.fontSize,
      settings.editorWidth,
      settings.focusMode,
      settings.typewriterMode,
    ],
    apply,
  )
}

export function setThemeMode(mode: ThemeMode) {
  settings.themeMode = mode
}

export function setThemeId(id: ThemeId) {
  settings.themeId = id
}

export function toggleTheme() {
  settings.themeMode = isDark.value ? 'light' : 'dark'
}

export function currentPalette() {
  return getTheme(settings.themeId)[isDark.value ? 'dark' : 'light']
}
