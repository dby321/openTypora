# openTypora 桌面端卡顿/bug、AI 与 PTY 终端、右侧插件栏、README/Wiki 与官网整体优化设计

日期：2026-12-23

## 1. 意图与目标

本次合并执行六块用户明确要求的工作：

1. 修复软件使用中的卡顿，并修复源码中排查出的真实 bug。
2. 重做 AI 配置与内置终端：有程序员工作流思维，终端体验对齐 VS Code（真实交互式 shell、ANSI/全屏程序、Ctrl+C、多标签、底部面板）。
3. 启用的插件显示在软件右侧，支持拖拽调整顺序并方便调用；插件可直接在右侧面板内使用，不再只能弹模态框遮挡编辑器。
4. 精简 README，把细节迁移到仓库 `wiki/` 与官网教程中心，消除失效 Wiki 链接。
5. 官网按已选定的 **B 深色开发者科技风**重做（首页、插件市场、教程中心三页 Vue 应用）：主标题固定不改布局、分享做成右下角悬浮面板、首页不展示「Star 趋势与教程中心」区块、打字演示做得炫酷且面板高度固定、所有下拉菜单换成 Vue 自定义组件（`AppSelect.vue`）。
6. 全链路可测试、可回归：先写能复现 bug/竞态的失败测试，再改源码，最后跑 Rust 测试、Node 原生测试、`pnpm build`、真实浏览器/桌面 WebView2 验证。

补充非目标：不做独立的 `share.html` 页（分享统一为全站右下角悬浮组件）；不在首页保留任何 Star 趋势或教程中心推荐卡片区块。

非目标（Non-goals）：

- 不改动云同步协议本身（除必要的文件写入原子性复用外）。
- 不把项目迁移到 Nuxt/VitePress/React；官网改为 Vue 3 SFC 源码（`site/`）用仓库现有 Vite 多页构建到 `docs/`，提交构建产物，GitHub Pages（main `/docs`）直接静态发布、无需 CI 改动。
- 不擅自发布 GitHub Release（v0.9.0 目前仍是 draft），不擅自推送 GitHub Wiki 远端或推送 main。
- 不实现第三方远程 JS 代码插件运行时（现有官方内置插件机制与 Manifest 贡献流程保持不变）。

反目标（Anti-goals）：

- 为追求性能把输入延迟做成分页/虚拟化大改，导致光标、撤销栈或选区错乱。
- 防抖同步正文后出现「切换标签/保存/导出/关窗口时读到旧内容」。
- 终端做成伪造 ANSI 的输入框模拟器；或 AI 配置写入时破坏用户已有全局配置。

## 2. 约束与现状事实

- 前端：Vue 3 + TypeScript + TipTap 3 + Pinia + Tailwind 4，Tauri 2。Node v24.22.1（自带 `node --test` 与 TypeScript 类型擦除，可直接测试无枚举/参数属性的纯 `.ts` 模块，无需新增 Vitest 依赖）。
- Rust：1.100.1；`src-tauri/target` 已有约 4.6GB 构建缓存。`Cargo.lock` 已含 `toml_edit 0.25.22`，直接引用 `toml_edit = "0.25"` 不增加重复副本；镜像源（tuna sparse）已确认可拉取 `portable-pty 0.9.0`。
- npm 可安装：`@xterm/xterm@6.0.0`、`@xterm/addon-fit@0.11.0`、`@xterm/addon-web-links@0.12.0`（三者同为 2025-12-22 同一发布批次）。
- 已验证 GitHub Release 状态：
  - 公开 latest 为 **v0.8.0**，资产：`openTypora_0.8.0_x64-setup.exe`、`openTypora_0.8.0_x64_en-US.msi`、`openTypora_0.8.0_universal.dmg`、`openTypora_0.8.0_universal.app.tar.gz`、`openTypora_0.8.0_amd64.deb`、`openTypora_0.8.0_amd64.AppImage`、`openTypora-0.8.0-1.x86_64.rpm`。
  - **v0.9.0 为 draft**，含上述 Windows/Linux 资产与 `openTypora-browser-extension-0.9.0.zip`、`openTypora-idea-plugin-0.9.0.zip/.jar`，macOS 资产可能仍在 CI 排队。
- GitHub 线上 Wiki 未初始化（`/wiki` 302 跳回仓库首页，`.wiki.git` git 返回 Repository not found）。因此仓库内 `wiki/` 与官网 `guides.html` 是可靠文档落地处；所有对外文档链接指向可访问的 `https://github.com/dby321/openTypora/tree/main/wiki`（或具体 `blob/main/wiki/*.md`）及 `guides.html`，不再链接失效的 `/wiki`。

## 3. 方案选择与权衡（Approaches）

### 3.1 卡顿治理

- 方案 A（选用）：**单次渲染源 + 正文防抖提交 + 显式边界 flush + 收窄监听事件**。
  - 编辑器实时输入立即更新 TipTap doc 与 dirty 标记；`editor.getMarkdown()` 全文序列化合并到停止输入约 150ms 后写入 `tab.content`。
  - 所有读取或切换上下文边界先调用 `flushEditorContent()`（追踪当前编辑器内加载的 `editingTabId`，即使 activeId 刚切换也先把旧 tab 写回）。
  - 大纲/批注从 `transaction` 改为内容变化事件（`update` + sourceText 防抖 watch），并对结果做浅比较，内容没变不替换响应式数组、不触发列表重渲染。
- 方案 B（不选）：每个标签页常驻独立 TipTap Editor 实例。切换最快，但内存与 NodeView（Mermaid/KaTeX/XMind）成倍增长，改动面大。
- 方案 C（不选）：只调大防抖/去掉 localStorage，保留每键 `getMarkdown()`。没治掉 200KB 文档实测 8.1ms/键的序列化大头。

### 3.2 终端方案

- 方案 A（选用）：**Rust `portable-pty` + 前端 `@xterm/xterm` 的底部集成终端面板**（多会话标签、登录 shell、base64 字节流事件、PTY resize、应用退出清理、VS Code 快捷键与外观）。
- 方案 B（不选）：保留 `Command::output()` 每次起子进程，只改 UI。无法支持 Claude Code/Codex 交互界面、vim、REPL、Ctrl+C 与持续环境状态，不满足用户要求。
- 方案 C（不选）：前端连本地 Node/node-pty 侧车服务。额外进程与端口管理复杂，原生 Tauri 内嵌 portable-pty 更干净。

### 3.3 AI 配置工作流

- 方案 A（选用）：**会话环境注入为默认 + 显式安全写入全局 CLI 配置为高级操作**。
  - 日常切换模型/服务商直接作用于新建的终端会话环境（不污染用户全局 `~/.claude`、`~/.codex`）。
  - 需要写入 CLI 配置文件时，用 `toml_edit` / `serde_json` 合并而非覆盖，保留注释与其他配置项；写前强制成功备份（备份失败则中止写入）+ 同目录临时文件原子替换；原文件解析失败时报错中止，绝不静默当成 `{}` 覆盖。
- 方案 B（不选）：继续默认覆盖全局配置。风险高且不符合 CC Switch/程序员习惯。

### 3.4 插件右侧栏

- 方案 A（选用）：**VS Code 式右侧活动栏图标 + 可折叠/可调宽右侧面板**，启用插件出现在活动栏、**右侧活动栏图标之间直接拖拽调整顺序**（另提供上移/下移菜单照顾触屏与键盘用户），点击图标在右侧面板内联运行插件（KeepAlive 保留状态）；市场弹窗只负责浏览/安装/卸载，不再内嵌插件运行。命令面板和已安装插件的「打开」均打开右侧栏。**不做跨模态弹窗往右侧栏拖拽**（市场模态遮罩物理上挡住右侧栏，该交互不可达）。
- 方案 B（不选）：继续在弹窗里加标签页。仍然遮挡编辑器，不能边写作边用 TODO/日历。
- 方案 C（不选）：浮动小窗。窗口拖拽与边界碰撞复杂，移动端体验差。

### 3.5 官网架构与组件方案（含用户最新反馈）

- 视觉：用户已选定 **B 深色开发者科技风**。
- 架构选择（选用 **方案 A：Vue 3 SFC 多页应用 + Vite 预构建到 `docs/`**）：
  - 源码放 `site/`（`site/*.html` 三个入口 + `site/main.ts` + `site/components/*.vue` + `site/style.css`），新增根目录 `vite.website.config.ts`（`base: './'`、`publicDir: false`、`rollupOptions.input` 指向三个 HTML、输出目录 `docs/`、`emptyOutDir: false`、产物文件名放 `assets/site/[name]-[hash].*`）。
  - 新增 `scripts/build-website.mjs` 与 `package.json` 脚本 `"build:site"`（先跑 `vue-tsc --noEmit -p site/tsconfig.json` 再构建）：脚本**只清理生成的 `docs/assets/site/` 目录和三个生成的 HTML**（绝不触碰 `docs/assets/icon.png`、截图、`docs/plugins/registry.json`、`docs/.nojekyll`、`docs/superpowers/`），调用 Vite JS API 构建并校验三个 HTML 均存在且引用 `./assets/site/...` 相对路径。
  - 构建后的 HTML、JS、CSS 提交进 git；已确认 GitHub Pages 配置为 `main` 分支 `/docs`，推送后零 CI 直接生效；保留根目录原 `vite.config.ts` 与 `pnpm build`（桌面端）完全不变。
  - 页面 URL 保持 `index.html`、`plugins.html`、`guides.html` 不变；不生成 `share.html`。确认无引用后删除废弃的 `docs/app.js`、`docs/interactive.js`、`docs/style.css`。
- 方案 B（不选）：本地 vendor vue.esm-browser.prod.js 跑字符串模板，无 SFC 作用域样式与类型检查、DOM 模板解析坑多。
- 方案 C（不选）：继续纯原生 JS 手写自定义下拉，违背用户「要用 Vue 的组件」的明确要求。

## 4. 卡顿根因与修复设计（桌面源码）

### 4.1 实测证据（修改前基线）

在浏览器模式真实 TipTap 实例注入约 150KB（50KB 字符组）与约 603KB（200KB 组）UTF-8 中文文档，模拟按键 `insertText` + Vue nextTick + 宏任务：

- 50KB 组：平均按键周期 8.28ms，最大 12.4ms，`getMarkdown()` 2.62ms/键。
- 200KB 组：平均按键周期 **19.91ms**、最大 **40.3ms**（超 16.7ms 帧预算），`getMarkdown()` 独占 **8.1ms/键**。
- 未命名草稿每次停顿 400ms 将整篇草稿同步 `localStorage.setItem`（实测单次约 21 万字符）。
- 持久化 watch 源 `JSON.stringify(store.tabs.map(t => [id,title,path,content,dirty]))`：为比较变化对全部打开标签页全文做序列化；且 `activeId` 不在依赖里，切换标签页不会更新会话 `activePath`。

### 4.2 `src/composables/useEditor.ts` 改动

