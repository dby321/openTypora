# 参与贡献

欢迎提交 Issue、功能改进、文档修正与插件贡献。项目采用 **MIT** 开源协议。

- 问题反馈：https://github.com/dby321/openTypora/issues
- 插件贡献规范：仓库 `plugins/CONTRIBUTING.md` 与 [插件市场与右侧插件栏](Plugins.md)

## 开发环境准备

1. 安装 Node.js（推荐 20+）、pnpm、Rust stable 与平台构建依赖（见 [安装与平台](Installation.md)）。
2. 克隆并安装依赖：

~~~bash
git clone https://github.com/dby321/openTypora.git
cd openTypora
pnpm install
pnpm tauri dev
~~~

## 项目结构

~~~text
openTypora/
├── src/                         # Vue 3 桌面前端
│   ├── components/              # 编辑器、工具栏、侧栏、Mermaid、终端、AI 面板、插件栏等组件
│   │   └── mindmap/             # 思维导图编辑器、画布与属性面板
│   ├── composables/             # 可复用状态与逻辑（编辑器、保存、文件、终端、AI、插件、导出、云同步等）
│   ├── stores/                 # Pinia 状态（标签页、版本计数等）
│   ├── utils/                   # 纯函数工具（AI 环境变量、插件排序、终端编码、SVG 尺寸等）
│   ├── mindmap/                 # 思维导图数据模型、布局引擎、XMind 解析与 SVG/PNG 导出
│   └── App.vue                  # 主布局与全局快捷键分发
├── src-tauri/                   # Rust / Tauri 后端
│   └── src/
│       ├── lib.rs               # 命令注册、应用生命周期（退出清理 PTY 等）
│       ├── terminal.rs          # portable-pty 会话管理、读取线程、退出监听与中断序列
│       ├── ai.rs                # AI CLI 检测、连接测试、Claude/Codex 安全合并与临时 CODEX_HOME
│       ├── fs_util.rs           # 原子文件写入（临时文件 + rename）
│       └── ...                  # 文件、工作区、云同步、更新检查等模块
├── site/                        # 官网 Vue 3 SFC 多页源码（首页、插件市场、教程中心）
├── docs/                        # GitHub Pages 发布目录（构建产物 + plugins/registry.json + 静态图片）
├── wiki/                        # 仓库内文档（本目录），README 直接链接到这里
├── plugins/                     # 插件贡献指南与 Manifest 模板
├── tests/                       # esbuild + node:test 前端单元测试
└── scripts/                     # 测试运行、官网构建、插件校验、扩展打包脚本
~~~

## 提交前验证命令

每次修改代码后请根据改动范围运行对应检查，PR 前建议全部跑一遍：

~~~bash
# 1. 前端纯逻辑单元测试（使用 esbuild 打包 tests/*.test.ts 后由 node --test 执行，兼容 pnpm 下的 Node 20）
pnpm test:unit

# 2. Rust 后端单元测试（含原子写入、配置合并、PTY 创建与中断等测试）
cd src-tauri && cargo test --lib && cd ..

# 3. 桌面端前端类型检查与 Vite 构建
pnpm build

# 4. 插件注册表合法性校验
node scripts/validate-plugins.mjs

# 5. 官网类型检查与构建（输出到 docs/，自动保护 plugins/registry.json、截图与 .nojekyll 等文件）
pnpm build:site
~~~

### 官网与 Wiki 维护约定

- 官网源码在 `site/` 下修改，构建输出到 `docs/index.html`、`plugins.html`、`guides.html` 与 `docs/assets/site/`。请勿直接手改压缩后的 HTML 产物，也不要删除 `docs/plugins/registry.json` 或 `docs/assets/screenshot-*.jpg` 等受保护静态文件。
- 官网下拉组件统一使用自定义 Vue 组件 `site/components/AppSelect.vue`，不要新增原生 `<select>`。
- 首页顶部导航固定为「功能、语法演示、预览、插件市场、教程中心、分享、下载、快速开始」8 项，保持单行不换行；H1「所见即所得 Markdown 编辑器」固定文本不逐字打字、不引发布局抖动。
- 修改 README 的功能细节时，请同步更新 `wiki/` 下对应页面和 `site/data/guides.ts` 中的在线教程内容。

## 编辑器性能关键约定

为避免输入卡顿回归，修改编辑器相关代码时请遵守以下边界：

- Markdown 序列化在输入期间按 150ms 防抖提交到 Pinia `tab.content`，在切换标签、失焦、保存、关闭标签与页面卸载前通过 `flushEditorContent()` 同步冲刷。
- 未命名草稿持久化监听签名使用 `tab.version`（每次内容更新自增）而非 `content.length`，避免等长替换漏存草稿。
- 大纲与批注侧栏监听 `transaction` 时先检查 `transaction.docChanged`，避免纯光标移动触发全文档树扫描，同时保证 `setContent(..., { emitUpdate: false })` 加载文件时大纲也会刷新。

## 提交 Pull Request 流程

1. Fork 仓库并从 `main` 切出新分支（如 `feat/xxx`、`fix/xxx`）。
2. 保持改动聚焦单一问题，提交信息清晰描述动机与修改点。
3. 确保上述相关测试与构建全部通过，运行桌面端手动验证关键路径（保存、切换标签、终端中断、Mermaid 缩放等）。
4. 在 PR 描述中写明：解决了什么问题、方案要点、如何测试验证。文档类改动可直接修改 `wiki/*.md`、`README.md` 或 `site/`。
