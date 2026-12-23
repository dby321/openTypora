# openTypora

[![Release](https://img.shields.io/github/v/release/dby321/openTypora?label=release)](https://github.com/dby321/openTypora/releases/latest)
[![Release Build](https://img.shields.io/github/actions/workflow/status/dby321/openTypora/release.yml?label=build)](https://github.com/dby321/openTypora/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/github/license/dby321/openTypora)](LICENSE)

Typora 风格的所见即所得 Markdown 桌面编辑器，内置 XMind 思维导图、Mermaid 图表放大查看、真实 PTY 集成终端与右侧插件工作台。基于 **Tauri 2 + Rust + Vue 3 + TipTap** 构建，原生轻量、离线可用，支持 Windows、macOS 与 Linux。

![openTypora 深色主题界面](docs/assets/screenshot-dark.jpg)

- 官网首页：https://dby321.github.io/openTypora/
- 官网教程中心：https://dby321.github.io/openTypora/guides.html
- 官网插件市场：https://dby321.github.io/openTypora/plugins.html
- 下载最新版：https://github.com/dby321/openTypora/releases/latest ｜ 更新日志：[CHANGELOG.md](CHANGELOG.md)

## 核心能力

- **即时写作**：Typora 式所见即所得、`/` 斜杠命令、源码模式（`Ctrl+/`）、查找替换、表格行列编辑、KaTeX 公式、脚注、YAML Front Matter、`[toc]` 目录与文档批注。
- **Mermaid 与思维导图**：17 类图表教程，支持源码弹窗编辑与实时预览；图表支持滚轮缩放、拖拽平移与全屏放大查看；XMind 导图支持 7 种布局、36 套主题、双向转 Markdown 与嵌入预览。
- **外观与专注**：36 套明暗主题配色、自定义字体与宽度、专注模式、打字机模式、只读模式、自定义 CSS、界面缩放与多窗口。
- **文件与导出**：多标签、自动保存与草稿恢复、本地图片自动归入 `assets`、导出 HTML / Word / PDF / Markdown / 纯文本。
- **右侧插件栏**：内置 TODO 清单、看小说、日历插件；启用后固定在右侧图标栏，拖拽调整顺序、即点即用。
- **AI 与真实 PTY 终端**：Claude Code / Codex CLI 多配置管理，会话环境隔离注入与全局安全配置分离；VS Code 风格底部伪终端，支持多会话、真交互与快捷键。
- **云同步**：WebDAV（坚果云 / Nextcloud 等）、夸克网盘与百度网盘（官方客户端同步目录），SHA-256 增量同步与冲突副本保护，默认关闭。

## 文档导航（Wiki）

详细文档维护在仓库 [wiki/](wiki/Home.md) 目录，与官网[教程中心](https://dby321.github.io/openTypora/guides.html)同步更新。

| 主题 | 文档 |
| --- | --- |
| 安装与平台、IDEA / 浏览器扩展 | [安装与平台](wiki/Installation.md) |
| Markdown 语法、表格、批注与高效编辑 | [Markdown 使用指南](wiki/Markdown-Guide.md) |
| Mermaid 语法、源码编辑与放大查看 | [Mermaid 图表指南](wiki/Mermaid-Guide.md) |
| XMind 思维导图与 Markdown 互转 | [XMind 思维导图](wiki/XMind-MindMap.md) |
| 36 套主题、明暗模式、专注与自定义 CSS | [外观、主题与专注模式](wiki/Appearance-and-Themes.md) |
| 图片管理、HTML / Word / PDF 导出与复制 | [导出与图片管理](wiki/Export-and-Images.md) |
| 插件安装、右侧栏拖拽排序与插件贡献 | [插件市场与右侧插件栏](wiki/Plugins.md) |
| AI 配置隔离、CLI 写入与 PTY 终端 | [AI 配置与集成 PTY 终端](wiki/AI-Config-and-Terminal.md) |
| WebDAV、夸克网盘、百度网盘同步 | [云同步](wiki/Cloud-Sync.md) |
| 全局、编辑器、导图与终端快捷键 | [快捷键一览](wiki/Shortcuts.md) |
| 常见问题与排错 | [常见问题](wiki/FAQ.md) |
| 开发环境、目录结构与测试命令 | [参与贡献](wiki/Contributing.md) |

## 下载安装

前往 [GitHub Releases 最新正式版](https://github.com/dby321/openTypora/releases/latest) 下载：

- Windows：`.exe`（NSIS）或 `.msi` 安装器
- macOS：Universal `.dmg`（Intel 与 Apple Silicon 通用）
- Linux：`.deb` 或 `.AppImage`

> 安装包未做代码签名。Windows SmartScreen 或 macOS 首次打开提示时，请选择「仍要运行 / 仍要打开」。部分扩展附件（如 IDEA 插件 zip、浏览器扩展 zip）可能仅随特定版本发布，也可以按[安装文档](wiki/Installation.md)从源码自行打包。

## 快速开始（开发者）

环境要求：Node.js 18+（推荐 20+）、pnpm、Rust 稳定版工具链；Windows 另需 WebView2 与 MSVC C++ 生成工具，Linux 需 WebKitGTK 相关依赖。

~~~bash
pnpm install
pnpm tauri dev      # 启动桌面开发调试
pnpm build          # 类型检查并构建前端产物
pnpm test:unit      # 运行前端纯逻辑单元测试
pnpm build:site     # 构建 Vue 3 官网到 docs/（保留插件注册表与静态资源）
cd src-tauri && cargo test --lib   # 运行 Rust 后端单元测试
~~~

构建桌面安装包：`pnpm tauri build`，产物位于 `src-tauri/target/release/bundle/`。推送 `v*` 标签会触发 `.github/workflows/release.yml` 构建三平台安装包。

## 许可证

[MIT](LICENSE)