- 新增内部状态：`editingTabId: string | null`、`contentCommitTimer`（约 150ms）。
- `onUpdate`：立即 `store.setDirty(tab.id, true)`（dirty 不延迟，保证关闭/退出确认及时），防抖调用 `commitEditorContent(editingTabId)` 执行一次 `editor.getMarkdown()` 并 `store.updateContent`。源码模式 `onSourceInput` 同样立即标 dirty、更新 `sourceText`，正文写入 `tab.content` 走同一防抖函数（`sourceMode.value ? sourceText.value : editor.getMarkdown()`）。
- 导出 `flushEditorContent()`：清理防抖 timer，若 `editingTabId` 对应的 tab 仍在 `store.tabs` 中且存在未提交修改，则立即序列化并写回该 tab。
- `activeTab?.id` watch 回调开头先 `flushEditorContent()`（保存正在离开的旧 `editingTabId` 的正文），再 `setContent` 新 tab.content，更新 `editingTabId`；若新 tab 是 sourceMode 同步 `sourceText`。
- 增加编辑器 `blur` 回调调用 `flushEditorContent()`（减少后台自动保存读取滞后正文）。
- `loadMarkdown` 仅保留给需要立即替换当前编辑器并同步 store 的场景：内部在 `setContent(..., emitUpdate:false)` 后同步当前 `editingTabId` 的 `store.updateContent`，避免调用方忘记同步 store（`setSourceMode(false)` 复用它）。普通文件打开/新建统一交给 activeId watcher，不在 `useFiles` 重复调用。
- 导出 `getLiveMarkdown()`：在 sourceMode 返回 `sourceText.value`，否则直接返回 `editor.getMarkdown()`，供保存/导出/复制等立即读取路径使用。

### 4.3 `src/composables/usePersistence.ts` 改动

- 拆分 watcher：
  - 会话 `writeSession`：只 watch `[store.activeId, ...store.tabs.map(t => t.path)]`（浅数组 watch，仅比较路径字符串与 activeId，绝不拼接正文），保证切换标签立即更新 `activePath`。
  - 未命名草稿：在 `src/stores/editor.ts` 给 `Tab` 增加 `version: number`（`newTab`/`openTab`/`openDraftTab` 三个构造函数里都显式初始化 `version: 0`），`store.updateContent` 每次写入 `content` 同时 `tab.version += 1`（不持久化到草稿文件字段）。草稿 watcher 源改为轻量签名 `store.tabs.filter(t => !t.path && t.dirty).map(t => t.id + ':' + t.version + ':' + t.title).join('|')`——O(标签数) 只读数字与短标题，不复制正文，且**等长字符替换/撤销回等长内容时 version 仍递增，绝不漏存草稿**。500ms 防抖回调里实时从 store 读取当前 `tab.content` 写 localStorage（不捕获跨 await 的 tabs 引用）。
- `autoSaveDirtyTabs`：
  - 新增 `autoSaveInFlight` 标志，防止 interval 重叠执行导致慢写入乱序覆盖。
  - 进入循环前 `flushEditorContent()`。
  - 对每个 tab 先快照 `const snapshot = tab.content`，`await invoke('save_markdown', { path: tab.path, content: snapshot })`，完成后仅当 `current.content === snapshot` 才 `setDirty(false)`（用户边保存边输入时保留 dirty）。

### 4.4 `src/composables/useFiles.ts` 保存/打开 bug

- `loadPath`：
  - 先查 `const existing = store.tabs.find(t => t.path === path)`。
  - 若已存在：**不重新读盘覆盖**，只 `store.setActive(existing.id)`、`addRecent`、更新窗口标题；编辑器当前未保存内容保持原样（修掉「打开已打开文件用磁盘内容覆盖未保存视图」）。
  - 若新文件：`await invoke('open_markdown')` 后 `store.openTab(...)`（切换 activeId 由统一 watcher 加载内容），删掉多余 `loadMarkdown(markdown)`（修掉双解析与 Mermaid/KaTeX 双重挂载）。
  - 连续打开多个文件仍逐个打开并聚焦最后一个。
- `newFile`：删掉多余 `loadMarkdown('')`（newTab 已改 activeId）。
- `doSave`：在 await 保存对话框之后获取 `const content = getLiveMarkdown()`；`await invoke('save_markdown', ...)` 成功后写回 `updateContent`，再比较当前 `getLiveMarkdown() === content` 决定是否 `setDirty(false)`（修异步写盘期间继续打字被误标已保存）；若用户期间已切换 activeTab，只更新刚保存的 `tab.id`，窗口标题仅当保存的仍是当前活动 tab 时刷新。
- `closeTab` 与 `App.vue` `beforeunload`/`onCloseRequested` 关闭确认前先 `flushEditorContent()`。

### 4.5 大纲、批注与导图转换

- `src/components/Sidebar.vue`：
  - 移除 `editor.on('transaction', refreshOutline)`，改绑 `editor.on('update', scheduleOutline)`（`docChanged` 才触发）。
  - sourceText/activeId 触发的刷新用 ~120ms 防抖（切 tab 立即刷新一次）；组件卸载清理 timer。
  - `applyOutline(items)` 与旧数组做长度/逐项字段浅比较，相同则不赋值 `outline.value`。
- `src/composables/useAnnotations.ts`：
  - `editorRef.value?.on('transaction', bind)` 改为 `on('update', scheduleRefresh)`，移动光标不再全树 `descendants` 扫描。
  - sourceText watch 用 ~120ms 防抖（`sourceMode`/`activeId`/`path` 变化立即刷新）；组件/编辑器销毁时 `off`（补充 destroy 清理函数并在 App onUnmounted 调用）。
  - 计算结果与上次 `annotationItems` 做字段浅比较，一致则不替换数组。

### 4.6 Rust 文件写入原子性

- 新增 `src-tauri/src/fs_util.rs`：`write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String>`。在目标同目录创建唯一临时文件，`write_all` 后 rename 覆盖目标；失败清理临时文件并返回错误。
- `save_markdown`、`save_binary` 改用 `write_atomic`（避免崩溃/断电把用户笔记写半截）。
- Rust 单测验证：覆盖已存在文件、目标内容与权限可用、异常路径不残留 tmp。

### 4.7 已排查源码 bug 清单（均先写失败测试/复现脚本）

1. 手动保存与自动保存异步写盘竞态误清 dirty（见 4.3/4.4）。
2. 重复打开已打开文件覆盖未保存编辑器视图 + 新文件双解析（见 4.4）。
3. 会话 `activePath` 不随切换标签更新，且持久化 watcher 全文 JSON.stringify（见 4.3）。
4. `convertMindmapToMarkdownTab`（`src/composables/useMindmap.ts`）新建未落盘草稿却 `setDirty(false)`，且手动 `loadMarkdown` 与 activeId watcher 重复：改为 `openDraftTab` 后保持 `dirty: true`（磁盘无此文件，关闭需确认、草稿需可恢复），统一由 activeId watcher 加载或 `loadMarkdown` 单一职责加载，不重复 setContent。
5. 大纲/批注在纯光标移动 transaction 全树扫描并重建列表数组（见 4.5）。
6. `useAi.ts` 的 `powershellEnv` 只转义双引号，未转义 PowerShell 双引号字符串内的 `$`（变量展开）与反引号 `\``：修复转义顺序（先反引号、再 `$`、再双引号），纯函数单测覆盖含 `$`、`"`、反引号的 API Key。

## 5. AI 配置与 VS Code 式 PTY 终端重构

### 5.1 Rust PTY 模块 `src-tauri/src/terminal.rs`

依赖：`portable-pty = "0.9"`。

状态：Tauri `app.manage(TerminalManager::default())`，内部 `Mutex<HashMap<String, PtySession>>`。
`PtySession` 持有：
- `writer: Arc<Mutex<Box<dyn Write + Send>>>`
- `master: Arc<Mutex<Box<dyn MasterPty + Send>>>`
- `child: Arc<Mutex<Box<dyn Child + Send + Sync>>>`

命令（全部校验 session id 非空；window 参数用 Tauri 注入的 `tauri::WebviewWindow` 保证多窗口事件隔离）：

1. `terminal_create(window: WebviewWindow, state: State<TerminalManager>, id: String, cols: u16, rows: u16, cwd: Option<String>, shell: Option<String>, env: Option<HashMap<String, String>>) -> Result<(), String>`
   - id 已存在时报错；若 id 已退出残留则清理。
   - shell 选择：
     - Windows：指定 shell 为 `cmd` 时用 `COMSPEC`（fallback `cmd.exe`）；默认 `powershell.exe`（可通过下拉选 `powershell.exe` / `cmd.exe`）。PowerShell 默认加载用户 profile（程序员 PATH 完整）。
     - macOS/Linux：默认用户 `$SHELL`（为空 fallback `/bin/zsh` macOS 或 `/bin/bash` Linux），并加 `-l` 作为登录 shell，使 nvm/volta/Homebrew PATH 生效。
   - 设置尺寸 `PtySize { rows: clamp(rows,2,200), cols: clamp(cols,2,400) }`；cwd 有效且为目录才设置，否则用户主目录。
   - 环境变量键校验 `/^[A-Za-z_][A-Za-z0-9_]*$/` 才注入；非 Windows 补 `TERM=xterm-256color`、`COLORTERM=truecolor`；Windows 继承父进程环境（portable-pty 默认继承）并补 Profile env。
   - 打开 PTY，克隆 reader 到专用线程：循环 `read(&mut [u8; 8192])`，用 base64 编码原始字节，调用 `window.emit("terminal:data", TerminalData { id, dataBase64 })`（base64 避免中文多字节跨 chunk 被 from_utf8_lossy 切成乱码；前端 `Uint8Array` 直写 xterm）。读到 EOF 后 `child.lock().wait()` 取退出码并 `window.emit("terminal:exit", { id, exitCode })`，从 manager map 移除 session。
2. `terminal_write(state, id, dataBase64) -> Result<(), String>`：base64 解码到 bytes，在 `spawn_blocking` 中 lock writer 并 `write_all` + `flush`。
3. `terminal_resize(state, id, cols, rows) -> Result<(), String>`：lock master 调 `resize(PtySize)`。
4. `terminal_kill(state, id) -> Result<(), String>`：从 map remove，取出后锁 child 调 `kill()`（不长时间持锁等待）；reader EOF 自行清理。
5. 应用退出清理：`lib.rs` 的 builder 改为 `.build(tauri::generate_context!())` + `app.run(|handle, event| { if let RunEvent::Exit = event { handle.state::<TerminalManager>().kill_all(); } })`，确保退出时不残留孤儿 PowerShell/bash。
6. 删除废弃的 `run_cli_command` 与 `resolve_cli_dir`（先 grep 确认无其他调用），同步清理未用 imports。

