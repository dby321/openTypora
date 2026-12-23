<script setup lang="ts">
import AppShell from '../components/AppShell.vue'
import SiteIcon from '../components/SiteIcon.vue'
import SyntaxDemo from '../components/SyntaxDemo.vue'
import ShowcaseWindow from '../components/ShowcaseWindow.vue'
import DownloadSection from '../components/DownloadSection.vue'
import QuickStart from '../components/QuickStart.vue'
import { useReleaseState } from '../utils/releaseState'

const { primaryDownloadUrl, primaryButtonText } = useReleaseState()

const features = [
  { icon: 'eye', title: '所见即所得与源码双模式', desc: '输入 Markdown 即时渲染，光标原位保留；Ctrl+/ 自由切换源码视图。', href: 'guides.html#writing' },
  { icon: 'mindmap', title: 'XMind 思维导图', desc: '原生读写 .xmind 文件、7 种布局结构，与 Markdown 互转并嵌入文档。', href: 'guides.html#mindmap' },
  { icon: 'diagram', title: 'Mermaid、公式与代码', desc: '17 种图类型与原生泳道图，弹窗实时预览，支持缩放与全屏放大查看。', href: 'guides.html#mermaid' },
  { icon: 'annotation', title: '批注、表格与长文工具', desc: '气泡批注与相对路径批注文件、可编辑表格、脚注、目录与查找替换。', href: 'guides.html#writing' },
  { icon: 'puzzle', title: '右侧可排序插件栏', desc: '启用插件固定在右侧图标栏，拖动调整顺序，右侧面板内直接用不遮挡写作。', href: 'plugins.html' },
  { icon: 'terminal', title: 'AI 配置与集成 PTY 终端', desc: 'Claude Code / Codex 多配置会话注入，PowerShell / bash 多标签交互终端。', href: 'guides.html#ai-terminal' },
]

const capLinks = [
  { label: '36 套主题与专注模式', href: 'guides.html#themes' },
  { label: 'WebDAV / 夸克 / 百度云同步', href: 'guides.html#sync' },
  { label: '导出 Word、HTML 与 PDF', href: 'guides.html#export-images' },
  { label: '大纲、查找与命令面板', href: 'guides.html#editing' },
]
</script>

<template>
  <AppShell page="home">
    <section class="hero">
      <div class="container">
        <span class="hero-eyebrow">TAURI 2 · VUE 3 · TIPTAP · MIT</span>
        <h1>所见即所得 <span class="accent">Markdown</span> 编辑器</h1>
        <p class="hero-lead">输入 Markdown 即刻呈现排版效果，光标保持在原位。原生轻量、启动迅速、离线可用，跨 Windows、macOS 与 Linux。</p>
        <div class="hero-actions">
          <a :href="primaryDownloadUrl" target="_blank" rel="noopener" class="btn btn-primary">
            <SiteIcon name="download" :size="17" />
            <span>{{ primaryButtonText }}</span>
          </a>
          <a href="https://github.com/dby321/openTypora" target="_blank" rel="noopener" class="btn btn-secondary">
            <SiteIcon name="github" :size="17" />
            <span>查看源码</span>
          </a>
        </div>
        <div class="hero-meta">MIT 开源  ·  Tauri 2 原生  ·  Vue 3 + TypeScript  ·  Windows / macOS / Linux</div>
      </div>
    </section>

    <section id="demo" class="section" style="padding-top:34px;padding-bottom:52px">
      <div class="container">
        <div class="section-head" style="margin-bottom:22px">
          <span class="eyebrow">LIVE TYPING</span>
          <h2>Markdown 语法演示</h2>
          <p>从下拉选择或点击常用语法，逐字观看输入与排版变化；也可以切到「自由编辑」自己写。</p>
        </div>
        <SyntaxDemo />
      </div>
    </section>

    <section id="features" class="section" style="background:transparent">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">FEATURES</span>
          <h2>为纯粹的写作与表达而设计</h2>
          <p>保留克制简洁的编辑体验，同时把导图、图表、扩展与工具链做扎实。</p>
        </div>
        <div class="feature-grid">
          <article v-for="f in features" :key="f.title" class="feature-card">
            <div class="f-icon"><SiteIcon :name="f.icon" :size="20" /></div>
            <h3>{{ f.title }}</h3>
            <p>{{ f.desc }}</p>
            <a :href="f.href" class="feature-link">了解详情 →</a>
          </article>
        </div>
        <div class="cap-row">
          <a v-for="c in capLinks" :key="c.label" :href="c.href" class="cap-pill">{{ c.label }}</a>
        </div>
      </div>
    </section>

    <section id="preview" class="section">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">PREVIEW</span>
          <h2>简洁、清晰的界面</h2>
          <p>浅色与深色主题、所见即所得与源码模式、XMind 思维导图，大图看清每个细节。</p>
        </div>
        <ShowcaseWindow />
      </div>
    </section>

    <DownloadSection />
    <QuickStart />
  </AppShell>
</template>
