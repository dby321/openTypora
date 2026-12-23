<script setup lang="ts">
import SiteIcon from './SiteIcon.vue'
import { useReleaseState } from '../utils/releaseState'
const { version, assets, currentOs, releasePageUrl } = useReleaseState()

const platforms = [
  { os: 'windows' as const, name: 'Windows', desc: 'Windows 10 / 11 x64（自带或安装 WebView2）', icon: 'windows' },
  { os: 'linux' as const, name: 'Linux', desc: 'x86_64 架构，需要 WebKitGTK 4.1', icon: 'linux' },
  { os: 'macos' as const, name: 'macOS', desc: 'Universal（Intel 与 Apple Silicon）', icon: 'mac' },
]

function osIconSvg(kind: string): string {
  if (kind === 'windows') return '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M3 5.5 10.5 4.4v7.1H3V5.5ZM11.6 4.2 21 3v8.5h-9.4V4.2ZM3 12.5h7.5v7.1L3 18.5v-6ZM11.6 12.5H21V21l-9.4-1.3v-7.2Z"/></svg>'
  if (kind === 'mac') return '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M16.4 12.9c0-2.2 1.8-3.3 1.9-3.4-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.6.8-3.3.8-.7 0-1.7-.8-2.9-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.7-.4 6.8 1.1 9 .8 1.1 1.7 2.3 2.9 2.3 1.2 0 1.6-.8 3.1-.8 1.4 0 1.8.8 3.1.8 1.3 0 2.1-1.2 2.9-2.3.9-1.3 1.3-2.6 1.3-2.7-.1 0-3.2-1.2-3.2-3.4ZM14.3 5.8c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.8 1.4-.6.7-1.1 1.9-1 3 1 .1 2.1-.6 2.8-1.4Z"/></svg>'
  return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>'
}

function listFor(os: 'windows' | 'linux' | 'macos') {
  return assets.value[os]
}

function cardPrimaryHref(os: 'windows' | 'linux' | 'macos'): string {
  const list = listFor(os)
  if (!list.length) return releasePageUrl.value
  return (os === 'windows' ? list.find(a => a.kind === 'nsis') : list[0])?.url || releasePageUrl.value
}
</script>

<template>
  <section id="download" class="section">
    <div class="container">
      <div class="section-head">
        <span class="eyebrow">DOWNLOAD</span>
        <h2>下载 openTypora</h2>
        <p>当前已发布版本 {{ version }}，免费且 MIT 开源。以下按钮直接指向对应安装包文件。</p>
      </div>
      <div class="download-grid">
        <article v-for="p in platforms" :key="p.os" class="dl-card" :class="{ 'current-os': p.os === currentOs }">
          <div class="dl-head">
            <span class="os-badge" v-html="osIconSvg(p.icon)"></span>
            <span v-if="p.os === currentOs" class="os-pill">当前系统</span>
          </div>
          <h3>{{ p.name }}</h3>
          <p class="dl-desc">{{ p.desc }}</p>
          <div class="asset-list">
            <a v-for="a in listFor(p.os)" :key="a.name" :href="a.url" target="_blank" rel="noopener" class="asset-item" :title="'下载 ' + a.name">
              <code>{{ a.name }}</code>
              <span class="asset-meta"><span>{{ a.formatLabel }}</span><SiteIcon name="download" :size="13" /></span>
            </a>
          </div>
          <a :href="cardPrimaryHref(p.os)" target="_blank" rel="noopener" class="btn btn-primary btn-block" style="width:100%">下载 {{ p.name }} 版</a>
        </article>
      </div>
      <p class="download-note">
        安装包未做代码签名，首次运行若遇系统提示请选择「仍要运行」或在右键菜单选择「打开」。<br />
        若需要历史版本或全部构建产物，请前往
        <a :href="releasePageUrl" target="_blank" rel="noopener">GitHub Releases</a>
        查看。
      </p>
    </div>
  </section>
</template>