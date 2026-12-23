<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  PLUGIN_REGISTRY,
  activePluginId,
  closePluginModal,
  disablePlugin,
  enablePlugin,
  isPluginEnabled,
  openPlugin,
  openPluginMarket,
  pluginModalOpen,
} from '../composables/usePlugins'
import { openExternalUrl } from '../composables/useBrowser'
import { PROJECT_URL } from '../constants'
import AppIcon from './AppIcon.vue'
import TodoPlugin from './plugins/TodoPlugin.vue'
import NovelPlugin from './plugins/NovelPlugin.vue'
import CalendarPlugin from './plugins/CalendarPlugin.vue'

const query = ref('')
const category = ref('全部')

watch(pluginModalOpen, (open) => {
  if (!open) return
  query.value = ''
  category.value = '全部'
})

const categories = computed(() => [
  '全部',
  ...Array.from(new Set(PLUGIN_REGISTRY.map((plugin) => plugin.category))),
])

const filteredPlugins = computed(() => {
  const q = query.value.trim().toLowerCase()
  return PLUGIN_REGISTRY.filter((plugin) => {
    if (category.value !== '全部' && plugin.category !== category.value) return false
    if (!q) return true
    const haystack = [
      plugin.name,
      plugin.description,
      plugin.category,
      plugin.author,
      ...plugin.tags,
    ]
      .join(' ')
      .toLowerCase()
    return q.split(/\s+/).every((term) => haystack.includes(term))
  })
})

const installedCount = computed(
  () => PLUGIN_REGISTRY.filter((plugin) => isPluginEnabled(plugin.id)).length,
)

const activePlugin = computed(
  () => PLUGIN_REGISTRY.find((plugin) => plugin.id === activePluginId.value) ?? null,
)

function backToMarket() {
  openPluginMarket()
}

function onOverlayClick() {
  closePluginModal()
}

