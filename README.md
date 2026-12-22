# openTypora

Typora 风格的所见即所得 Markdown 编辑器，基于 [Tauri 2](https://v2.tauri.app/) + Vue 3 + TipTap 构建。原生桌面应用，体积小、启动快，支持离线使用。

项目主页：**https://dby321.github.io/openTypora/**

## 功能

### 写作与编辑

- 所见即所得 Markdown 即时渲染编辑，支持 `#` 标题、`**粗体**`、`- 列表`、`> 引用` 等快捷语法
- 支持 Markdown 表格与任务列表（待办复选框）；表格支持列宽拖拽、插入 / 删除行列、合并 / 拆分单元格与切换表头
- 数学公式：支持 `$...$` 行内公式与 `$$...$$` 公式块，使用 KaTeX 渲染，点击公式可直接编辑 LaTeX
- Mermaid 图表：```mermaid 代码块渲染为流程图 / 时序图等图表，支持查看源码并编辑
- 代码块语法高亮（highlight.js）、语言切换与一键复制代码
- 脚注：`[^1]` 引用与 `[^1]: 定义`，点击引用跳转到脚注定义
- 目录：输入 `[toc]` 或工具栏插入自动生成可点击的文档目录
- YAML Front Matter：文档开头 `---` 元数据块以独立面板编辑
- 行内格式：粗体、斜体、删除线、下划线、行内代码、`==高亮==`、上标 `^x^`、下标 `~x~`、链接
- 智能标点（弯引号 / 破折号 / 省略号）、括号与引号自动配对、Emoji 短代码（`:smile:`）可分别开关
- 多标签页编辑，支持未保存状态提示；关闭未保存标签页或退出应用时会二次确认
- 打开 / 保存 / 另存为本地 `.md` / `.markdown` / `.txt` 文件，支持一次选择多个文件打开
- 自动保存：按可配置间隔自动保存已命名文档；未命名草稿与上次会话自动保留，异常退出后可恢复
- 源码模式：`Ctrl+/` 或工具栏「源码」在所见即所得与 Markdown 源码之间切换，支持行号、自动换行、Tab / Shift+Tab 缩进与 `Ctrl+G` 跳转行
- 查找与替换：`Ctrl+F` 查找、`Ctrl+H` 查找替换，支持全部匹配高亮、区分大小写、全词匹配、正则表达式、上一个 / 下一个、替换当前与全部替换
- 快速打开与命令面板：`Ctrl+P` 快速切换标签页和最近文件，`Ctrl+Shift+P` 搜索并执行命令

### 外观与专注

- 6 套主题配色（默认、GitHub、羊皮纸、北欧、日光、樱花），每套均含浅色 / 深色版本
- 明暗模式：跟随系统、浅色、深色；支持字体大小（12–26px）与编辑区宽度（窄 / 适中 / 宽 / 铺满）调节
- 专注模式：突出当前段落、弱化其他内容
- 打字机模式：输入时保持光标在可视区域中央
- 浅色 / 深色原生窗口主题同步
- 自定义 CSS：可在设置中写入自定义样式并实时生效
- 只读模式、全屏模式（F11）、界面缩放（Ctrl+= / Ctrl+- / Ctrl+0）与多窗口（Ctrl+Shift+N）
- 响应式布局：窄窗口与移动端自适应，侧边栏变为抽屉导航、工具栏可横向滑动、设置面板全屏显示、查找条自动贴边

### 文档与图片

- 侧边栏「大纲」自动提取文档标题并支持点击跳转；「最近」持久化保存最近文件；「文件」可打开任意工作区文件夹，以文件树浏览、刷新并新建 Markdown 文档
- 插入图片：支持网络图片 URL 与本地图片文件；已保存的文档会把本地图片复制到同级 `assets` 目录，便于跨设备携带
- 粘贴与拖拽图片：可直接把剪贴板中的图片粘贴或拖拽到文档中（已保存文档自动存入 `assets` 目录）；双击图片打开缩放预览灯箱
- 导出：可导出为带样式 / 无样式 HTML、Word（`.docx`）、Markdown、纯文本，或通过系统打印导出 PDF；HTML 导出会渲染数学公式、Mermaid 图表、脚注与目录；PDF 支持纸张大小（A4 / A3 / A5 / Letter / Legal）、纵向 / 横向、页边距预设与自定义毫米值、打印背景色，并优化标题与代码块 / 表格的分页
- 复制：支持复制为 Markdown、HTML 或纯文本
- 底部状态栏：保存状态、可点击定位的当前路径、源码 / 专注 / 打字机 / 只读模式标记、云同步状态、阅读时长、词数 / 字符数统计、选区字数统计与源码行列号
- 链接 `Ctrl+点击` 在系统浏览器中打开

### 云同步（WebDAV）

- 支持任意 WebDAV 服务（坚果云、Nextcloud、OwnCloud 等），将本地同步目录中的 Markdown 与常见图片与远程目录双向同步
- 设置面板内提供连接测试、立即同步、自动同步间隔以及可选的删除操作同步
- 基于 SHA-256 与远端 ETag 的增量同步：仅传输变更文件；两端同时修改时保留一份「远程冲突」副本，不丢失任何内容
- WebDAV 凭据仅保存在本机应用设置中

### 更新与平台

- 启动时或手动检查 GitHub Releases 更新（每天最多自动检查一次），展示版本、更新说明与安装包列表，可一键打开下载页
- 快捷键：`Ctrl+O` 打开、`Ctrl+S` 保存、`Ctrl+Shift+S` 另存为、`Ctrl+N` 新建、`Ctrl+Shift+N` 新建窗口、`Ctrl+W` 关闭标签页、`Ctrl+F` 查找、`Ctrl+H` 替换、`Ctrl+G` 跳转行、`Ctrl+P` 快速打开、`Ctrl+Shift+P` 命令面板、`Ctrl+,` 设置、`F11` 全屏、`Ctrl+=` / `Ctrl+-` / `Ctrl+0` 缩放
- 跨平台：Windows、macOS（Intel & Apple Silicon）、Linux；窗口可缩放至 360px 宽的紧凑布局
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

- `src/`：Vue 3 前端（组件、composables、Pinia store、TipTap 扩展）
- `src-tauri/`：Rust 后端与命令（文件读写、工作区目录、附件保存、WebDAV 同步、更新检查）
- `docs/`：项目展示网站（GitHub Pages）
- `.github/workflows/release.yml`：跨平台发布工作流

## License

MIT