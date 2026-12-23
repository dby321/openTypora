<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useSiteTheme } from '../composables/useSiteTheme'
import SharePanel from './SharePanel.vue'
import SiteIcon from './SiteIcon.vue'

const props = defineProps<{ page: 'home' | 'plugins' | 'guides' }>()
const { theme, toggle } = useSiteTheme()
const iconSrc = './assets/icon.png'

interface NavItem {
  key: string
  label: string
  href?: string
  isShare?: boolean
}

const navItems: NavItem[] = [
  { key: 'features', label: '功能', href: 'index.html#features' },
  { key: 'demo', label: '语法演示', href: 'index.html#demo' },
  { key: 'preview', label: '预览', href: 'index.html#preview' },
  { key: 'plugins', label: '插件市场', href: 'plugins.html' },
  { key: 'guides', label: '教程中心', href: 'guides.html' },
  { key: 'share', label: '分享', isShare: true },
  { key: 'download', label: '下载', href: 'index.html#download' },
  { key: 'start', label: '快速开始', href: 'index.html#start' },
]

const headerRef = ref<HTMLElement | null>(null)
const shareOpen = ref(false)
const mobileOpen = ref(false)
const mobileShareOpen = ref(false)
const activeKey = ref('')

function isItemActive(item: NavItem): boolean {
  if (item.key === 'plugins') return props.page === 'plugins'
  if (item.key === 'guides') return props.page === 'guides'
  if (item.isShare) return shareOpen.value || mobileShareOpen.value
  return activeKey.value === item.key
}

function onNavClick(item: NavItem) {
  activeKey.value = item.key
  mobileOpen.value = false
}

function toggleShare() {
  shareOpen.value = !shareOpen.value
  mobileOpen.value = false
}

function openMobileShare() {
  mobileShareOpen.value = !mobileShareOpen.value
  mobileOpen.value = false
  shareOpen.value = false
}

function onDocPointer(e: Event) {
  const target = e.target as Node | null
  if (!target) return
  const headerEl = headerRef.value
  if (headerEl && headerEl.contains(target)) {
    // Click inside share popover or share button handled by components; close mobile menu if outside
    const popover = headerEl.querySelector('.share-popover')
    if (popover && popover.contains(target)) return
    return
  }
  shareOpen.value = false
  mobileOpen.value = false
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    shareOpen.value = false
    mobileOpen.value = false
    mobileShareOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointer, true)
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointer, true)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <header ref="headerRef" class="site-header">
    <div class="nav-inner">
      <a class="brand" href="index.html">
        <img :src="iconSrc" alt="openTypora 图标" width="32" height="32" />
        <span>openTypora</span>
      </a>

      <nav class="nav-links" aria-label="主导航">
        <template v-for="item in navItems" :key="item.key">
          <div v-if="item.isShare" class="nav-share-wrap">
            <button
              type="button"
              class="nav-share-btn"
              :class="{ active: isItemActive(item) }"
              aria-haspopup="dialog"
              :aria-expanded="shareOpen"
              aria-label="打开分享菜单"
              @click="toggleShare"
            >
              <span style="letter-spacing:0">{{ item.label }}</span>
              <SiteIcon name="chevron-down" :size="13" />
            </button>
            <div v-show="shareOpen" class="share-popover" role="dialog" aria-label="一键分享 openTypora">
              <SharePanel @close="shareOpen = false" />
            </div>
          </div>
          <a
            v-else
            :href="item.href"
            class="nav-link"
            :class="{ active: isItemActive(item) }"
            :aria-current="isItemActive(item) ? 'page' : undefined"
            @click="onNavClick(item)"
          >{{ item.label }}</a>
        </template>
      </nav>

      <div class="nav-actions">
        <a class="icon-btn" href="https://github.com/dby321/openTypora" target="_blank" rel="noopener" aria-label="GitHub 仓库" title="GitHub 仓库">
          <SiteIcon name="github" :size="19" />
        </a>
        <button type="button" class="icon-btn" :title="theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'" aria-label="切换明暗主题" @click="toggle">
          <SiteIcon :name="theme === 'dark' ? 'sun' : 'moon'" :size="18" />
        </button>
        <a class="btn btn-primary btn-sm" href="index.html#download">立即下载</a>
        <button
          type="button"
          class="icon-btn menu-toggle-btn"
          :aria-expanded="mobileOpen"
          aria-label="打开导航菜单"
          title="菜单"
          @click="mobileOpen = !mobileOpen; mobileShareOpen = false"
        >
          <SiteIcon name="menu" :size="20" />
        </button>
      </div>
    </div>

    <div v-if="mobileOpen" class="mobile-menu" aria-label="移动端导航">
      <template v-for="item in navItems" :key="'m-' + item.key">
        <button v-if="item.isShare" type="button" class="mobile-link" @click="openMobileShare">
          <span>分享（22+ 平台文案）</span>
          <SiteIcon name="share" :size="16" />
        </button>
        <a v-else :href="item.href" class="mobile-link" @click="onNavClick(item)">
          <span>{{ item.label }}</span>
          <SiteIcon name="arrow-right" :size="14" />
        </a>
      </template>
    </div>

    <template v-if="mobileShareOpen">
      <div class="m-share-backdrop" @click="mobileShareOpen = false"></div>
      <div class="m-share-popover" role="dialog" aria-label="分享 openTypora">
        <SharePanel show-close @close="mobileShareOpen = false" />
      </div>
    </template>
  </header>
</template>

<style scoped>
.menu-toggle-btn { display: none; }
.m-share-backdrop {
  position: fixed; inset: 0; z-index: 110; background: rgba(0, 0, 0, 0.5); backdrop-filter: blur(2px);
}
.m-share-popover {
  position: fixed; top: 74px; left: 12px; right: 12px; z-index: 135; max-height: calc(100vh - 90px);
  overflow-y: auto; background: var(--panel); border: 1px solid var(--border-strong);
  border-radius: 14px; box-shadow: var(--shadow-lg);
}
@media (max-width: 1050px) {
  .menu-toggle-btn { display: inline-flex; }
}
</style>