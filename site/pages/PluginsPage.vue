<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppShell from '../components/AppShell.vue'
import AppSelect, { type AppSelectOption } from '../components/AppSelect.vue'
import SiteIcon from '../components/SiteIcon.vue'

interface RegistryPlugin {
  id: string; name: string; version: string; author: string; category: string
  tags: string[]; icon: string; summary: string; description: string
  features: string[]; builtin: boolean; permissions: string[]; install: string
}

const plugins = ref<RegistryPlugin[]>([])
const loading = ref(true)
const loadError = ref('')
const query = ref('')
const selectedCategory = ref('全部')
const extIdeaZip = ref('')
const extBrowserZip = ref('')
const copiedManifest = ref(false)

const categories = computed(() => {
  const cats: string[] = []
  for (const p of plugins.value) if (!cats.includes(p.category)) cats.push(p.category)
  return cats
})
const categoryOptions = computed<AppSelectOption[]>(() => {
  const list: AppSelectOption[] = [{ value: '全部', label: '全部分类', badge: String(plugins.value.length) }]
  for (const c of categories.value) list.push({ value: c, label: c, badge: String(plugins.value.filter(p => p.category === c).length) })
  return list
})
const filteredPlugins = computed(() => {
  const q = query.value.trim().toLowerCase()
  return plugins.value.filter((p) => {
    if (selectedCategory.value !== '全部' && p.category !== selectedCategory.value) return false
    if (!q) return true
    const hay = [p.name, p.summary, p.description, p.category, p.author, ...(p.tags || [])].join(' ').toLowerCase()
    return q.split(/\s+/).every((term) => hay.includes(term))
  })
})
const manifestSample = JSON.stringify({ id: 'my-plugin', name: '示例插件', version: '1.0.0', author: 'Your Name', category: '效率', summary: '一句话说明插件用途', permissions: ['localStorage'] }, null, 2)

function iconName(icon: string): string {
  const map: Record<string, string> = { checklist: 'check', 'book-open': 'book', calendar: 'calendar', puzzle: 'puzzle' }
  return map[icon] || 'puzzle'
}
async function copyManifest() {
  try {
    await navigator.clipboard.writeText(manifestSample)
    copiedManifest.value = true
    window.setTimeout(() => { copiedManifest.value = false }, 1600)
  } catch { /* ignore */ }
}

onMounted(async () => {
  try {
    const res = await fetch('./plugins/registry.json')
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const data = await res.json()
    plugins.value = Array.isArray(data.plugins) ? data.plugins : []
  } catch (err) {
    loadError.value = '插件注册表加载失败（' + String(err) + '）。请通过 HTTP 服务访问或稍后重试。'
  } finally { loading.value = false }

  try {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 5000)
    const r = await fetch('https://api.github.com/repos/dby321/openTypora/releases/latest', { signal: controller.signal })
    window.clearTimeout(timer)
    if (r.ok) {
      const data = await r.json()
      const assets = Array.isArray(data.assets) ? data.assets : []
      for (const a of assets) {
        if (typeof a?.name !== 'string' || typeof a?.browser_download_url !== 'string' || !a.browser_download_url.startsWith('https://')) continue
        if (/^openTypora-idea-plugin-.*\.zip$/i.test(a.name)) extIdeaZip.value = a.browser_download_url
        if (/^openTypora-browser-extension-.*\.zip$/i.test(a.name)) extBrowserZip.value = a.browser_download_url
      }
    }
  } catch { /* Keep README links */ }
})
</script>

<template>
  <AppShell page="plugins">
    <section class="page-hero">
      <div class="container page-hero-grid">
        <div>
          <span class="eyebrow">PLUGIN MARKET</span>
          <h1>小插件，装进<span style="color:var(--primary)">右侧工作台</span></h1>
          <p class="lead">启用插件后会出现在软件右侧图标栏，支持拖动调整顺序并直接在右侧面板内使用——边写 Markdown 边管理待办、日历或阅读资料。</p>
          <div class="hero-actions" style="justify-content:flex-start;margin-top:22px">
            <a href="#plugins" class="btn btn-primary">浏览插件</a>
            <a href="#contribute" class="btn btn-secondary">贡献插件</a>
          </div>
        </div>
        <div class="code-card">
          <div class="code-head"><span class="mono">右侧插件栏工作流</span><span>v1.0</span></div>
          <pre class="cmd-pre"><code>1. 打开「插件市场」点击「安装并启用」
