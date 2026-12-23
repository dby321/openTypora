export interface DownloadAsset {
  name: string
  url: string
  formatLabel: string
  kind: 'nsis' | 'msi' | 'dmg' | 'appimage' | 'deb' | 'rpm'
}

export interface MatchedRelease {
  windows: DownloadAsset[]
  linux: DownloadAsset[]
  macos: DownloadAsset[]
}

export interface RawReleaseAsset {
  name: string
  browser_download_url: string
}

const META: Record<DownloadAsset['kind'], { formatLabel: string; group: keyof MatchedRelease; order: number }> = {
  nsis: { formatLabel: 'NSIS 安装器（推荐）', group: 'windows', order: 0 },
  msi: { formatLabel: 'MSI 安装包', group: 'windows', order: 1 },
  appimage: { formatLabel: '通用 AppImage', group: 'linux', order: 0 },
  deb: { formatLabel: 'Debian / Ubuntu (.deb)', group: 'linux', order: 1 },
  rpm: { formatLabel: 'Fedora / RHEL (.rpm)', group: 'linux', order: 2 },
  dmg: { formatLabel: 'Universal DMG（Intel / Apple Silicon）', group: 'macos', order: 0 },
}

function classify(name: string): DownloadAsset['kind'] | null {
  if (/x64-setup\.exe$/i.test(name)) return 'nsis'
  if (/\.msi$/i.test(name)) return 'msi'
  if (/\.dmg$/i.test(name)) return 'dmg'
  if (/\.AppImage$/i.test(name)) return 'appimage'
  if (/\.deb$/i.test(name)) return 'deb'
  if (/\.rpm$/i.test(name)) return 'rpm'
  return null
}

export function matchReleaseAssets(assets: RawReleaseAsset[], _tagName: string): MatchedRelease {
  const result: MatchedRelease = { windows: [], linux: [], macos: [] }
  for (const asset of Array.isArray(assets) ? assets : []) {
    if (!asset || typeof asset.name !== 'string' || typeof asset.browser_download_url !== 'string') continue
    if (!asset.browser_download_url.startsWith('https://')) continue
    const kind = classify(asset.name)
    if (!kind) continue
    const meta = META[kind]
    result[meta.group].push({ name: asset.name, url: asset.browser_download_url, formatLabel: meta.formatLabel, kind })
  }
  for (const key of ['windows', 'linux', 'macos'] as const) {
    result[key].sort((a, b) => META[a.kind].order - META[b.kind].order)
  }
  return result
}
