<script setup lang="ts">
import { computed, ref } from 'vue'
import SiteIcon from './SiteIcon.vue'

const lines = [
  'git clone https://github.com/dby321/openTypora.git',
  'cd openTypora',
  'pnpm install',
  'pnpm tauri dev',
]
const cmdText = computed(() => lines.join('\n'))
const copied = ref(false)

async function copyCmd() {
  try {
    await navigator.clipboard.writeText(cmdText.value)
    copied.value = true
    window.setTimeout(() => { copied.value = false }, 1600)
  } catch { /* ignore */ }
}

const shortcuts = [
  { label: '打开文档', keys: ['Ctrl', 'O'] },
  { label: '保存 / 另存为', keys: ['Ctrl', 'S'] },
  { label: '切换源码模式', keys: ['Ctrl', '/'] },
  { label: '查找 / 替换', keys: ['Ctrl', 'F'] },
  { label: '命令面板', keys: ['Ctrl', 'Shift', 'P'] },
  { label: '显隐集成终端', keys: ['Ctrl', '反引号'] },
]
</script>

<template>
  <section id="start" class="section">
    <div class="container">
      <div class="section-head">
        <span class="eyebrow">QUICK START</span>
        <h2>快速开始</h2>
        <p>直接从安装包使用，或用 Node.js、pnpm 与 Rust 工具链从源码运行。</p>
      </div>
      <div class="start-grid">
        <div class="code-card">
          <div class="code-head">
            <span>终端 · 从源码运行</span>
            <button type="button" class="btn btn-secondary btn-sm" @click="copyCmd">
              <SiteIcon name="copy" :size="13" />
              <span>{{ copied ? '已复制' : '复制命令' }}</span>
            </button>
          </div>
          <pre class="cmd-pre"><code>{{ cmdText }}</code></pre>
        </div>
        <div class="shortcuts-card">
          <h3>常用快捷键</h3>
          <div v-for="s in shortcuts" :key="s.label" class="shortcut-row">
            <span>{{ s.label }}</span>
            <span><kbd v-for="k in s.keys" :key="k" class="kbd">{{ k }}</kbd></span>
          </div>
          <a class="shortcut-more" href="guides.html#themes">查看完整快捷键与使用教程 →</a>
        </div>
      </div>
    </div>
  </section>
</template>