2. 插件图标出现在右侧活动栏
3. 拖动图标调整顺序，点击即用
4. 需要时收起面板，专注写作</code></pre>
        </div>
      </div>
    </section>

    <section id="plugins" class="section" style="padding-top:20px;padding-bottom:44px">
      <div class="container">
        <div class="market-bar">
          <label class="search-box">
            <SiteIcon name="search" :size="16" />
            <input v-model="query" type="text" placeholder="搜索插件名称、功能或标签…" aria-label="搜索插件" spellcheck="false" />
            <button v-if="query" type="button" class="icon-btn" style="width:24px;height:24px" aria-label="清空搜索" @click="query = ''">×</button>
          </label>
          <AppSelect v-model="selectedCategory" :options="categoryOptions" aria-label="按分类筛选插件" />
          <span class="market-count">{{ loading ? '加载中…' : '共 ' + filteredPlugins.length + ' 个插件' }}</span>
        </div>
        <div v-if="loadError" class="empty-box">{{ loadError }}</div>
        <div v-else class="mk-grid">
          <div v-if="!loading && filteredPlugins.length === 0" class="empty-box">没有找到匹配的插件，试试搜索「TODO」「小说」「日历」。</div>
          <article v-for="p in filteredPlugins" :key="p.id" class="mk-card">
            <div class="mk-head">
              <span class="mk-icon"><SiteIcon :name="iconName(p.icon)" :size="22" /></span>
              <div style="min-width:0;flex:1">
                <div class="mk-badges"><h3>{{ p.name }}</h3><span class="badge">v{{ p.version }}</span><span class="badge badge-official">{{ p.builtin ? '官方内置' : '社区' }}</span></div>
                <p class="mk-meta">{{ p.category }} · {{ p.author }}</p>
              </div>
            </div>
            <p class="mk-summary">{{ p.summary }}</p>
            <p class="mk-desc">{{ p.description }}</p>
            <ul class="mk-features"><li v-for="f in p.features" :key="f">{{ f }}</li></ul>
            <div class="mk-tags"><span v-for="t in p.tags" :key="t" class="mk-tag">#{{ t }}</span></div>
            <div class="mk-foot">
              <span>{{ p.install }}</span>
              <div class="perm-row"><span>权限：</span><code v-for="perm in p.permissions" :key="perm">{{ perm }}</code></div>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section id="extensions" class="section">
      <div class="container">
        <div class="section-head"><span class="eyebrow">EXTENSIONS</span><h2>IDEA 插件与浏览器扩展</h2><p>除了在桌面端使用，也可以在你熟悉的 IDE 或浏览器里打开 openTypora。</p></div>
        <div class="ext-grid">
          <article class="ext-card">
            <span class="eyebrow">INTELLIJ IDEA</span><h3>IntelliJ IDEA 插件</h3>
            <p>在项目树或编辑器右键菜单中一键「在 openTypora 中打开」当前 Markdown 文件。</p>
            <ul><li>通过 IDEA 的 Settings → Plugins → Install Plugin from Disk 安装插件包。</li><li>通过 Tools 菜单设置可执行文件路径，或配置环境变量 <code>OPENTYPORA_PATH</code>。</li></ul>
            <div class="ext-actions">
              <a v-if="extIdeaZip" :href="extIdeaZip" target="_blank" rel="noopener" class="btn btn-primary btn-sm">下载插件 ZIP</a>
              <a href="https://github.com/dby321/openTypora/blob/main/idea-plugin/README.md" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">安装与构建说明</a>
            </div>
          </article>
          <article class="ext-card">
            <span class="eyebrow">CHROME / EDGE</span><h3>浏览器扩展</h3>
            <p>在浏览器新标签页直接打开 Markdown 编辑器，支持即时渲染、Mermaid 与内置教程。</p>
            <ul><li>下载 ZIP 解压后，在 <code>chrome://extensions</code> 开启开发者模式并「加载已解压的扩展程序」。</li><li>点击图标或按 Ctrl+Shift+Y 打开；本地文件读写与终端属于桌面端能力。</li></ul>
            <div class="ext-actions">
              <a v-if="extBrowserZip" :href="extBrowserZip" target="_blank" rel="noopener" class="btn btn-primary btn-sm">下载扩展 ZIP</a>
              <a href="https://github.com/dby321/openTypora/blob/main/browser-extension/README.md" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">安装与构建说明</a>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section id="install" class="section" style="padding-top:20px">
      <div class="container">
        <div class="section-head"><span class="eyebrow">HOW IT WORKS</span><h2>在软件内安装与使用</h2></div>
        <div class="steps-grid">
          <article class="step-card"><span class="step-num">1</span><h3>打开插件市场</h3><p>点击工具栏拼图图标或命令面板「打开插件市场」，搜索或按分类筛选插件。</p></article>
          <article class="step-card"><span class="step-num">2</span><h3>启用并固定到右侧</h3><p>点击「安装并启用」后插件图标出现在右侧栏，拖动图标即可调整调用顺序。</p></article>
          <article class="step-card"><span class="step-num">3</span><h3>右侧内联使用</h3><p>点击图标在右侧面板直接使用插件，不遮挡编辑区；不需要时点收起按钮即可隐藏。</p></article>
        </div>
      </div>
    </section>

    <section id="contribute" class="section">
      <div class="container">
        <div class="section-head"><span class="eyebrow">CONTRIBUTE</span><h2>贡献插件：Pull Request + Manifest</h2><p>插件源码公开可审计，不运行未经审核的远程脚本。</p></div>
        <div class="contrib-grid">
          <div class="contrib-card">
            <h3>贡献流程</h3>
            <ol><li>Fork 仓库并新建分支。</li><li>在 <code>plugins/&lt;plugin-id&gt;/</code> 下添加插件源码与 README。</li><li>参考模板编写 <code>plugin.json</code>，把条目加入 <code>docs/plugins/registry.json</code>。</li><li>运行 <code>node scripts/validate-plugins.mjs</code> 校验注册表。</li><li>提交 Pull Request，说明功能、权限用途与测试方式。</li></ol>
            <div class="ext-actions">
              <a href="https://github.com/dby321/openTypora/blob/main/plugins/CONTRIBUTING.md" target="_blank" rel="noopener" class="btn btn-primary btn-sm">查看完整贡献指南</a>
              <a href="https://github.com/dby321/openTypora/blob/main/plugins/template/plugin.json" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Manifest 模板</a>
            </div>
          </div>
          <div class="code-card">
            <div class="code-head"><span class="mono">plugin.json 示例</span><button type="button" class="btn btn-secondary btn-sm" @click="copyManifest">{{ copiedManifest ? '已复制' : '复制 JSON' }}</button></div>
            <pre class="cmd-pre"><code>{{ manifestSample }}</code></pre>
          </div>
        </div>
      </div>
    </section>
  </AppShell>
</template>