function openOfficialMarket() {
  openExternalUrl(`${PROJECT_URL}plugins.html`)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && pluginModalOpen.value) {
    event.preventDefault()
    closePluginModal()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div v-if="pluginModalOpen" class="plugin-overlay" @click.self="onOverlayClick">
      <div class="plugin-modal" role="dialog" aria-modal="true">
        <header class="plugin-modal-head">
          <div class="flex min-w-0 items-center gap-2.5">
            <button
              v-if="activePlugin"
              type="button"
              class="icon-btn"
              title="返回插件市场"
              @click="backToMarket"
            >
              <AppIcon name="chevron-left" :size="16" />
            </button>
            <span class="plugin-head-icon">
              <AppIcon :name="activePlugin ? activePlugin.icon : 'puzzle'" :size="18" />
            </span>
            <div class="min-w-0">
              <h2 class="truncate text-sm font-semibold text-foreground">
                {{ activePlugin ? activePlugin.name : '插件市场' }}
              </h2>
              <p class="truncate text-[11px] text-muted">
                {{
                  activePlugin
                    ? `v${activePlugin.version} · ${activePlugin.author} · ${activePlugin.category}`
                    : `通过插件扩展 openTypora · 已安装 ${installedCount} / ${PLUGIN_REGISTRY.length}`
                }}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button
              v-if="!activePlugin"
              type="button"
              class="btn-base hidden sm:inline-flex"
              @click="openOfficialMarket"
            >
              <AppIcon name="external-link" :size="13" />
              <span>官网插件市场</span>
            </button>
            <button type="button" class="icon-btn" title="关闭 (Esc)" @click="closePluginModal">
              <AppIcon name="x" :size="16" />
            </button>
          </div>
        </header>

        <template v-if="activePlugin">
          <div class="min-h-0 flex-1 overflow-y-auto">
            <TodoPlugin v-if="activePlugin.id === 'todo'" />
            <NovelPlugin v-else-if="activePlugin.id === 'novel'" />
            <CalendarPlugin v-else-if="activePlugin.id === 'calendar'" />
          </div>
        </template>

        <template v-else>
          <div class="plugin-market-toolbar">
            <div class="plugin-market-search">
              <AppIcon name="search" :size="14" />
              <input
                v-model="query"
                type="text"
                placeholder="搜索插件名称、功能或标签…"
                aria-label="搜索插件"
                spellcheck="false"
              />
            </div>
            <select v-model="category" class="input-base plugin-category-select" aria-label="按分类筛选">
              <option v-for="item in categories" :key="item" :value="item">{{ item }}</option>
            </select>
          </div>
          <div class="plugin-market-body">
            <div v-if="filteredPlugins.length === 0" class="plugin-empty-state">
              没有找到匹配的插件，试试搜索「TODO」「小说」「日历」。
            </div>
            <div v-else class="plugin-grid">
              <article v-for="plugin in filteredPlugins" :key="plugin.id" class="plugin-card">
                <div class="plugin-card-head">
                  <span class="plugin-card-icon">
                    <AppIcon :name="plugin.icon" :size="20" />
                  </span>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                      <h3 class="truncate text-sm font-semibold text-foreground">{{ plugin.name }}</h3>
                      <span class="plugin-version">v{{ plugin.version }}</span>
                    </div>
                    <p class="mt-0.5 text-[11px] text-muted">{{ plugin.category }} · {{ plugin.author }}</p>
                  </div>
                  <span v-if="isPluginEnabled(plugin.id)" class="plugin-installed-badge">已安装</span>
                </div>
                <p class="plugin-card-desc">{{ plugin.description }}</p>
                <div class="plugin-tags">
                  <span v-for="tag in plugin.tags.slice(0, 4)" :key="tag" class="plugin-tag">#{{ tag }}</span>
                </div>
                <div class="plugin-card-actions">
                  <template v-if="isPluginEnabled(plugin.id)">
                    <button type="button" class="btn-base" @click="disablePlugin(plugin.id)">停用</button>
                    <button type="button" class="btn-base btn-primary" @click="openPlugin(plugin.id)">
                      <AppIcon name="plus" :size="13" />
                      <span>打开</span>
                    </button>
                  </template>
                  <template v-else>
                    <button type="button" class="btn-base btn-primary" @click="enablePlugin(plugin.id)">
                      <AppIcon name="plus" :size="13" />
                      <span>安装并启用</span>
                    </button>
                  </template>
                </div>
              </article>
            </div>
          </div>
          <footer class="plugin-market-foot">
            <span>插件贡献方式：通过 GitHub Pull Request 提交插件清单到 <code>docs/plugins/registry.json</code>，详见 <code>plugins/CONTRIBUTING.md</code></span>
            <span class="hidden sm:inline">Esc 关闭</span>
          </footer>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.plugin-overlay {
  position: fixed;
  inset: 0;
  z-index: 72;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 4vh 12px 12px;
  background: rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(6px);
  overflow-y: auto;
}
.plugin-modal {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 920px;
  max-height: 90vh;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--background);
  color: var(--foreground);
  box-shadow: 0 28px 80px var(--shadow-color), 0 2px 8px var(--shadow-color);
}
.plugin-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}
.plugin-head-icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: var(--primary-soft);
  color: var(--primary);
}
.plugin-market-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px 0;
}
.plugin-market-search {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--background);
  color: var(--muted);
}
.plugin-market-search:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-ring);
}
.plugin-market-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--foreground);
  font-size: 12.5px;
}
.plugin-category-select {
  width: 120px;
  height: 34px;
  padding: 0 8px;
  flex-shrink: 0;
}
.plugin-market-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px 16px;
}
.plugin-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(270px, 1fr));
  gap: 12px;
}
.plugin-card {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: var(--background);
  transition: border-color .15s, box-shadow .15s;
}
.plugin-card:hover {
  border-color: var(--primary);
  box-shadow: 0 6px 20px var(--shadow-color);
}
.plugin-card-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.plugin-card-icon {
  display: inline-flex;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: var(--primary-soft);
  color: var(--primary);
}
.plugin-version {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--border);
  font-size: 9.5px;
  color: var(--muted);
}
.plugin-installed-badge {
  flex-shrink: 0;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(34, 197, 94, 0.14);
  color: #15803d;
  font-size: 10px;
  font-weight: 600;
}
.dark .plugin-installed-badge { color: #4ade80; }
.plugin-card-desc {
  flex: 1;
  font-size: 12px;
  line-height: 1.65;
  color: var(--muted);
}
.plugin-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.plugin-tag {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--panel);
  font-size: 10px;
  color: var(--muted);
}
.plugin-card-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 7px;
  padding-top: 4px;
}
.plugin-empty-state {
  padding: 44px 12px;
  text-align: center;
  font-size: 12.5px;
  color: var(--muted);
}
.plugin-market-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 16px;
  border-top: 1px solid var(--border);
  background: var(--panel);
  font-size: 11px;
  color: var(--muted);
}
.plugin-market-foot code {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--background);
  border: 1px solid var(--border);
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10px;
}
</style>
