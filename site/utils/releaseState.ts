import { computed, ref } from 'vue'
import { matchReleaseAssets, type DownloadAsset, type MatchedRelease } from '../utils/release'

const REPO_RELEASES = 'https://github.com/dby321/openTypora/releases'
const FALLBACK_TAG = 'v0.10.0'
const fallbackRaw = [
  { name: 'openTypora_0.10.0_x64-setup.exe', browser_download_url: 'https://github.com/dby321/openTypora/releases/download/v0.10.0/openTypora_0.10.0_x64-setup.exe' },
  { name: 'openTypora_0.10.0_x64_en-US.msi', browser_download_url: 'https://github.com/dby321/openTypora/releases/download/v0.10.0/openTypora_0.10.0_x64_en-US.msi' },
  { name: 'openTypora_0.10.0_amd64.AppImage', browser_download_url: 'https://github.com/dby321/openTypora/releases/download/v0.10.0/openTypora_0.10.0_amd64.AppImage' },
  { name: 'openTypora_0.10.0_amd64.deb', browser_download_url: 'https://github.com/dby321/openTypora/releases/download/v0.10.0/openTypora_0.10.0_amd64.deb' },
  { name: 'openTypora-0.10.0-1.x86_64.rpm', browser_download_url: 'https://github.com/dby321/openTypora/releases/download/v0.10.0/openTypora-0.10.0-1.x86_64.rpm' },
  { name: 'openTypora_0.10.0_universal.dmg', browser_download_url: 'https://github.com/dby321/openTypora/releases/download/v0.10.0/openTypora_0.10.0_universal.dmg' },
]

const version = ref(FALLBACK_TAG)
const assets = ref<MatchedRelease>(matchReleaseAssets(fallbackRaw, FALLBACK_TAG))
const releasePageUrl = ref(REPO_RELEASES + '/latest')
let started = false

function detectOs(): 'windows' | 'linux' | 'macos' {
  const ua = navigator.userAgent || ''
  if (/Mac OS X|Macintosh/i.test(ua) && !/Windows/i.test(ua)) return 'macos'
  if (/Linux/i.test(ua)) return 'linux'
  return 'windows'
}
const currentOs = ref<'windows' | 'linux' | 'macos'>(detectOs())

export const PLATFORM_OS_LABEL: Record<string, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
}

export const primaryOsAsset = computed<DownloadAsset | null>(() => {
  const list = assets.value[currentOs.value]
  if (!list.length) return null
  const preferred = currentOs.value === 'windows'
    ? list.find(a => a.kind === 'nsis') || list[0]
    : list[0]
  return preferred
})

const primaryDownloadUrl = computed(() => primaryOsAsset.value?.url || releasePageUrl.value)
const primaryButtonText = computed(() => {
  const osLabel = PLATFORM_OS_LABEL[currentOs.value]
  return '下载 ' + osLabel + ' ' + version.value
})

async function loadLatestRelease() {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 6000)
  try {
    const res = await fetch('https://api.github.com/repos/dby321/openTypora/releases/latest', {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!res.ok) return
    const data = await res.json()
    if (!data || typeof data.tag_name !== 'string' || !Array.isArray(data.assets)) return
    const matched = matchReleaseAssets(data.assets, data.tag_name)
    version.value = data.tag_name
    if (typeof data.html_url === 'string' && data.html_url.startsWith('https://github.com/')) releasePageUrl.value = data.html_url
    // Only replace lists that actually matched assets; missing platform links fall back to Releases page
    const next: MatchedRelease = { windows: [], linux: [], macos: [] }
    for (const k of ['windows', 'linux', 'macos'] as const) {
      next[k] = matched[k].length > 0 ? matched[k] : assets.value[k]
    }
    // Ensure tag label never mismatches kept fallback links from a previous release:
    // if any platform kept older fallback list while version updated, link its fallback to Releases page instead.
    for (const k of ['windows', 'linux', 'macos'] as const) {
      if (matched[k].length === 0) {
        next[k] = assets.value[k].map(a => ({ ...a, url: releasePageUrl.value }))
      }
    }
    assets.value = next
  } catch {
    // Offline / rate-limit / timeout: keep verified static fallback links.
  } finally {
    window.clearTimeout(timer)
  }
}

export function useReleaseState() {
  if (!started) {
    started = true
    void loadLatestRelease()
  }
  return { version, assets, currentOs, releasePageUrl, primaryDownloadUrl, primaryButtonText }
}
