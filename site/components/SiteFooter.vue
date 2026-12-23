<script setup lang="ts">
const iconSrc = './assets/icon.png'
</script>

<template>
  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div class="footer-brand">
          <a class="brand" href="index.html">
            <img :src="iconSrc" alt="" width="32" height="32" />
            <span>openTypora</span>
          </a>
          <p>专注写作的开源 Markdown 工作台。即时渲染、XMind 思维导图、Mermaid 图表、右侧插件栏与集成终端。</p>
        </div>
        <div class="footer-col">
          <h4>产品</h4>
          <a href="index.html#features">核心功能</a>
          <a href="index.html#demo">语法演示</a>
          <a href="index.html#preview">界面预览</a>
          <a href="index.html#download">下载安装包</a>
        </div>
        <div class="footer-col">
          <h4>资源</h4>
          <a href="plugins.html">插件市场</a>
          <a href="guides.html">教程中心</a>
          <a href="index.html#start">从源码构建</a>
          <a href="https://github.com/dby321/openTypora/blob/main/CHANGELOG.md" target="_blank" rel="noopener">更新日志</a>
        </div>
        <div class="footer-col">
          <h4>项目</h4>
          <a href="https://github.com/dby321/openTypora" target="_blank" rel="noopener">GitHub 源码</a>
          <a href="https://github.com/dby321/openTypora/releases" target="_blank" rel="noopener">Releases</a>
          <a href="https://github.com/dby321/openTypora/tree/main/wiki" target="_blank" rel="noopener">详细文档</a>
          <a href="https://github.com/dby321/openTypora/blob/main/LICENSE" target="_blank" rel="noopener">MIT License</a>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© 2026 openTypora · 基于 Tauri 2、Vue 3 与 TipTap 构建 · MIT 开源</span>
        <span>本地优先 · 离线可用 · 跨平台桌面应用</span>
      </div>
    </div>
  </footer>
</template>