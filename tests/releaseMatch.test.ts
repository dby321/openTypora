import test from 'node:test'
import assert from 'node:assert/strict'
import { matchReleaseAssets } from '../site/utils/release.ts'

const tag = 'v0.9.0'
const names = [
  'openTypora_0.9.0_x64-setup.exe',
  'openTypora_0.9.0_x64_en-US.msi',
  'openTypora_0.9.0_universal.dmg',
  'openTypora_0.9.0_universal.app.tar.gz',
  'openTypora_0.9.0_amd64.AppImage',
  'openTypora_0.9.0_amd64.deb',
  'openTypora-0.9.0-1.x86_64.rpm',
]
const assets = names.map(name => ({ name, browser_download_url: 'https://github.com/dby321/openTypora/releases/download/' + tag + '/' + name }))

test('matchReleaseAssets maps platform installers and ignores tarballs', () => {
  const m = matchReleaseAssets(assets, tag)
  assert.deepEqual(m.windows.map(a => a.kind), ['nsis', 'msi'])
  assert.deepEqual(m.macos.map(a => a.kind), ['dmg'])
  assert.deepEqual(m.linux.map(a => a.kind), ['appimage', 'deb', 'rpm'])
  assert.ok(m.windows[0].url.endsWith('openTypora_0.9.0_x64-setup.exe'))
})

test('matchReleaseAssets rejects non-https asset URLs and partial unknown versions', () => {
  const evil = [{ name: 'openTypora_1.0.0_x64-setup.exe', browser_download_url: 'javascript:alert(1)' }]
  assert.deepEqual(matchReleaseAssets(evil, 'v1.0.0').windows, [])
})