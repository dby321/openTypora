# openTypora

Typora 风格的所见即所得 Markdown 编辑器，基于 [Tauri 2](https://v2.tauri.app/) + Vue 3 + TipTap 构建。原生桌面应用，体积小、启动快，支持离线使用。

项目主页：**https://dby321.github.io/openTypora/**

## 功能

- 所见即所得 Markdown 即时渲染编辑，支持 `#` 标题、`**粗体**`、`- 列表`、`> 引用` 等快捷语法
- 多标签页编辑，支持未保存状态提示；关闭未保存标签页或退出应用时会二次确认
- 打开 / 保存 / 另存为本地 `.md` / `.markdown` / `.txt` 文件
- 侧边栏「大纲」自动提取文档标题并支持点击跳转；「最近文件」持久化保存最近记录，可一键清空
- 快捷键：`Ctrl+O` 打开、`Ctrl+S` 保存、`Ctrl+Shift+S` 另存为、`Ctrl+N` 新建、`Ctrl+W` 关闭标签页
- 常用格式工具栏：粗体、斜体、删除线、行内代码、H1–H6 标题级别（下拉选择）、无序 / 有序列表、引用、代码块、链接、分割线
- 插入图片：支持网络图片 URL 与本地图片文件（图片随 Markdown 路径引用显示）
- 源码模式：`Ctrl+/` 或工具栏「源码」在所见即所得与 Markdown 源码之间切换
- 浅色 / 深色主题，跟随系统或手动切换
- 底部状态栏：保存状态、当前路径、词数 / 字符数统计
- 跨平台：Windows、macOS（Intel & Apple Silicon）、Linux
- MIT 开源

## 下载

从 GitHub Releases 下载对应平台的安装包：

**https://github.com/dby321/openTypora/releases/latest**

- Windows：`.msi` 安装器、`.exe`（NSIS）
- macOS：Universal `.dmg`
- Linux：`.deb`、`.AppImage`

> 安装包未做代码签名，首次运行可能被系统提示，请选择「仍要打开」。

## 从源码运行

需要 Node.js、pnpm、Rust 工具链；Windows 另需 WebView2 与 MSVC C++ 生成工具。

```bash
pnpm install
pnpm tauri dev
```

## 构建安装包

```bash
pnpm tauri build
```

产物位于 `src-tauri/target/release/bundle/`（`.msi` / `.exe` / `.dmg` / `.deb` / `.AppImage`）。

三平台自动构建与发布由 `.github/workflows/release.yml` 处理：推送 `v*` tag 时，GitHub Actions 矩阵构建三平台并发布到 Releases。

## 项目结构

- `src/`：Vue 3 前端（组件、composables、Pinia store）
- `src-tauri/`：Rust 后端与文件读写命令
- `docs/`：项目展示网站（GitHub Pages）
- `.github/workflows/release.yml`：跨平台发布工作流

## License

MIT