Rust 测试：
- 用 `cmd.exe /C` 不适合交互 PTY 子进程测试？直接在 PTY 里 spawn 指定 shell（如测试辅助函数允许传入可执行文件与 args 或测试创建默认 shell 后写入 `echo pty-ok` 命令），写测试专用 shell 命令：
  - Windows PowerShell 会话：`terminal_create` -> `terminal_write` 写入 `Write-Output pty-marker-123` -> 监听事件/测试内读取 channel 收集字节直到包含 marker -> `terminal_resize` 不报错 -> `terminal_kill` 后子进程终止。
  - 验证跨 chunk UTF-8：命令输出中文「你好中文」多次，收集原始字节拼接后 `String::from_utf8` 完整成功且无乱码替换符。
  - 测试环境变量注入：设置自定义 `OPENTYPORA_TEST_VAR` 写入 shell，回显能读到。
  - `kill_all` 后 manager 为空。

### 5.2 前端 xterm 终端面板（VS Code 体验）

文件：重写 `src/composables/useTerminal.ts` 与 `src/components/TerminalPanel.vue`；新增必要纯逻辑 `src/utils/terminalHelpers.ts`（base64↔Uint8Array、shell 列表、默认 cwd 解析辅助，纯函数可 node:test）。

- 布局：不再是 Teleport 居中模态框。将 `<TerminalPanel />` 放进 `App.vue` 主工作区底部（`.app-root` 的 flex-col 内，位于 `.app-main` 之后、`<StatusBar />` 之前），像 VS Code 底部 Panel：
  - 高度 state 默认 280px，范围 140px–65vh；顶部 4px 拖拽分隔条（pointerdown + pointermove 实时调整高度，拖完 fit）可拉高/压低。
  - 标题栏：标签列表（每个会话一个 tab，标题显示 shell 名，如 `powershell`、`bash`，若绑定 AI profile 显示小圆点/徽标；已退出会话显示「已退出 (code)」），右侧按钮：
    - `+` 新建终端（带小下拉选 shell：Windows 为 PowerShell / CMD；或带「使用当前 AI 配置新建」项）
    - 当前 AI profile 选择小下拉（无注入 / 跟随 activeId / 指定 profile）——作用于新建会话
    - 「在终端运行 Claude」「运行 Codex」快捷按钮：**一律新建一个独立终端会话**（绑定目标 AI profile：Claude 注入 ANTHROPIC_* env，Codex 调 `prepare_codex_session_home` 注入 CODEX_HOME；tab 标题显示 `Claude · 配置名` / `Codex · 配置名` 并记录 profileId）。**绝不复用任意现有 shell**（避免把命令发进正在运行的 vim/REPL/别的 agent，或沿用错误 profile 环境变量）。启动 PTY 后把 `claude` 或 `codex` 命令文本 + 回车写入 PTY（PTY 输入队列缓冲到 shell 可读后执行；Codex 临时目录在会话存活期内保留，退出后清理）。普通工具栏「打开终端」按钮只展开面板并聚焦当前未退出会话，没有活跃会话才新建默认 shell。
    - 隐藏面板（chevron 下箭头）、最大化/恢复（在设置高度与占满工作区可用高度之间切换，状态记 `terminalMaximized`）、清空（xterm.clear()）、终止当前会话（trash 图标，杀 PTY 进程）。Ctrl+反引号 作为全局显隐快捷键。
  - 终端主体容器常驻 DOM（面板隐藏或切换 tab 用 `v-show` 隐藏容器而不销毁 xterm 实例和 PTY 进程）；切回时 nextTick `fitAddon.fit()` 并聚焦。
- xterm 配置：`fontFamily: "JetBrains Mono","Cascadia Code",Consolas,monospace`、字号 13、lineHeight 1.25、cursorBlink、scrollback 5000、convertEol: false（PTTY 原生 CRLF 流直接交给 xterm）、theme 随应用 `isDark` 与 CSS 变量切换（监听主题变化调 `applyTheme`）、`allowProposedApi` 不需要。
- 加载 addons：`FitAddon`、`WebLinksAddon`（终端内文件路径/URL 可点击，URL 通过 `openExternalUrl` 打开而非直接 webview 导航）。
- 输入输出：
  - `term.onData(data => invoke('terminal_write', { id, dataBase64: utf8ToBase64(data) }))` —— 原生处理中文输入法 composition、方向键、Esc、Tab 补全、Ctrl+C 中断前台进程（真正发到 PTY 的 0x03 字节）。
  - 监听 Tauri 事件 `terminal:data`（过滤本组件 session id）把 base64 转 `Uint8Array` 后 `term.write(bytes)`；`terminal:exit` 标记 tab 状态并在终端末尾写一行提示，不自动关闭其他 tab。
  - 监听 `ResizeObserver` + `requestAnimationFrame` 合并调用 `fitAddon.fit()`，行列数变化时 `terminal_resize`。
- 键盘隔离（关键 bug 预防）：
  - `App.vue` 全局 `onKeydown` 顺序严格为：先处理 Escape 侧栏关闭与 **Ctrl+反引号 切换终端面板**（放在所有 target 早退之前，并 `preventDefault()`；xterm 的 `attachCustomKeyEventHandler` 遇到 Ctrl+反引号 也返回 false 阻止向 PTY 写控制字节）；再处理「`event.target` 在 `.xterm` 内、非 `.ProseMirror` 的 input/textarea/select 或非 ProseMirror contenteditable 内则 return」；最后走其余全局 Ctrl/Cmd 快捷键（Ctrl+W/N/S/O/F 等）。终端聚焦时 Ctrl+反引号 能关闭面板且不会发字节给 shell。
  - xterm `attachCustomKeyEventHandler` 处理 Ctrl+Shift+C 复制选区、Ctrl+Shift+V 或浏览器 paste 粘贴到 PTY（换行转 `\r`）；普通 Ctrl+V 在 PowerShell/bash 交由 PSReadLine/shell 处理（可保留浏览器 paste 事件写入 PTY）。
  - 移除旧的「Esc 关闭终端」行为；新增全局 `Ctrl+`` 切换终端面板显示/隐藏（仅桌面端，且不在 mindmap 打开时）。
- 新建会话默认 cwd：优先当前工作区根目录 `workspaceRoot`，其次活动已保存文档所在目录，其次上次选择/创建的 cwd（localStorage），最后不传由后端用 home。
- 非 Tauri 浏览器模式：显示简洁空态提示「集成 PTY 终端仅在桌面应用中可用」，不报错。
- 面板首次打开时才懒创建第一个会话（避免用户没用过终端却在后台常驻 PowerShell 进程）。

### 5.3 AI 配置重构（程序员工作流）

数据模型扩展（`useSettings.ts` 的 `AiProfile` 与 `normalizeAiProfiles`）：
- 保留 `id, name, type('claude'|'codex'|'openai'), baseUrl, apiKey, model`。
- 新增可选字段：
  - `wireApi?: 'responses' | 'chat'`（Codex/OpenAI 兼容接口使用；默认官方 api.openai.com 或空 baseUrl 用 `responses`，自定义第三方 baseUrl 默认 `chat`，UI 可下拉切换，兼容第三方只支持 Chat Completions 的中转站）。
  - `extraEnv?: Record<string, string>`（可选高级环境变量，如 `ANTHROPIC_SMALL_FAST_MODEL`、代理变量；key 校验合法环境变量名，UI 提供键值对添加/删除行）。

纯函数模块 `src/utils/aiEnv.ts`（`useAi.ts` 转调它，保持原导出签名给未改动调用方，不重复造副本；无 Vue/localStorage 依赖，可用 `node --test` 直接测）：
- `buildProfileEnv(profile)`：
  - claude：`ANTHROPIC_BASE_URL`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_MODEL` + 合法 extraEnv。
  - codex/openai：`OPENAI_API_KEY`、`OPENAI_BASE_URL`（去掉误导性的双 `OPENAI_API_BASE`？注意 Codex CLI 主要读 config.toml 的 model_provider，环境变量 OPENAI_BASE_URL 部分版本读取；保留 `OPENAI_BASE_URL`，去掉冗余 `OPENAI_API_BASE` 或保留在兼容测试？决策：只保留通用 `OPENAI_BASE_URL` 与 `OPENAI_API_KEY`、`OPENAI_MODEL`，减少污染；Codex 持久化写入时写 config.toml provider 段，环境变量注入适合 Codex 自定义 provider 配合配置或 OpenAI 兼容工具。UI 对 Codex 明确提示「会话环境注入对读取 OPENAI_* 的 CLI 直接生效；Codex 持久切换 provider 请用写入配置」。）
  - 修复 `powershellEnv`：PowerShell 双引号字符串里的转义符是**反引号**（不是反斜杠）。顺序严格为：先把反引号替换为两个连续反引号，再把 `$` 替换为「反引号+`$`」，再把双引号替换为「反引号+双引号」；反斜杠路径保持原样不动。单测覆盖含 `$`、双引号、反引号与 Windows 反斜杠路径混合的 API Key。

  参考实现（split/join 不用正则，彻底避开转义歧义）：`const b = String.fromCharCode(96); value.split(b).join(b + b).split('$').join(b + '$').split('"').join(b + '"')`。
- 服务商预设（纯数据 `AI_PRESETS`）：Anthropic 官方、OpenAI 官方、DeepSeek、Moonshot Kimi、通义千问兼容接口、OpenRouter、Ollama 本地（`http://localhost:11434/v1` 免 key 或占位 key）——只预填 type/baseUrl/默认 model 提示，不内置任何密钥。

