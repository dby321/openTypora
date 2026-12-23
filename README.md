# openTypora

[![Release](https://img.shields.io/github/v/release/dby321/openTypora?label=release)](https://github.com/dby321/openTypora/releases/latest)
[![Stars](https://img.shields.io/github/stars/dby321/openTypora?style=social)](https://github.com/dby321/openTypora/stargazers)
[![Forks](https://img.shields.io/github/forks/dby321/openTypora?style=social)](https://github.com/dby321/openTypora/forks)
[![Downloads](https://img.shields.io/github/downloads/dby321/openTypora/total)](https://github.com/dby321/openTypora/releases)
[![Release Build](https://img.shields.io/github/actions/workflow/status/dby321/openTypora/release.yml?label=release%20build)](https://github.com/dby321/openTypora/actions/workflows/release.yml)
[![Issues](https://img.shields.io/github/issues/dby321/openTypora)](https://github.com/dby321/openTypora/issues)
[![License: MIT](https://img.shields.io/github/license/dby321/openTypora)](LICENSE)
[![Wiki](https://img.shields.io/badge/wiki-docs-blue)](https://github.com/dby321/openTypora/wiki)

Typora 风格的所见即所得 Markdown 编辑器，内置 XMind 风格思维导图，基于 [Tauri 2](https://v2.tauri.app/) + Vue 3 + TipTap 构建。原生桌面应用，体积小、启动快，支持离线使用。

项目主页：**https://dby321.github.io/openTypora/** ｜ 更新日志：[CHANGELOG.md](CHANGELOG.md) ｜ 插件市场：[官网插件市场](https://dby321.github.io/openTypora/plugins.html) ｜ 使用文档：[项目 Wiki](https://github.com/dby321/openTypora/wiki)

## Star 趋势

<a href="https://star-history.com/#dby321/openTypora&Date" target="_blank" rel="noopener">
  <img src="https://api.star-history.com/svg?repos=dby321/openTypora&type=Date" alt="openTypora Star History" width="640" />
</a>

## 功能

### 写作与编辑

- 所见即所得 Markdown 即时渲染编辑，支持 `#` 标题、`**粗体**`、`- 列表`、`> 引用` 等快捷语法
- 支持 Markdown 表格与任务列表（待办复选框）；表格支持列宽拖拽、插入 / 删除行列、合并 / 拆分单元格与切换表头
- 数学公式：支持 `$...$` 行内公式与 `$$...$$` 公式块，使用 KaTeX 渲染，点击公式可直接编辑 LaTeX
- Mermaid 图表：```mermaid 代码块渲染为流程图 / 时序图等图表，支持查看源码并编辑；编辑时支持 Tab / Shift+Tab 缩进、Ctrl+Enter 完成、Esc 取消、点击编辑框外部自动保存，Ctrl+S 会先提交修改再保存文档；错误会显示具体行号与原因；多个图表会自动生成唯一 ID 并串行渲染
- 代码块语法高亮（highlight.js）、语言切换与一键复制代码
- 脚注：`[^1]` 引用与 `[^1]: 定义`，点击引用跳转到脚注定义
- 批注：选中文字后点击工具栏批注按钮（或按 `Ctrl+Alt+M` / 命令面板「添加批注…」）即可添加批注，支持多行内容；文档中以 `{>>批注内容<<}` 保存。批注在正文中显示为气泡徽标，点击可查看、编辑、删除；侧边栏「批注」面板集中列出当前文档全部批注并支持点击跳转。批注内容也可以通过相对路径引用独立文件，例如 `{>>@./notes/review.md<<}`，编辑批注时会同步保存到该文件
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
- 右键菜单：在编辑区右键打开上下文菜单，支持加粗、斜体、下划线、删除线、高亮、行内代码、上标、下标、无序 / 有序 / 任务列表、引用、代码块、添加批注、清除格式，以及剪切 / 复制 / 粘贴 / 全选
- 斜杠命令：在编辑区输入 `/` 弹出类似 Notion 的命令联想菜单，继续输入关键词筛选，支持 `↑` / `↓` 选择、`Enter` 或 `Tab` 确认、`Esc` 关闭；可快速插入正文、标题、列表、任务列表、引用、代码块、分割线、表格、图片、公式、Mermaid 图表、目录、脚注以及 XMind 导图嵌入 / 导图图片
- 内置教程：工具栏的教程按钮或命令面板可打开「使用教程」弹窗，包含 Markdown 入门与 Mermaid 图表入门两部分；支持**下拉搜索联想**（跨分页搜索并跳转高亮对应示例）、一键复制代码与将示例直接插入当前文档；Mermaid 教程提供 **17 种图表**（流程图、泳道图、时序图、类图、状态图、ER 图、Git 图、甘特图、时间线、饼图、象限图、桑基图、XY 图表、思维导图、看板等）的实时预览示例
- 代码块语言标签：代码块左上角始终显示当前语法名称（JavaScript、Python、纯文本等），编辑与语言切换后实时更新
- 插入超链接：点击工具栏链接按钮会打开与软件主题一致的「插入 / 编辑超链接」弹窗，支持链接文字、地址自动补全（https://、mailto:）、编辑与移除链接，不再使用浏览器原生 prompt

### 外观与专注

- 36 套主题配色（默认、GitHub、羊皮纸、北欧、日光、樱花、海洋、森林、德古拉、莫诺凯、东京夜、猫布奇诺、复古暖色、赛博朋克、蒸汽波、复古报纸等），每套均含浅色 / 深色版本，支持按名称搜索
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

### 思维导图（XMind 风格）

内置完整的思维导图编辑器，既可以新建 / 打开 `.xmind` 文件独立编辑，也可以把当前 Markdown 文档一键转换为思维导图，或把导图生成为 Markdown 文档继续写作。

**打开方式**

- 点击工具栏的思维导图图标，或按 `Ctrl+Shift+P` 打开命令面板搜索「思维导图」：
  - 「新建思维导图」：从空白导图或 9 个内置模板开始
  - 「打开 XMind 思维导图…」：打开本地 `.xmind` 文件
  - 「将当前文档转换为思维导图」：按 Markdown 标题与列表自动生成导图
- 在导图编辑器顶部工具栏可随时返回 Markdown 编辑器，导图内容会保留在当前会话中

**布局与主题**

- 7 种布局结构：思维导图（左右平衡）、逻辑图（向右 / 向左）、组织结构图、树状图、时间线、鱼骨图
- 36 套思维导图主题配色（经典、彩虹、商务、森林、海洋、日落、樱花、极简、琥珀、冰川、薄荷、薰衣草、莫兰迪、马卡龙、赛博朋克、蒸汽波、水墨、复古报纸等），支持按名称搜索、自定义画布背景、分支线条样式（实线 / 虚线 / 点线）与线宽
- 9 个内置模板：空白导图、项目计划、会议纪要、读书笔记、待办清单、SWOT 分析、组织架构、时间线、鱼骨图

**主题编辑**

- 双击主题或按 `F2` 编辑文字；`Tab` 添加子主题，`Enter` 添加同级主题，`Delete` / `Backspace` 删除主题
- 拖拽主题可调整顺序或改变父子层级；工具栏与快捷键支持上移 / 下移、升级 / 降级、折叠 / 展开
- 支持多选（`Ctrl` / `Shift` + 点击）批量修改样式与标记，支持撤销 / 重做、复制 / 剪切 / 粘贴、方向键导航
- 主题样式：形状（圆角、矩形、胶囊、椭圆、云朵、标注框、下划线、无边框）、填充 / 边框 / 文字 / 分支颜色、字号、粗体 / 斜体 / 下划线、对齐方式与主题宽度
- 标记与信息：优先级（1–9）、任务进度（0%–100%）、旗标、星标、表情、符号标记；支持标签、备注、超链接、图片（URL 或本地文件）与附件

**关系线、边界与摘要**

- 关系线：在「关系」面板选择起点与终点主题，生成带文字、颜色、线型与箭头的关联连线
- 边界：为选中主题及其子树添加带标题、颜色与线型的边界框
- 摘要：为同一父主题下的一个或多个主题添加摘要节点

**界面与辅助功能**

- 大纲与搜索侧边栏：搜索主题并高亮匹配项，点击大纲条目快速定位到画布对应主题
- 画布平移 / 缩放 / 适应窗口；多画布（Sheet）切换、复制、重命名与删除
- 专注模式（隐藏工具栏与侧栏）与演示模式（按主题顺序逐步演示，支持方向键翻页）

**文件与导出**

- 打开 / 保存 / 另存为标准 `.xmind` 文件，兼容现代 `content.json` 结构并支持读取旧版 `content.xml`
- 在 Markdown 中嵌入 XMind：在独立一行写 `![导图说明](./assets/plan.xmind)` 或 `@import "./assets/plan.xmind"`，即可通过相对路径引用 `.xmind` 文件并在编辑器中直接渲染思维导图预览；支持多画布切换、双击或点击「打开编辑」进入导图编辑器，保存后预览自动刷新，HTML / PDF 导出会把导图渲染为矢量图
- 一键插入 XMind 导图图片：点击工具栏的「XMind 导图图片」按钮或命令面板「一键插入 XMind 思维导图图片（PNG）…」，选择 `.xmind` 文件后自动渲染为 PNG 图片并插入当前文档（已保存文档存入 `assets` 目录）；「嵌入 XMind 思维导图文件（相对路径）」会复制 `.xmind` 到 `assets` 并插入相对路径引用
- 在导图编辑器顶部点击「插入文档」可将当前导图一键作为 PNG 图片插入当前 Markdown 文档；导出菜单还提供「插入到文档（PNG 图片）」与「插入为嵌入 XMind 文件」
- 导出为 SVG、PNG、PDF（系统打印）、Markdown 文件
- 「生成 Markdown 文档」可将当前导图转换为新的 Markdown 文档标签页；「将当前文档转换为思维导图」支持 Markdown 与导图双向工作流
- 思维导图快捷键：`Tab` 添加子主题、`Enter` 添加同级、`Shift+Tab` 升级、`F2` 编辑、`Space` 折叠 / 展开、方向键切换主题、`Ctrl+↑/↓` 上移 / 下移、`Ctrl+Z/Y` 撤销 / 重做、`Ctrl+C/X/V` 复制 / 剪切 / 粘贴、`Ctrl+S` 保存、`Ctrl+O` 打开、`Ctrl+F` 适应画布、`Ctrl+=/-/0` 缩放、`F11` 全屏

### 插件市场

- 内置应用内「插件市场」（工具栏拼图图标或命令面板打开），支持关键词搜索与分类下拉筛选、一键安装启用 / 停用 / 打开插件
- 官方内置插件：**TODO 清单**（待办管理、筛选、一键插入文档任务列表）、**看小说**（本地 TXT 自动识别章节、目录切换、字号调节、阅读进度记忆）、**日历**（月视图、按日期添加日程与圆点标记）；插件状态与数据保存在本机
- 官网插件市场页面：[plugins.html](https://dby321.github.io/openTypora/plugins.html)，读取 `docs/plugins/registry.json` 展示插件并支持搜索与分类下拉筛选
- 插件贡献方式：采用 **GitHub Pull Request + JSON Manifest 注册表**；在 `plugins/<id>/` 提交插件源码与说明，在 `docs/plugins/registry.json` 添加条目，运行 `node scripts/validate-plugins.mjs` 校验后提交 PR；详见 [plugins/CONTRIBUTING.md](plugins/CONTRIBUTING.md)

### AI 配置与内置终端

- 「设置 → AI 与终端」提供类似 CC Switch 的多配置管理：新建 / 删除 / 切换 Claude Code、Codex CLI 与 OpenAI 兼容配置（名称、Base URL、API Key、模型）
- 支持预览与复制 PowerShell / Bash 环境变量命令；可一键写入本机 CLI 配置：Claude 写入 `~/.claude/settings.json`、Codex 写入 `~/.codex/auth.json` 与 `config.toml`（写入前自动备份为 `.opentypora.bak`），OpenAI 兼容配置写入 `~/.opentypora/ai/openai.json`
- 内置终端（工具栏终端图标或命令面板打开）：在软件内执行 CLI 命令，自动注入当前生效 AI 配置的环境变量；支持选择工作目录、`cd` 切换目录、命令历史、快捷命令、复制输出与清屏（Ctrl+L）
- API Key 仅保存在本机设置中，请勿分享设置文件

### 云同步（WebDAV / 夸克网盘 / 百度网盘）

- 云同步默认关闭，需在「设置 → 云同步」中手动开启；关闭时状态栏显示「云同步已关闭」，不会执行任何同步
- 支持任意 WebDAV 服务（坚果云、Nextcloud、OwnCloud 等），将本地同步目录中的 Markdown、常见图片与 `.xmind` 文件同远程目录双向同步
- 支持夸克网盘与百度网盘：通过与官方桌面客户端的「本地同步目录」双向同步（选择官方客户端的同步文件夹后，客户端会自动将改动上传到网盘），支持设置网盘同步子目录
- 设置面板内提供连接测试、立即同步、自动同步间隔以及可选的删除操作同步
- 基于 SHA-256 与远端 ETag / 文件哈希的增量同步：仅传输变更文件；两端同时修改时保留一份「远程冲突」副本，不丢失任何内容
- 凭据与网盘目录仅保存在本机应用设置中

### 更新与平台

- 启动时或手动检查 GitHub Releases 更新（每天最多自动检查一次），展示版本、更新说明与安装包列表，可一键打开下载页
- 快捷键：`Ctrl+O` 打开、`Ctrl+S` 保存、`Ctrl+Shift+S` 另存为、`Ctrl+N` 新建、`Ctrl+Shift+N` 新建窗口、`Ctrl+W` 关闭标签页、`Ctrl+F` 查找、`Ctrl+H` 替换、`Ctrl+G` 跳转行、`Ctrl+Alt+M` 添加批注、`Ctrl+P` 快速打开、`Ctrl+Shift+P` 命令面板、`Ctrl+,` 设置、`F11` 全屏、`Ctrl+=` / `Ctrl+-` / `Ctrl+0` 缩放
- 跨平台：Windows、macOS（Intel & Apple Silicon）、Linux；窗口可缩放至 360px 宽的紧凑布局
- MIT 开源

## 下载

从 GitHub Releases 下载对应平台的安装包：

**https://github.com/dby321/openTypora/releases/latest**

- Windows：`.msi` 安装器、`.exe`（NSIS）
- macOS：Universal `.dmg`
- Linux：`.deb`、`.AppImage`

> 安装包未做代码签名，首次运行可能被系统提示，请选择「仍要打开」。

### IDEA 插件与浏览器扩展

- **IntelliJ IDEA 插件**：在 IDEA 的项目树 / 编辑器右键菜单与 Tools 菜单中添加「在 openTypora 中打开」和「设置 openTypora 路径…」，源码位于 `idea-plugin/`，Release 提供 `openTypora-idea-plugin-0.9.0.zip`（Settings → Plugins → Install Plugin from Disk 安装）
- **浏览器插件（Chrome / Edge，Manifest V3）**：点击工具栏图标或按 `Ctrl+Shift+Y` 在新标签页打开 openTypora Markdown 编辑器，支持 Mermaid、代码块语言标签、内置教程与插件市场；源码位于 `browser-extension/`，Release 提供 `openTypora-browser-extension-0.9.0.zip`，可通过开发者模式加载或解压后加载
- 打包脚本：`node scripts/build-idea-plugin.mjs`、`node scripts/build-browser-extension.mjs`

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
- `src/mindmap/`：思维导图数据模型、布局引擎、主题 / 标记 / 模板、XMind 文件解析与 SVG / PNG 导出
- `src/components/mindmap/`：思维导图编辑器、画布、属性面板与大纲组件
- `src-tauri/`：Rust 后端与命令（文件读写、二进制读写、工作区目录、附件保存、WebDAV / 夸克网盘 / 百度网盘同步、更新检查）
- `docs/`：项目展示网站（GitHub Pages），包含官网插件市场 `docs/plugins.html` 与插件注册表 `docs/plugins/registry.json`
- `plugins/`：插件贡献指南与 Manifest 模板；`scripts/validate-plugins.mjs` 用于校验插件注册表
- `.github/workflows/release.yml`：跨平台发布工作流

## License

MIT