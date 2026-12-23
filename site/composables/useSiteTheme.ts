import { ref } from 'vue'

type SiteTheme = 'dark' | 'light'
const STORAGE_KEY = 'opentypora-site-theme'

function currentInitial(): SiteTheme {
  const attr = document.documentElement.getAttribute('data-theme')
  return attr === 'light' ? 'light' : 'dark'
}

const theme = ref<SiteTheme>(currentInitial())
let initialized = false

export function useSiteTheme() {
  if (!initialized) {
    initialized = true
    theme.value = currentInitial()
  }
  function apply(next: SiteTheme) {
    theme.value = next
    document.documentElement.setAttribute('data-theme', next)
  }
  function toggle() {
    const next: SiteTheme = theme.value === 'dark' ? 'light' : 'dark'
    apply(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // ignore storage failures
    }
  }
  return { theme, toggle }
}