Rust `ai.rs` 改造：
1. `apply_claude_config`：
   - 若 `settings.json` 已存在且 JSON 解析失败或非对象：返回明确错误并停止，不覆盖原文件。
   - 受管键范围：3 个核心键（`ANTHROPIC_BASE_URL`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_MODEL`）加上次由本应用记录写入的 extraEnv 键集合。受管键状态持久化在 `~/.opentypora/ai-managed.json`（结构 `{ claudeEnvKeys: string[] }`，原子写入；读取失败视为空数组）。每次写 Claude 前先从 env 移除「上次受管集合 ∪ 3 核心键」（用户后来删掉某个 extraEnv 键时旧值也被清掉，非本应用管理的自定义键不动），再写入本次非空受管值。仅当 `removeApiKey === true` 且备份成功时才额外移除已有 `ANTHROPIC_API_KEY`（默认不删用户原有键）。成功后原子写入新的 `claudeEnvKeys` 列表（包含本次非空写入的 extraEnv 键与核心键名）。
   - 若原文件存在，先备份到 `settings.json.opentypora.bak`（备份失败则返回错误不写入），再用 `write_atomic` 原子写入。
2. `apply_codex_config`：
   - 用 `toml_edit::DocumentMut` 解析现有 `config.toml`（存在但解析失败则报错中止，绝不覆盖用户其他配置）。保留注释与未知字段（`mcp_servers`、`sandbox_mode`、`approval_policy`、`projects` 等）。
   - `AiConfigInput` 统一字段为 `profileId`（serde camelCase，Rust 字段 `profile_id`）与 `wireApi`，并新增 `removeApiKey: bool`（可选默认 false）。Rust 纯函数 `codex_provider_key(profile_id)` 生成稳定 provider key：`"opentypora-" + profile_id 只保留字母数字后小写的前 8 位`（不足 8 位用全部，全空回退 `"default"`）。不再覆盖内置 `[model_providers.openai]`。
   - 顶层设置 `model_provider = "<providerId>"`，model 非空写 `model`（为空则移除之前管理的 `model` 键避免串模型）；`[model_providers.<providerId>]` 下写 `name`、`base_url`（非空才写，空则移除旧项）、`env_key = "OPENAI_API_KEY"`、`wire_api = "responses"|"chat"`（来自 input.wireApi，默认 chat for custom）。
   - `auth.json`：存在且 JSON 损坏则报错中止；保留已有其他字段（如 OAuth tokens），仅当 apiKey 非空时更新 `OPENAI_API_KEY`；备份后用 `write_atomic` 写。注意不强制覆盖整个 `config.toml`。
3. 新增 `read_ai_cli_status() -> AiCliStatus`：
   - 读取 `~/.claude/settings.json` 的受管 env 摘要（API Key 只回传掩码如 `sk-...1234`，绝不把完整 key 返回到 UI 展示状态框）、当前 model/baseUrl；`~/.codex/config.toml` 的 `model`、`model_provider` 与对应 provider 的 baseUrl/wire_api（toml_edit 解析失败返回提示文本而不 panic）。用于 UI「当前全局 CLI 配置」只读卡片，让程序员看清全局状态与当前会话配置的区别。
5. 新增 `prepare_codex_session_home(input: AiConfigInput) -> Result<String, String>`（解决 Codex 主要读 config.toml 而非 OPENAI_BASE_URL、会话注入对 Codex 形同虚设的问题）：
   - 在系统临时目录 `std::env::temp_dir()/opentypora-codex-<随机id>` 下创建隔离 CODEX_HOME（不在用户 `~/.codex` 内，也不改全局文件）。若用户全局 `~/.codex/config.toml` 存在，读取并用共享纯函数 `merge_codex_toml(existingToml, input)` 合入当前 profile 的 provider/model/wireApi 写入临时 `config.toml`（保留用户 mcp_servers、sandbox、approval 设置）；不存在则用空模板生成。`auth.json`：apiKey 非空则基于已有 auth（若有）写入 `OPENAI_API_KEY`；apiKey 为空且已有 auth.json 则复制原 auth 保留登录态。上面的 `apply_codex_config` 也复用同一个 `merge_codex_toml`（DRY，只维护一份合并测试）。
   - 返回临时目录路径。前端 `terminal_create` 的 env 注入 `CODEX_HOME=<该目录>`（同时带 OPENAI_API_KEY 供兼容工具），在 shell 里直接运行 `codex` 即读取这套会话专属配置，**不污染全局 ~/.codex**。
   - 清理闭环：前端把临时目录路径通过 `terminal_create` 新增的 `cleanupDirs: Option<Vec<String>>` 传给后端存入 `PtySession`；后端删除前严格校验 `dir.parent() == Some(std::env::temp_dir())` 且目录名以 `opentypora-codex-` 开头（防任意目录被 remove_dir_all），在子进程退出、terminal_kill、kill_all 时统一清理。TerminalManager 初始化时顺手清理 temp_dir 下修改时间超过 24 小时的残留 `opentypora-codex-*`（防应用崩溃残留）。
   - UI 诚实提示：Claude 用环境变量会话注入；Codex 用临时隔离 CODEX_HOME 会话注入（关闭终端会话后临时配置目录自动清理）；长期生效再用「写入 CLI 全局配置」。Rust 单测覆盖临时目录生成、merge 正确、cleanupDirs 白名单（拒绝删除非前缀或非 temp 直属目录）。
4. 新增 `test_ai_connection(input) -> AiTestResult { ok, status: Option<u16>, latencyMs: u64, message: String }`：
   - 用 `url::Url` 校验 http/https 且 host 非空；用已存在的 `ureq`（timeout 12s，`spawn_blocking`）请求模型列表端点：
     - claude：base 去掉尾部 `/`，若以 `/v1` 结尾拼 `/models` 否则拼 `/v1/models`；Header `x-api-key` + `anthropic-version: 2023-06-01`（若用户给的是中转站 bearer 鉴权返回 401，错误提示清晰）。
     - codex/openai：base 若以 `/models` 结尾直接用；若以 `/chat/completions` 或 `/responses` 结尾截断；若以 `/v1` 结尾拼 `/models`；否则拼 `/v1/models`（若 base path 非空自定义路径如 `/api` 直接拼 `/models`，避免强加 /v1 —— 规则：path 为空或 '/' 拼 '/v1/models'，path 已以 '/v1' 结尾拼 '/models'，其余非空 path 拼 '/models'）。Header `Authorization: Bearer <key>`。Ollama 无 key 时不加 Authorization。
   - 返回状态码、延迟、简要可读错误（HTTP 401/403/404/429 翻译成中文提示，429 提示限流或额度，404 提示检查 Base URL 是否多/少 `/v1`）。**所有返回 message 与错误字符串都把 apiKey 子串替换为 `***`**，防止错误详情泄露密钥。
   - Rust 单测：URL 拼接规则表驱动测试、脱敏函数测试、用 `std::net::TcpListener` 本地 mock HTTP 响应 200/401 验证 ok/status/延迟与 key 脱敏。
5. 新增 `detect_ai_clis() -> Vec<CliToolInfo { name, command, installed, version }>`：
   - 检测 `claude` 与 `codex`：Windows 用 `where claude`（或 cmd /C 调 --version 并设 5 秒超时循环 try_wait 强杀超时子进程），Unix 用登录 shell `-l -c 'command -v ... && ... --version'`（timeout 5s），只取版本首行（截断 80 字符）。
   - 注册到 `lib.rs` invoke_handler；从 `ai.rs` 移除旧的 `run_cli_command` / `resolve_cli_dir`。

前端 `AiConfigPanel.vue` 重做（桌面开发者工具风格，内嵌在 SettingsModal 中适配宽屏）：
- 顶部只读状态条：显示当前全局 CLI 实际状态（Claude model / Codex model+provider，key 掩码）+ CLI 检测徽章（`claude` 已安装版本 / 未检测到；`codex` 同上 + 重新检测按钮）。
- 左侧配置列表：新建下拉（选预设模板或空白配置）、列表项显示类型图标、名称、model、当前会话生效圆点；支持复制配置（duplicate）。
- 右侧编辑区：
  - 名称、类型、Base URL（带 placeholder 与格式提示）、API Key（密码框+显示切换+复制环境变量时可选是否包含明文 key）、模型（支持 datalist 常用型号建议但允许任意输入）。
  - Codex/OpenAI 类型显示 `wire_api` 下拉（Chat Completions / Responses API）及一句解释何时选 chat。
  - 高级折叠区：extraEnv 键值对编辑器（自动过滤非法变量名提示）。
  - 主操作按钮组（主次分明）：
    1. **在终端使用此配置**（主按钮，btn-primary）：把当前配置设为 active，打开底部终端并新建一个注入了该 profile env 的会话；可选旁边一键「启动 claude」/「启动 codex」。
    2. **测试连接**：显示 loading、延迟 ms、成功绿色/失败红色脱敏提示。
    3. **写入 CLI 全局配置**：弹确认说明（覆盖哪些受管键、将备份到 .opentypora.bak、不会删除其他设置；若检测到 Claude 全局 `env` 已有 `ANTHROPIC_API_KEY` 且当前将写入 `ANTHROPIC_AUTH_TOKEN`，额外提示可能并存冲突并给**默认不勾选**的复选框「同时移除已有的 ANTHROPIC_API_KEY」）。确认后调用 `apply_ai_config`（统一传 `profileId: profile.id`、`wireApi`、`removeApiKey`）并刷新全局状态卡片。对 openai 类型明确说明写入的是应用内记录而非 Claude/Codex 原生文件。
    4. 设为当前默认配置（终端「跟随当前配置」时使用）。
  - 环境变量预览框（默认掩码 API Key，点击「显示明文」才展开）：tab 切换 PowerShell / Bash，复制按钮使用正确的转义函数；提供「仅复制不含密钥版本」小按钮或说明。
- 布局响应式：SettingsModal 现有宽度下 `ai-layout` 左栏缩到 200px，移动端（窄窗口）改上下布局。

## 5.4 Mermaid 放大查看、缩放平移与编辑布局 bug 修复

### 已定位问题

- `MermaidView.vue` 样式错误：`.mermaid-edit-body` 没有任何样式规则，`grid-template-columns`、`gap`、`padding`、`overflow`、`min-height` 被误写在 `.mermaid-edit-head` 上（head 同时写了 `display:flex`）。结果编辑弹窗「源码 / 实时预览」两列上下堆叠，预览被压窄。
- 全局 `src/style.css` 的 `.tiptap-prose .mermaid-output svg { max-width:100%; height:auto }` 把复杂图强行缩进容器宽导致字很小；容器还设了 `cursor:pointer` 与整片 `@dblclick="startEdit"`，与缩放平移冲突。
- 教程弹窗 `TutorialModal.vue` 的 Mermaid 预览同样缩得很小且无法放大。

### 方案选择

- 方案 A（选用）：新增通用组件 `src/components/MermaidViewer.vue`（自包含内联缩放视图 + Teleport 全屏放大弹窗）与纯尺寸函数 `src/utils/svgSize.ts`（`parseSvgSize(svg): { width, height }` 读取 viewBox 或 width/height，失败回退 800x450，node:test 单测）。复用到：编辑器 Mermaid 节点、Mermaid 编辑弹窗实时预览、内置教程 Mermaid 预览。官网打字演示/预览中的 Mermaid 或截图放大复用官网 `ZoomLightbox.vue`。
- 方案 B（不选）：只加 CSS transform:scale 放大镜。外层布局尺寸不变易遮挡、坐标换算难；按显式像素宽高 `baseWidth*scale`、`baseHeight*scale` 设置内层画布，矢量 SVG 无损清晰且滚动可靠。

### MermaidViewer.vue 规格

Props：`svg: string`、`inlineMaxHeight?: number`（默认 480，编辑预览 340，教程卡 220）、`compact?: boolean`（小卡简化工具条，保留「放大查看」按钮与双击放大）。

- 缩放状态：`zoom` 范围 0.25–5.0；`mode: 'fit' | 'manual'`（默认 fit 适应容器宽，ResizeObserver 在容器宽变化时重算 fit scale；manual 不被 resize 覆盖）。内联 fit scale 最高不超过 1.5x 避免小图过度放大，用户可继续手动放大。
- 内联视图：
  - 滚动容器 `position:relative; overflow:auto`，顶部或浮动工具条含 `−`、百分比（点击恢复适应宽度）、`+`、`适应宽度`、`放大查看`；按钮全部 `@mousedown.stop.prevent`、`@click.stop` 防触发 ProseMirror 节点拖拽。
  - 内层画布显式 `width: scaledW px; height: scaledH px` 包裹 `v-html="svg"`，用高优先级与 `:deep(svg){ width:100% !important; height:100% !important; max-width:none !important; display:block }` 覆盖全局限制；同时把 `src/style.css` 中 `.mermaid-output` 的 `cursor:pointer` 改 default。
  - `Ctrl/Cmd + 滚轮`缩放：onMounted 对滚动容器 `addEventListener('wheel', handler, { passive:false })`，仅 ctrl/meta 时 `preventDefault + stopPropagation`（不触发应用整体缩放）并以鼠标位置为锚点调 scrollLeft/Top。普通滚轮正常滚动。
  - 拖拽平移：内容大于可视区时 cursor grab，pointer 拖拽改 scrollLeft/Top。
  - 双击图表区打开全屏放大（不再双击进源码编辑；编辑走明确「编辑源码」按钮）。
- 全屏放大弹窗（Teleport body，z-index 100）：
  - `role="dialog" aria-modal="true" aria-label="Mermaid 图表放大查看"`，工具栏：`−`、百分比（点击适应窗口）、`+`、`适应窗口`（按可视宽高算 min(availW/baseW, availH/baseH)）、`100% 原始尺寸`、关闭（Esc）。
  - 内容区 `overflow:auto`，内层显式像素画布 `margin:0 auto`（窄则居中，宽则左对齐可滚到左上）；支持拖拽平移与 Ctrl+滚轮缩放。
  - 打开时用 capture 阶段 `window.addEventListener('keydown', onKey, true)` 监听 Esc 并 `preventDefault/stopPropagation`（或 stopImmediatePropagation），只关全屏不关底层编辑/设置弹窗；关闭与卸载时移除监听与 ResizeObserver。默认打开为「适应窗口」。

### 接入点与样式修复

1. `MermaidView.vue`：原 `.mermaid-output` 内裸 `v-html` 换为 `<MermaidViewer :svg="svg" />`，移除 `@dblclick="startEdit"`；header 保留明确「编辑源码」按钮。
2. 编辑弹窗实时预览换用 `<MermaidViewer>`（保留原有正确 grid 两列布局），外层预览容器改用 viewer 自己的高度与滚动，避免嵌套滚动条。
3. `TutorialModal.vue`：`.tutorial-preview-svg` 改用 `<MermaidViewer :svg="..." :inline-max-height="220" compact />`（保留 loading/error 分支）。
4. `svgSize.ts` 单测：viewBox、width/height（px/pt/纯数字）、非法 SVG 回退。

## 6. 右侧插件栏与拖拽顺序调用

### 6.1 状态与持久化（`useSettings.ts` / `usePlugins.ts`）

- `PluginSettings` 增加 `order: string[]`；`normalizePluginSettings` 兼容旧数据（无 order 默认 `[]`），过滤非字符串与重复项。不 import `usePlugins` 避免循环依赖。
- `src/utils/pluginOrder.ts`（纯函数、无外部依赖、`node --test` 可测）：
  - `normalizeEnabledOrder(registryIds, enabledMap, savedOrder)`：只保留「在 registry 中且 enabled===true」的 id，按 savedOrder 优先，再按 registryIds 顺序补齐遗漏项，结果无重复。
  - `reorderPluginIds(order, sourceId, targetId, position: 'before'|'after')`：移动位置，source===target 返回原数组；返回新数组不改原数组。
  - `insertPluginAt(order, pluginId, targetId | null, position)`：市场拖入新启用插件时支持插入指定位置（targetId 为 null 追加末尾）。
- `usePlugins.ts`：
  - `enabledOrderedPlugins` computed：基于 `settings.plugins.enabled`、`settings.plugins.order` 与 `PLUGIN_REGISTRY` 返回排好序的定义数组。
  - `enablePlugin(id)`：设置 enabled=true，若 order 不含 id 则 push 到末尾，并直接打开右侧栏该插件（用户点「安装并启用」后立即在右侧看到效果）。
  - `disablePlugin(id)`：enabled 删除，order 移除，若右侧正在显示则切换到下一个已启用插件或收起右侧面板。
  - `openPlugin(id)`：显式调用（命令面板或市场已启用卡片的「打开」）确保 enabled 并加入 order（若原本未启用则加入末尾），然后**打开右侧面板并关闭市场弹窗**（不再把插件塞进市场模态框内渲染）。
  - 新导出：`pluginPanelOpen` ref、`activeRightPluginId` ref、`pluginPanelWidth`（默认 320，可持久化到 localStorage）、`openPluginPanel(id)`、`toggleRightPlugin(id)`（点当前已激活图标收起/展开面板）、`closePluginPanel`、`movePlugin(sourceId, targetId, position)`（基于 `reorderPluginIds` 更新 `settings.plugins.order`）。不实现跨模态框拖拽用的 `enablePluginAt`。
  - 删除旧的「在模态框内打开插件」分支，清理不用的 `activePluginId` 含义（`activePluginId` 改名为 `activeRightPluginId` 后检查所有引用并全部更新，不留兼容壳）。

### 6.2 UI `src/components/PluginDock.vue`

放在 `App.vue` `.app-main` 内 `<EditorPane />` 之后：

- **右侧图标活动栏**（宽 44px，边框 `border-left`，背景 `bg-panel`）：
  - 顶部依次列出 `enabledOrderedPlugins` 图标按钮：title 显示「名称（可拖动排序）」，激活态左侧 2px 主色竖条 + 主色图标。
  - 底部固定「插件市场」拼图图标按钮（即使 0 启用插件，活动栏也可显示，方便随时打开市场；窄屏可紧凑到 40px）。
- **拖拽行为**：
  - 活动栏图标 `draggable="true"`：dragstart 写入 `dataTransfer.setData('application/x-opentypora-plugin-id', id)` 与 `text/plain`；dragover 计算鼠标在目标图标上半/下半决定 before/after 并显示插入指示线，dragover preventDefault 允许放置；drop 调 `movePlugin`。
  - 从市场启用插件进入右侧：在市场卡片点「安装并启用」即调用 `enablePlugin(id)`（追加到右侧顺序末尾）并关闭市场弹窗、展开右侧栏显示该插件，避免全屏模态遮罩导致跨窗口拖拽不可达。
  - 非拖拽替代（无障碍/触屏）：每个插件在右侧面板顶部 `⋯` 菜单（或右键）提供「上移一位 / 下移一位 / 停用插件」，按钮禁用边界状态正确。移动后图标顺序立即更新并持久化到 `settings.plugins.order`。
- **右侧插件面板**（宽 `pluginPanelWidth`，左缘拖拽调宽 260–480px）：
  - 头部：插件图标 + 名称 + 版本小标签，右侧「在插件市场停用」（或从列表移除的 trash/close 按钮）、收起面板按钮。
  - 内容区：`<KeepAlive><component :is="activePluginComponent" /></KeepAlive>`（映射 id -> TodoPlugin/NovelPlugin/CalendarPlugin），切换 tab 不重置看小说的阅读位置或日历选中日期。
  - 响应式：宽屏（>=860px）作为 flex 项推挤布局；窄屏/移动端（<860px）右侧活动栏保留 40px，插件面板用 `position: fixed` 浮在编辑区右侧（宽 `min(320px, calc(100vw - 56px))`，z-index 高于编辑器但低于弹窗），避免把编辑器挤没。
  - 监听 `settings.plugins.enabled` 变化确保 `activeRightPluginId` 始终有效或面板收起。通用快捷键早退顺序与 Ctrl+反引号规则统一以 5.2 节为准（输入框内按 Ctrl+F 不弹文档查找，终端内 Ctrl+W 不误关编辑器标签）。

### 6.3 市场弹窗精简（`PluginMarketModal.vue`）

- 移除 `activePlugin` 内嵌运行分支、返回按钮和不再使用的组件 import；弹窗只展示搜索、分类、插件卡片网格、安装并启用/停用/打开（右侧）、权限与 Manifest 贡献说明、官网插件市场链接。
- 「安装并启用」调用 `enablePlugin` 后关闭弹窗并展示右侧该插件；「打开」调用 `openPlugin` 在右侧打开并关闭弹窗。避免点了「打开」把弹窗留在屏幕上挡住刚打开的右侧栏。

## 7. README 精简与 Wiki / 官网教程迁移

### 7.1 README.md（目标 ~110–135 行，约 3–4KB，当前 195 行 / 18.7KB）

结构：
1. 标题 + 一句话定位 + 最多 3 个精简徽章（Release、Build、License；去掉 Stars/Forks/Downloads/Issues/Wiki 徽章墙与失效 wiki 徽章）。
2. 主界面截图（引用 `docs/assets/screenshot-dark.jpg` 相对路径，替换新截图后 README 同步变新）。
3. 三个直达入口按钮式链接：官网首页、教程中心、仓库内文档 Wiki（`./wiki/Home.md`）与 GitHub Releases。
4. 核心亮点（7 条短句，每条 ≤35 字）：所见即所得/源码模式、XMind 思维导图与 .xmind 支持、Mermaid 17 图与 KaTeX/批注、右侧可拖拽插件栏、VS Code 式 PTY 终端与多服务商 AI 配置、WebDAV/夸克/百度云同步与 36 主题、Tauri 2 轻量跨平台 MIT。
5. 下载（简表：Windows / macOS / Linux 对应格式与 Releases 链接，未签名提示一句话；扩展链接到 `./wiki/Installation.md`，标明 v0.9.0 发布前以 Releases 已发布资产为准）。
6. 从源码运行（4 行命令 + 前置环境一句话，指向 `./wiki/Installation.md` 和 `./wiki/Contributing.md`）。
链接到 `./wiki/*.md`（包含 Markdown-Guide 与 Mermaid-Guide 等全部核心专页）。
8. License（MIT）+ 贡献入口（`plugins/CONTRIBUTING.md`、`./wiki/Contributing.md`）。
- 删除 Star History 大图、100+ 条细节长 bullet、大段项目结构树（迁移到 Wiki）。

### 7.2 `wiki/` 扩充与修正（内容与 README 迁出细节一一对应）

现有 11 个正文页（含 `Mermaid-Guide.md`）**全部保留并扩写**，另外新增 **2 个**页面（`Appearance-and-Themes.md`、`Export-and-Images.md`），合计 **13 个正文页**；`_Sidebar.md` 共 13 个正文页链接。项目结构树放入 `Contributing.md` 的「项目结构与模块职责」章节，不另建重复页。所有文件保持标准 Markdown 换行与表格格式，版本号不把未发布的 0.9.0 文件写成已可下载（示例用 `<version>` 或注明当前公开正式版示例为 0.8.0；新特性标注「开发版 / v0.9.0 起」）：

- `Home.md`：项目简介、文档目录地图（含新增页）、官网/教程/插件市场/Releases 直达。
- `Installation.md`：桌面端安装包（版本无关命名规则 + Windows WebView2 提示 + macOS Intel/Apple Silicon 说明与未签名打开方式 `xattr` 或右键打开）、IDEA 插件安装与 `OPENTYPORA_PATH`、浏览器扩展加载与功能边界、源码运行（Node/pnpm/Rust/WebView2/MSVC）、构建安装包（`pnpm tauri build`）与多平台 CI 说明。
- `Markdown-Guide.md`：承接 README「写作与编辑」全部细节（表格列宽/合并拆分、KaTeX 行内/块级点击编辑、Mermaid 编辑快捷键与行号错误、代码高亮/语言标签/复制、脚注跳转、批注 CriticMarkup 与相对路径文件同步、`[toc]`、Front Matter、行内格式全集、智能标点/自动配对/Emoji 开关、多标签、文件类型、自动保存与草稿恢复、源码模式行号/换行/Tab/Ctrl+G、查找替换选项、快速打开/命令面板、右键菜单、斜杠命令、内置教程下拉搜索/一键插入、链接弹窗）。
- `Mermaid-Guide.md`：保留并扩写原有专页（Mermaid 入门、弹窗源码编辑快捷键与错误行号、原生 17 种图类型含 swimlane 说明、**新增的缩放/拖拽平移/Ctrl+滚轮/全屏放大查看使用说明**、17 种图表语法示例与常见排错），加入 README 文档表与侧栏链接。
- 新增 `Appearance-and-Themes.md`：承接「外观与专注」全部细节（36 套主题与搜索、跟随系统、字号/宽度、专注、打字机、窗口主题同步、自定义 CSS、只读/F11/缩放/多窗口、窄屏自适应）。
- 新增 `Export-and-Images.md`：承接「文档与图片」（大纲/最近/工作区文件树、本地图片复制到 assets、粘贴拖拽与 assets 返回相对路径、双击灯箱、HTML/Word/Markdown/纯文本/PDF 导出全部选项与公式/Mermaid/脚注/目录渲染、分页优化、复制三种格式、状态栏与路径定位）。
- `XMind-MindMap.md`：从 README XMind 小节扩充全部 .xmind 读写、多画布、7 种布局、主题/标记/备注/标签/链接/图片/附件/关系线/边界/摘要/模板/演示/专注、导出 SVG/PNG/PDF/Markdown、Markdown 互转、嵌入实时预览与插入 PNG。
- `Plugins.md`：官方三插件详细功能、**右侧活动栏与右侧面板用法（启用即出现在右侧、拖动图标排序、面板内直接使用不遮挡写作、上移/下移菜单）**、官网注册表与 PR+Manifest 贡献流程（与 `plugins/CONTRIBUTING.md` 一致并附 manifest 字段表）。
- `AI-Config-and-Terminal.md`：全面重写为新版程序员工作流说明——AI 预设与自定义 OpenAI 兼容服务、wire_api responses/chat 区别、会话环境注入 vs 写入全局 CLI 配置（含备份位置、受管键清理规则、不覆盖 Codex 其他配置、配置损坏保护）、连接测试与 CLI 版本检测、环境变量预览与 PowerShell 转义；PTY 终端多标签、PowerShell/CMD/$SHELL 登录 shell、底部面板拖拽高度/最大化/恢复、Ctrl+`、Ctrl+Shift+C/V、WebLinks、默认 cwd 规则、多窗口隔离、会话关闭即 kill 进程。
- `Cloud-Sync.md`：承接 README 云同步细节（默认关闭、WebDAV 坚果云/Nextcloud/OwnCloud、夸克/百度官方客户端同步目录、双向增量 SHA-256、冲突副本、删除同步开关、`.xmind` 同步）。
- `Shortcuts.md`：完整快捷键表（从 README 与代码 `App.vue` / `useCommands.ts` 核对真实键位，新增 `Ctrl+\`` 终端开关、终端内快捷键说明，纠正代码中不存在或已变的快捷键——先以代码为准核对）。
- `FAQ.md`：保留已有问答并扩充未签名提示、云同步默认关闭、AI 写入失败排查（原配置损坏保护）、第三方 OpenAI 接口选 chat、终端找不到 claude（登录 shell/终端 PATH）等。
- `Contributing.md`：承接 README「项目结构」树与模块职责说明、插件校验命令 `node scripts/validate-plugins.mjs`、提交前检查 `pnpm build`、`cargo test`、`node --test tests/*.test.ts`、Release 流程。
- `_Sidebar.md`：按分组（入门 / 写作与外观 / 思维导图与扩展 / 开发者）更新全部 **13 个正文页**链接。

> 同步说明：GitHub 线上 Wiki 当前未初始化，本次只更新主仓库 `wiki/` 并在 README/官网链接到可访问的 `blob/main/wiki` 或 `tree/main/wiki`；如用户之后在 GitHub Settings 开启 Wiki，可直接把 `wiki/*.md` 推入 `.wiki.git`（届时再单独确认推送授权）。

### 7.3 官网教程中心 `guides.html` 同步承接

- `#software` 章节扩为清晰的子章节（带稳定 id 便于侧栏定位）：
  - 安装与扩展（Windows/macOS/Linux、未签名说明、IDEA 插件与浏览器扩展链接到 `plugins.html#extensions` 的真实安装/构建说明——修掉原文声称插件页可直接下载但页面没有的矛盾）
  - 写作、图片与导出（精简实用版指南，链到仓库 Wiki 详细页）
  - 主题、专注与快捷键速查（链接完整快捷键 Wiki 与首页快捷键区）
  - 思维导图与批注（修正 MarkDown 拼写）
  - 右侧插件栏与插件市场（新拖拽排序/内联面板用法）
  - 云同步
  - **AI 配置与集成终端（新 PTY 终端用法、会话环境注入 vs 全局写入、wire_api 选择、快捷键）**
- `#markdown`、`#mermaid`、`#build` 保留并更新过时文案：把「首页 Markdown 语法打字演示会逐字演示 22 种」改成链接 `index.html#demo` 的实时 Markdown 编辑渲染演示；`#build` 增加指向仓库 Wiki 架构/贡献页的链接。

## 8. 官网 B 深色开发者科技风 + Vue 3 SFC 组件重做设计

### 8.1 目录、构建与主题基建

- 源码目录：
  - `site/index.html`、`site/plugins.html`、`site/guides.html`：各自带正确 title、精简 meta description（去关键词堆砌）、og 标签、favicon `./assets/icon.png`、主题初始化内联脚本（防 FOUC），body 内 `<div id="app" data-page="home|plugins|guides"></div>` + `<script type="module" src="/main.ts"></script>`（单入口 `site/main.ts` 按 data-page 挂载 `HomePage` / `PluginsPage` / `GuidesPage`）。
  - `site/tsconfig.json`：target ES2020、module ESNext、moduleResolution bundler、strict true、noEmit true、skipLibCheck true、types ["vite/client"]，include `./**/*.ts` 与 `./**/*.vue`；`build:site` 先跑 `vue-tsc --noEmit -p site/tsconfig.json` 再跑 Vite 构建，根 tsconfig 与桌面 `vite.config.ts` 不动。
- **Vite root 与静态资源路径定死规则（消除构建解析歧义）**：
  - `vite.website.config.ts` 显式设 `root: fileURLToPath(new URL('./site', import.meta.url))`、`base: './'`、`publicDir: false`，`build.outDir` 用绝对路径指向仓库 `docs/`，`emptyOutDir: false`，`rollupOptions.input` 用三个绝对路径 `index/plugins/guides`（三个 HTML 直接位于 root `site/` 下，Vite 原样输出 `docs/index.html`、`docs/plugins.html`、`docs/guides.html`，不产生 `docs/site/...` 嵌套）。
  - `site/*.html` 的 script 写 `<script type="module" src="/main.ts"></script>`（相对 Vite root `site/` 解析到 `site/main.ts`）。favicon **不写进静态 HTML link href**（避免 Vite HTML 插件把 `./assets/icon.png` 当源码资源去 `site/assets` 找文件报错），改在 `site/main.ts` 中 `document.createElement('link')` 设 `link.href = './assets/icon.png'` 插入 head（运行时相对页面 URL 解析正确）。
  - `og:image` 用绝对地址 `https://dby321.github.io/openTypora/assets/screenshot-dark.jpg`（社交爬虫推荐绝对 URL）。
  - **所有 Vue 模板中的图片/静态资源一律用 `:src` 动态字符串绑定**（如 `const ICON = './assets/icon.png'` + `<img :src="ICON">`，或数据数组字符串后 `:src="item.src"`），**禁止写静态字面量 `<img src="./assets/...">`**，否则 plugin-vue 会去 `site/assets/` 找文件打包报错。运行时浏览器按当前页面（`/openTypora/`）解析 `./assets/...` 正好命中 `docs/assets/`，无需复制图片。
  - `site/AppShell.vue`：包裹 `SiteHeader`、main 插槽、`SiteFooter` 与全站 `ShareWidget`（三页右下角都有悬浮分享）。AppShell 根节点不设 transform，保证 fixed 相对视口。
- 主题状态 `site/composables/useSiteTheme.ts`：
  - 默认 dark，localStorage key 沿用 `opentypora-site-theme`；head 内联脚本优先读该 key（只接受 light/dark），无则设 dark。toggle 切换并保存；仅未手动选择过时才跟随系统。
- 视觉 Token（对齐软件本体 `src/style.css`）：
  - dark：bg #0c0c11、panel #15151d、panel-2 #1b1b25、border #272732、border-strong #38384a、text #e8e8ee、muted #9a9caa、primary #818cf8（主按钮实色 #6366f1 白字）、accent 少量 #22d3ee、success #34d399。
  - light：bg #ffffff、panel #ffffff、panel-2 #f6f6f8、border #e5e6eb、text #17171c、muted #6f717c、primary #4f46e5。
  - 系统无衬线中文栈 + 等宽代码栈（零外部字体请求）；静态极淡网格/径向背景；删除鼠标追随光晕；圆角 12–16px、1px 边框、轻量 reveal（reduced-motion 关闭）。

### 8.2 共享 Vue 组件

1. **`AppSelect.vue`（核心自定义下拉，全面替代原生 <select>）**
   - Props：`modelValue`、`options: Array<{value,label,description?,group?,badge?}>`、`placeholder?`、`searchable?`、`ariaLabel?`、`size?`。
   - 触发按钮显示当前 label 与 Chevron（展开旋转）；点击或 Enter/Space/ArrowDown 展开；菜单 `<Teleport to="body">` 按 trigger getBoundingClientRect 计算 fixed 坐标（下方不足向上翻，scroll/resize 更新或关闭），不被卡片 overflow:hidden 裁切。
   - 菜单支持搜索 input（searchable 时自动聚焦、按 label/description/group 过滤）、键盘上下移动高亮、option 主标题+副标题+badge、选中 Check 图标与主色淡底、空态「无匹配选项」。
   - 无障碍：trigger `role="combobox"`、`aria-expanded`、`aria-controls`、`aria-activedescendant`；list `role="listbox"`、option `role="option"`、`aria-selected`。ArrowUp/Down 循环、Home/End、Enter 选中并焦点回 trigger、Esc 关闭并焦点回 trigger、Tab 关闭；外点 pointerdown 关闭。验收断言全站 `select` 数量为 0。
2. **`SiteHeader.vue`**：三页一致 sticky 毛玻璃顶栏。品牌 → `index.html`；固定 6 个导航：功能 `index.html#features`、语法演示 `index.html#demo`、预览 `index.html#preview`、插件市场 `plugins.html`、教程中心 `guides.html`、下载 `index.html#download`（当前页 active + aria-current）。右侧统一 GitHub 图标（补教程页缺失）、主题切换、「立即下载」。<=960px 汉堡按钮展开移动菜单（aria-expanded），支持链接点击/Esc/外点关闭。
3. **`SiteFooter.vue`**：三页一致；链接到 `index.html` 各区块、插件市场、教程中心、CHANGELOG、GitHub/Releases、仓库内文档目录 `https://github.com/dby321/openTypora/tree/main/wiki`（替换失效的线上 /wiki 链接）、MIT。不放 Star 趋势。
4. **`ShareWidget.vue`（右下角悬浮，替代底部分享区块与 share.html）**
   - `position:fixed; right:20px; bottom:20px; z-index:60` 胶囊悬浮按钮「分享」；点击在正上方弹出面板：宽 min(400px, calc(100vw - 32px))、max-height min(560px, calc(100vh - 104px)) flex 列，列表内部滚动。<=640px 手机端改 left:12px; right:12px; bottom:76px 并带遮罩点击关闭。
   - 面板头标题与关闭 X；分组用分段按钮（全部/国内/海外，非下拉）；3 列紧凑平台按钮；下方可编辑 textarea（迁移原 interactive.js 22 条文案）、字数、「复制文案」反馈按钮、有 url 时显示「打开分享页」；小按钮「复制官网」「复制 GitHub」。
   - Esc 关闭并焦点还给悬浮按钮；桌面 document pointerdown 外点关闭，手机遮罩点击关闭。

### 8.3 首页 `HomePage.vue`

区块顺序严格为：**Hero（含窗口预览） → `#features` 功能 → `#demo` Markdown 语法打字演示 → `#preview` 界面预览 → `#workflow` 开发者工作流 → `#download` 下载 → `#start` 快速开始 → 页脚**。
- **首页绝对不展示**「Star 趋势与教程中心」区块（原 `#community` 整块删除）、Star History 图、底部 `#share` 区块或 22 平台网格。教程中心仅从顶栏与页脚普通链接进入。

1. **Hero 固定标题（回应「所见即所得 Markdown 编辑器不应该改变页面布局，换一种处理方式」）**
   - 删除 H1 打字机与清空循环，改为固定两行静态文字（第一行「专注写作的」，第二行独立 block「所见即所得 Markdown」，line-height 固定，H1 预留固定两行高度，CLS≈0，文字永不逐字变化）。渐变只作用于稳定单行 inline-block 或纯色主色，不在跨行 inline 上做 background-clip 导致裁字/色块。
   - 上方 pill：`v0.8.0`（静态兜底，release fetch 后更新）· MIT · 跨平台。副文案简洁；去掉 5 个外部 shields 图。主按钮按 OS 识别文案与静态 v0.8.0 直链，次按钮 GitHub 源码；下方 4 个 mono 指标。
   - 下方 `ShowcaseWindow.vue`：视图切换分段按钮（深色/浅色/源码/思维导图），**所有截图统一 1600x1000 像素尺寸与固定 aspect-ratio 容器**，切换视图外框宽高完全不变。可点击放大（`ZoomLightbox.vue`）。

2. **`#features` 功能（6 张卡）**：所见即所得与源码、XMind 导图、Mermaid 与公式代码、批注与长文、右侧插件栏（拖拽排序内联用）、AI 配置与 PTY 终端；独立图标 + 短句说明；下面一排紧凑能力链接标签。删掉 15 张文字墙和重复图标。

3. **`#demo` 炫酷 Markdown 语法打字演示（`SyntaxDemo.vue`）**
   - IDE 窗口风（主色微光边框、圆点窗口栏、文件名 tab、右上「打字演示 / 自由编辑」分段切换 + 「自动连播」开关，**默认关闭连播**：滚入视口自动炫酷演示当前项一次后停住，用户可手动开启连播）。
   - 控制栏无原生 select：左侧 `AppSelect`（searchable，22 项带 group 分组与 description 副标题），中间 5 个分组快捷 chip，右侧「重播」「暂停/继续」「复制代码」。
   - **固定尺寸舞台（零布局变化）**：外框显式固定高度（桌面 430px、手机 360px，不用内容撑高），内部独立滚动。桌面左右双栏；手机单栏配「源码/预览」小分段切换但舞台外框高度恒定。
     - 左栏：行号 + **token 级语法高亮**（纯函数返回 token 数组用 span 渲染，安全无 XSS）+ 发光块状光标 + 底部进度条与字符计数。
     - 右栏：打字中同步增量渲染当前源码（throttle ~80ms），预览平滑过渡。
   - **真实渲染替代假斜体**：基础 Markdown 用自包含纯 TS `site/utils/markdownDemo.ts`（零本地 import，Node 24 node --test 可直接 import 测试）：先 escape HTML，链接只许 http/https/mailto（rel noopener），图片只许 ./assets/ 与 https://（图片预设真显示 `./assets/screenshot-light.jpg`）；支持标题/粗斜删高亮上下标/代码块/列表任务/引用/表格/脚注与目录样式展示。
     - 公式项动态 `import('katex')`（检查类型，必要时补 @types/katex）真实渲染 KaTeX。
     - Mermaid 流程图与**泳道图**项：mermaid 13.0.0 原生支持 `swimlane` 关键字，统一动态 `import('mermaid')`（`securityLevel:'strict'`）渲染真实 SVG 并支持点「放大查看」（`ZoomLightbox.vue` 支持 SVG 缩放查看），渲染失败时显示正常错误提示。
     - XMind 嵌入项展示真实软件导图截图 + 放大按钮，替代假斜体。
   - 自由编辑模式：同高 textarea + 实时安全预览，可选模板与恢复示例；reduced-motion 直接显示全文。

4. **`#preview` 界面预览（`GalleryViewer.vue`）**：固定比例大图 + 4 个缩略选项（浅色/深色/源码/导图），方向键可切换、点击全屏放大查看。默认浅色与 Hero 深色错开。
5. **`#workflow` 开发者工作流**：双栏卡片介绍 AI Profile 会话注入/连接测试/安全写入与 PTY 终端多标签交互能力，链接 `guides.html#ai-terminal`。
6. **`#download` 下载（`DownloadSection.vue` + `site/utils/release.ts`）**
   - 静态初始写入已验证 v0.8.0 资产直链：Windows setup.exe 与 msi；Linux deb/AppImage/rpm；macOS `openTypora_0.8.0_universal.dmg`（已验证存在，不写「完成后提供」），链接到 `releases/download/v0.8.0/<name>`。OS 自动识别高亮对应卡并同步 Hero 主按钮。
   - onMounted 请求 GitHub `releases/latest`（6s 超时）：成功更新版本与匹配资产直链（缺资产回退 Release 页）；失败/限流保留静态 v0.8.0 直链。未签名提示简洁说明。
7. **`#start` 快速开始（`QuickStart.vue`）**：左 4 行 clone/pnpm 命令卡带复制，右快捷键 kbd 网格。

### 8.4 插件市场 `PluginsPage.vue`

- Hero：左标题 + CTA，右终端风三步卡「市场安装启用 → 右侧栏出现 → 拖动排序内联使用」。去掉冲突的原内联样式。
- 工具栏：自定义搜索框 + **Vue `AppSelect` 分类下拉**（带数量 badge）+ 计数。
- 卡片修复移动端标题/官方徽章/分类错位：图标固定 44px，右列标题+badges 合理 flex-wrap，meta 独立一行；权限与说明排版整齐。
- `#extensions`「IDEA 插件与浏览器扩展」双卡：安装说明与边界；默认按钮指向已验证存在的 `https://github.com/dby321/openTypora/blob/main/idea-plugin/README.md` 和 `.../browser-extension/README.md`；仅当已发布 latest release 真实包含对应 zip 时才显示「下载 ZIP」直链。
- 安装三步与贡献 PR/Manifest 卡片，Manifest JSON 代码块带复制按钮。

### 8.5 教程中心 `GuidesPage.vue`

- 紧凑单栏页头（不套双列 Hero，杜绝半宽空白与渐变裁字）。
- 结构化数据 `site/data/guides.ts` 驱动渲染（CodeBlock 带语言标签+复制、table-scroll 防横向溢出、callout），**所有章节同时渲染不隐藏 pane**。
- 章节与子锚点：`#software`（子节 `#install` 修正扩展下载文案指向 `plugins.html#extensions`、`#writing`、`#themes`、`#mindmap` 修正 MarkDown 拼写、`#plugins-guide` 右侧插件栏拖拽、`#sync`、`#ai-terminal` 新 AI 与 PTY 终端完整指南）、`#markdown`（链接 `index.html#demo` 更新演示描述）、`#mermaid`（补放大查看说明）、`#build`（10 步路线与工程命令）。详细参考同时写进仓库 `wiki/`。
- 桌面 >=1024px 左侧 sticky 目录 scrollspy + 右正文；<1024px 吸顶栏内放 **`AppSelect` 自定义章节跳转下拉**。兼容 `#markdown` 与旧 `#/markdown` hash 滚动定位。

### 8.6 新界面截图更新

- 用 Vite dev server 浏览器模式（等待冷启动依赖优化完成，从 performance resources 取带 ?t= 的真实模块 URL）载入富文档（标题/引用/任务/表格/代码/公式/Mermaid 流程图），打开大纲，CDP 统一固定 **1600x1000** 视口截取（全部同像素尺寸）：
  - 覆盖 `screenshot-dark.jpg`（深色富文档）、`screenshot-light.jpg`（浅色同文档）、`screenshot-source.jpg`（源码模式）。
  - 新增 `screenshot-mindmap.jpg`（通过真实 `convertCurrentMarkdownToMindmap` / `markdownToMindMap` 打开软件导图组件截图；若浏览器受 Tauri API 限制打不开，则截软件内真实 Mermaid 渲染图并诚实调整对应文案，绝不假画冒充）。需要时额外截 `screenshot-mermaid.jpg` 供官网泳道图展示。
- HTML 宽高属性与 og:image 同步正确尺寸。

## 9. 测试先行与验收计划

### 9.1 单元测试（新增 `tests/*.test.ts`，package.json 加 `"test:unit": "node --test tests/*.test.ts"`）

- 先写失败测试再实现：
  - `tests/pluginOrder.test.ts`：过滤已停用/未知 id、保存顺序优先、新启用追加、拖拽 before/after 移动、市场拖入指定位置、不修改原数组、source===target 幂等。
  - `tests/aiEnv.test.ts`：claude/codex/openai 环境变量映射、空字段不写入、wireApi 默认规则、extraEnv 键校验；PowerShell 转义 `a$bc"d`e` 断言不被展开；Bash 单引号转义。
  - `tests/demoMarkdown.test.ts`：直接 `import { renderDemoMarkdown, tokenizeDemoMarkdown } from '../site/utils/markdownDemo.ts'`（与 Vue SFC 线上运行**同一个文件**，不另写 window/UMD 副本；该文件零本地 import、只用可擦除 TS 语法，Node 24 `node --test` 直接导入）：测标题/列表/表格/代码围栏 escape、链接协议白名单（拒绝 `javascript:alert(1)`）、`<script>` 与 `onerror` 只作为文本不生成标签、图片 src 白名单。
- 确保测试文件只用可擦除 TS 语法（type/interface/import type，不用 enum、不用 constructor 参数属性），Node 24 `node --test` 直接运行。

### 9.2 Rust 测试（`cd src-tauri && cargo test`）

- `fs_util`：`write_atomic` 新建与覆盖已存在文件，内容完整、无残留临时文件。
- `ai.rs`：
  - Claude 合并保留非受管 env 与其他顶层设置，清除空白的旧受管 model/baseUrl；损坏 JSON 返回 Err 且原文件字节不变。
  - Codex `toml_edit` 合并保留 `[mcp_servers]`、`sandbox_mode`、其他 provider、注释；写入 `model_provider` 为新 provider id、正确 `wire_api`、自定义 provider 表；损坏 TOML 返回 Err 且文件不变；测试用临时目录 home 注入（已有 `apply_ai_config_to(home, ...)` 模式，扩展接受参数不依赖真实用户 HOME）。
  - 备份文件确实生成且内容为旧内容；写入原子替换可覆盖已有文件。
  - 连接测试 URL 拼接与密钥脱敏单测 + 本地 TcpListener mock server 测试 200/401。
- `terminal.rs`：真实 PTY 集成测试（创建会话、写入命令、收集输出包含 marker 与 UTF-8 中文无乱码、env 注入可见、resize 成功、kill 后进程退出/kill_all 清空）。

### 9.3 桌面浏览器/WebView2 集成回归（CDP 脚本临时放系统临时目录，不污染仓库）

- `pnpm build`（`vue-tsc --noEmit && vite build`）零类型错误；`node scripts/validate-plugins.mjs` 通过。
- 编辑器性能复测（与 4.1 同脚本同 50KB/200KB 文档）：
  - 统计 `getMarkdown` 调用次数：连续 12 键打字周期内应 ≤2 次（防抖生效）而非 12 次；平均按键周期相对基线明显下降（目标 200KB 组平均 <16ms 或给出实测对比数据，若受环境波动未达目标如实报告数据并继续分析剩余热点）。
  - 验证未命名草稿 localStorage 写入频率受防抖控制。
- 数据安全场景自动化断言（在真实应用模块/Pinia store 上跑）：
  - 慢速 mock `save_markdown`（或调用抽出的纯快照比较逻辑）期间继续输入 -> dirty 保持 true。
  - 打开文件 A 编辑不保存 -> 再次 openPath 同一路径（mock 返回磁盘旧内容）-> 编辑器仍显示未保存内容。
  - 连续打开/新建标签立即 `getLiveMarkdown()` 与切换后旧 tab.content 一致（flush 生效）。
  - 导图转 Markdown 生成的新标签 `dirty === true` 且切换回来内容仍在。
  - 光标移动 20 次不触发大纲/批注重算（用调用计数断言）。
- 插件右侧栏 E2E：启用 TODO 与日历 -> 右侧活动栏出现对应图标；拖放（或调用 drop handler 模拟 DragEvent dataTransfer）改变顺序 -> `settings.plugins.order` 与 localStorage 同步更新；点图标在右侧打开 TodoPlugin 且编辑器不被模态遮挡；从命令面板打开看小说 -> 在右侧打开；停用当前插件 -> 自动切下一个或收起面板；KeepAlive 下切换回来组件状态保留。
- AI/终端真实桌面验证（若本机 MSVC/WebView2 支持 `pnpm tauri dev`）：设置 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223` 启动 `pnpm tauri dev`，连 CDP 验证 xterm 出现并执行 `echo hello`、PowerShell 中 `cd` 到子目录后后续命令 cwd 确实保持（真 shell 状态）、ANSI 颜色渲染、运行交互命令期间发送 Ctrl+C（0x03）可中断、多终端 tab 独立 cwd 互不干扰；无法在本环境完成 native 窗口联调时明确说明已完成 Rust PTY 集成测试与构建验证，不虚报。

### 9.4 官网与 Mermaid 验收（测 docs/ 生产构建产物）

- 构建：`pnpm build:site` 通过（含 site vue-tsc）；三 HTML 引用 `./assets/site/...`；icon、截图、registry.json、.nojekyll 未被清空；桌面 `pnpm build` 独立通过。
- 响应式：1440/1024/768/390 宽度测 3 页无横向溢出、无未捕获异常、本地 js/css/img/json 无 404。
- 固定布局：H1 连续 5 秒文本与 bounding box 不变；切换最短与最长语法时 demo 舞台外框高度与页面 scrollHeight 不变。
- 删减断言：首页无「Star 趋势」、star-history 图、`#community`、底部 `#share` 面板、鼠标光晕，无 share.html 链接。
- Vue 下拉：全站 select 数量为 0；AppSelect 键盘 ArrowDown/Enter/Esc、搜索过滤、外点关闭正常，Teleport 不被 overflow:hidden 裁切。
- 悬浮分享：三页右下角 fixed 按钮存在，面板 rect 完全在视口内（含 390px），国内/海外与 22 平台数量正确，Esc/外点关闭。
- 打字演示：逐字时高亮 span 与进度条增加、右侧预览同步、默认不自动循环；公式渲染出 .katex；Mermaid 出真实 svg 且可放大；恶意 onerror 输入不执行 XSS；reduced-motion 直接全文。
- 下载：静态为 v0.8.0 真实资产直链（含 macOS dmg）；mock latest 成功更新、失败保留静态兜底。
- 插件与教程：插件搜索/AppSelect 分类正常、extensions 无草稿死链；教程所有章节同时可见（非 display:none），`#markdown`、`#/markdown`、`#ai-terminal` 均正确定位，移动 AppSelect 可跳转，表格不撑破页面。
- 主题与导航：默认 dark、切换刷新保持；三页导航一致 active 正确，手机菜单可达插件/教程，三页都有 GitHub 图标；README 与官网无 `github.com/dby321/openTypora/wiki` 失效链接。
- 桌面 Mermaid 验收：MermaidViewer 在编辑器/编辑预览/教程三处渲染真实 SVG；全屏放大弹窗打开后点放大按钮 SVG 尺寸增大、百分比变化、Esc 只关全屏不关底层弹窗；Ctrl+滚轮不改变应用整体 zoom；`.mermaid-edit-body` 原有 grid 布局未被破坏；`svgSize` 单测通过。

## 10. 执行顺序建议（交给 writing-plans 细化）

1. 安装前端 xterm 依赖（按需补 @types/katex）与 Rust portable-pty/toml_edit 依赖，确认 lock 与构建通过。已核实 mermaid **13.0.0** 原生支持 `swimlane` 关键字（registry pattern `/^\s*swimlane/` 映射 flowchart + swimlane layout），官网与软件内泳道图均可直接 `mermaid.render` 真渲染。
2. 先写纯函数与 Rust 失败测试 + 编辑器竞态复现脚本（红），再依次做：
   a. 编辑器卡顿与保存/文件打开/dirty/原子写修复 -> 跑绿基准与回归脚本。
   b. Rust PTY 模块 + 前端 xterm 底部终端面板 + 全局快捷键隔离 -> Rust PTY 测试与（可行时）WebView2 联调。
   c. AI 配置安全合并、状态读取、连接测试、CLI 检测、预设与前端面板重做。
   d. 右侧插件活动栏/面板、拖拽重排、市场弹窗精简与 KeepAlive。
   e. 用更新后的桌面应用浏览器模式重新截取官网与 README 共用的新界面截图。
3. 扩充仓库 `wiki/`（13 个正文页 + `_Sidebar.md`）、精简 README、修正文档链接；用 Vue 3 SFC 实现 3 个页面（首页/插件市场/教程中心）及共享组件并构建到 `docs/`。
4. 跑完整测试矩阵（`pnpm build`、`cargo test`、`node --test`、插件注册表校验、浏览器响应式/交互/性能脚本）并逐张检查截图。
5. 网站源码在 `site/` 与构建配置，产物在 docs/，不改桌面根 vite.config.ts；执行完成后不主动 commit 业务代码或 push（除非用户另行要求；设计文档按 brainstorming 流程单独 path 提交）。
## 11. 用户最新指定（优先级最高，覆盖第 8 节冲突项）

- **顶部菜单固定 8 项**（首页与全局导航保持一致、桌面单行 nowrap 不折行，顺序固定）：功能 `index.html#features`、语法演示 `index.html#demo`、预览 `index.html#preview`、插件市场 `plugins.html`、教程中心 `guides.html`、分享（顶部下拉菜单触发项，非跳转区块）、下载 `index.html#download`、快速开始 `index.html#start`。仅当视口宽度小于约 1000px（或测量 nav 内部会溢出时）切换为汉堡抽屉菜单。
- **分享采用主流网站的顶部菜单下拉面板**：点顶部「分享」按钮展开锚定在顶栏下方的下拉面板（mega dropdown）：分段按钮 全部/国内/海外、22 个平台紧凑按钮网格、当前文案 textarea（可编辑）、复制文案、打开分享页（有 URL 时）。点击外部或 Esc 关闭，aria-expanded 同步。不做右下角悬浮按钮、不做底部区块、不做 share.html。
- **首页 Hero 零换行跳动、极简不挤行**：删除外部 shields 徽章图与多行重复 pill 徽章；H1 固定内容固定断行（桌面 `white-space: nowrap` 或固定两行 span block 预留高度，宽度随 clamp 字号保证不换行）；按钮行 `flex-wrap: nowrap` 且按钮自身 nowrap（窄屏放不下时用横向可滚或固定高度自适应，不用动态换行改变高度）；首屏简洁文案 + 一行按钮 + 小字说明 + 下方固定比例窗口大图。
- **Markdown 语法打字演示放在 Hero 之后第一区块（在 `#features` 前面）且更简洁**：一张紧凑卡片，单条控制栏（一个自定义 Vue `AppSelect` 下拉支持搜索全部语法 + 4–5 个常用预设胶囊 + 重播/播放暂停按钮），下方左右两个固定高度窗格（桌面约 320px，外框高度固定，切换内容页面 scrollHeight 不变），左窗格语法高亮逐字输入，右窗格安全渲染预览（公式/Mermaid 按需懒加载真渲染并可放大）。默认进入视口播放一次不自动循环，不堆叠多余控制行与进度条行。页面区块顺序变为：Hero → `#demo` → `#features` → `#preview` → `#download` → `#start` → 页脚（顶部菜单仍按用户指定 8 项固定顺序排列，点击平滑滚动到对应区块）。
- 验收更新：顶部导航桌面 8 个菜单项文本顺序严格为 `[功能, 语法演示, 预览, 插件市场, 教程中心, 分享, 下载, 快速开始]` 且 nav-links `scrollWidth <= clientWidth` 不折行；点「分享」顶部下拉出现且含 22 平台；首页不存在底部分享区块或右下悬浮分享按钮；打字演示区块紧跟 Hero 之后、舞台高度固定。