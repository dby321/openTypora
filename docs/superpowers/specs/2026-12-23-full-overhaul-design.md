# openTypora 桌面端卡顿/bug、AI 与 PTY 终端、右侧插件栏、README/Wiki 与官网整体优化设计

日期：2026-12-23

## 1. 意图与目标

本次合并执行六块用户明确要求的工作：

1. 修复软件使用中的卡顿，并修复源码中排查出的真实 bug。
2. 重做 AI 配置与内置终端：有程序员工作流思维，终端体验对齐 VS Code（真实交互式 shell、ANSI/全屏程序、Ctrl+C、多标签、底部面板）。
3. 启用的插件显示在软件右侧，支持拖拽调整顺序并方便调用；插件可直接在右侧面板内使用，不再只能弹模态框遮挡编辑器。
4. 精简 README，把细节迁移到仓库 `wiki/` 与官网教程中心，消除失效 Wiki 链接。
5. 官网按已选定的 **B 深色开发者科技风**重做（首页、插件市场、教程中心），分享文案移到独立页 `share.html`，去掉 Star 曲线大图。
6. 全链路可测试、可回归：先写能复现 bug/竞态的失败测试，再改源码，最后跑 Rust 测试、Node 原生测试、`pnpm build`、真实浏览器/桌面 WebView2 验证。

非目标（Non-goals）：

- 不改动云同步协议本身（除必要的文件写入原子性复用外）。
- 不把项目迁移到 VitePress/React 等新框架；官网仍是 `docs/` 下纯 HTML/CSS/原生 JS，GitHub Pages 零构建直接发布。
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

- 方案 A（选用）：**VS Code 式右侧活动栏图标 + 可折叠/可调宽右侧面板**，启用插件出现在活动栏、支持拖拽重排（含从市场卡片拖入右侧启用并固定），点击图标在右侧面板内联运行插件（KeepAlive 保留状态）；市场弹窗只负责浏览/安装/卸载，不再内嵌插件运行，避免两个实例同时挂载。命令面板和已安装插件的「打开」均打开右侧栏。
- 方案 B（不选）：继续在弹窗里加标签页。仍然遮挡编辑器，不能边写作边用 TODO/日历。
- 方案 C（不选）：浮动小窗。窗口拖拽与边界碰撞复杂，移动端体验差。

### 3.5 官网风格与推广内容（用户已选定）

- 视觉：用户从 A/B/C 中选定 **B 深色开发者科技风**。
- 推广模块：用户选定 **22 平台分享文案移到独立 `share.html`，首页去掉 Star History 大图**。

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
  - 未命名草稿：watch 轻量签名 `store.tabs.filter(t => !t.path && t.dirty).map(t => t.id + ':' + t.title + ':' + t.content.length).join('|')`（只读字符串长度，O(1) 不复制内容）+ 合并标题变化；500ms 防抖回调里再读取 `tab.content` 写 localStorage。把回调参数 `tabs` 改为函数内部实时从 store 读取，不捕获跨 await 的引用。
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
    - 「在终端运行 Claude」「运行 Codex」快捷按钮（新建或复用当前 shell 会话并发送 `claude`/`codex` 命令）
    - 隐藏面板（chevron 下箭头 / Ctrl+`）、清空（xterm.clear()）、终止当前会话（trash 图标，杀进程）
  - 终端主体容器常驻 DOM（面板隐藏或切换 tab 用 `v-show` 隐藏容器而不销毁 xterm 实例和 PTY 进程）；切回时 nextTick `fitAddon.fit()` 并聚焦。
- xterm 配置：`fontFamily: "JetBrains Mono","Cascadia Code",Consolas,monospace`、字号 13、lineHeight 1.25、cursorBlink、scrollback 5000、convertEol: false（PTTY 原生 CRLF 流直接交给 xterm）、theme 随应用 `isDark` 与 CSS 变量切换（监听主题变化调 `applyTheme`）、`allowProposedApi` 不需要。
- 加载 addons：`FitAddon`、`WebLinksAddon`（终端内文件路径/URL 可点击，URL 通过 `openExternalUrl` 打开而非直接 webview 导航）。
- 输入输出：
  - `term.onData(data => invoke('terminal_write', { id, dataBase64: utf8ToBase64(data) }))` —— 原生处理中文输入法 composition、方向键、Esc、Tab 补全、Ctrl+C 中断前台进程（真正发到 PTY 的 0x03 字节）。
  - 监听 Tauri 事件 `terminal:data`（过滤本组件 session id）把 base64 转 `Uint8Array` 后 `term.write(bytes)`；`terminal:exit` 标记 tab 状态并在终端末尾写一行提示，不自动关闭其他 tab。
  - 监听 `ResizeObserver` + `requestAnimationFrame` 合并调用 `fitAddon.fit()`，行列数变化时 `terminal_resize`。
- 键盘隔离（关键 bug 预防）：
  - `App.vue` 全局 `onKeydown` 开头若 `event.target` 在 `.xterm` 内或终端输入框聚焦则直接 return，防止终端里按 Ctrl+W/Ctrl+N/Ctrl+S/Ctrl+O/Ctrl+F/Esc 触发编辑器关标签、新建、保存、查找。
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
- 修复 `powershellEnv`：PowerShell 双引号字符串转义顺序 `\` -> 反引号`，`$` -> `` `$` ``，`"` -> `\`"`；同时转义/校验生成片段。附单测。
- 服务商预设（纯数据 `AI_PRESETS`）：Anthropic 官方、OpenAI 官方、DeepSeek、Moonshot Kimi、通义千问兼容接口、OpenRouter、Ollama 本地（`http://localhost:11434/v1` 免 key 或占位 key）——只预填 type/baseUrl/默认 model 提示，不内置任何密钥。

Rust `ai.rs` 改造：
1. `apply_claude_config`：
   - 若 `settings.json` 已存在且 JSON 解析失败或非对象：返回明确错误并停止，不覆盖原文件。
   - 深合并保留所有非 env 字段与 env 中非本应用管理的键；对受管键 `ANTHROPIC_BASE_URL` / `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_MODEL` 及输入 extraEnv 中本次要设置的键：输入非空则写，输入留空则移除旧的受管键（修掉旧模型/URL 残留），不碰用户的 `ANTHROPIC_API_KEY` 等其他键。
   - 若原文件存在，先备份到 `settings.json.opentypora.bak`（备份失败则返回错误不写入），再用 `write_atomic` 原子写入。
2. `apply_codex_config`：
   - 用 `toml_edit::DocumentMut` 解析现有 `config.toml`（存在但解析失败则报错中止，绝不覆盖用户其他配置）。保留注释与未知字段（`mcp_servers`、`sandbox_mode`、`approval_policy`、`projects` 等）。
   - provider id 使用稳定的 `opentypora-<profileId前8位字母数字>`（由前端 `input.providerId` 传入并校验只含 `[a-zA-Z0-9_-]`），不再覆盖内置 `[model_providers.openai]`。
   - 顶层设置 `model_provider = "<providerId>"`，model 非空写 `model`（为空则移除之前管理的 `model` 键避免串模型）；`[model_providers.<providerId>]` 下写 `name`、`base_url`（非空才写，空则移除旧项）、`env_key = "OPENAI_API_KEY"`、`wire_api = "responses"|"chat"`（来自 input.wireApi，默认 chat for custom）。
   - `auth.json`：存在且 JSON 损坏则报错中止；保留已有其他字段（如 OAuth tokens），仅当 apiKey 非空时更新 `OPENAI_API_KEY`；备份后用 `write_atomic` 写。注意不强制覆盖整个 `config.toml`。
3. 新增 `read_ai_cli_status() -> AiCliStatus`：
   - 读取 `~/.claude/settings.json` 的受管 env 摘要（API Key 只回传掩码如 `sk-...1234`，绝不把完整 key 返回到 UI 展示状态框）、当前 model/baseUrl；`~/.codex/config.toml` 的 `model`、`model_provider` 与对应 provider 的 baseUrl/wire_api（toml_edit 解析失败返回提示文本而不 panic）。用于 UI「当前全局 CLI 配置」只读卡片，让程序员看清全局状态与当前会话配置的区别。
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
    3. **写入 CLI 全局配置**：弹确认说明（覆盖哪些受管键、将备份到 .opentypora.bak、不会删除其他设置），确认后调用 `apply_ai_config`（Codex 传 profileId/wireApi）并刷新全局状态卡片。对 openai 类型明确说明写入的是应用内记录而非 Claude/Codex 原生文件。
    4. 设为当前默认配置（终端「跟随当前配置」时使用）。
  - 环境变量预览框（默认掩码 API Key，点击「显示明文」才展开）：tab 切换 PowerShell / Bash，复制按钮使用正确的转义函数；提供「仅复制不含密钥版本」小按钮或说明。
- 布局响应式：SettingsModal 现有宽度下 `ai-layout` 左栏缩到 200px，移动端（窄窗口）改上下布局。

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
  - 新导出：`pluginPanelOpen` ref、`activeRightPluginId` ref、`pluginPanelWidth`（默认 320，可持久化到 localStorage）、`openPluginPanel(id)`、`toggleRightPlugin(id)`（点当前已激活图标收起/展开面板）、`closePluginPanel`、`movePlugin(sourceId, targetId, position)`（更新 `settings.plugins.order`）、`enablePluginAt(id, targetId, position)`（拖入右侧条时按落点位置插入并启用）。
  - 删除旧的「在模态框内打开插件」分支，清理不用的 `activePluginId` 含义（`activePluginId` 改名为 `activeRightPluginId` 后检查所有引用并全部更新，不留兼容壳）。

### 6.2 UI `src/components/PluginDock.vue`

放在 `App.vue` `.app-main` 内 `<EditorPane />` 之后：

- **右侧图标活动栏**（宽 44px，边框 `border-left`，背景 `bg-panel`）：
  - 顶部依次列出 `enabledOrderedPlugins` 图标按钮：title 显示「名称（可拖动排序）」，激活态左侧 2px 主色竖条 + 主色图标。
  - 底部固定「插件市场」拼图图标按钮（即使 0 启用插件，活动栏也可显示，方便随时打开市场；窄屏可紧凑到 40px）。
- **拖拽行为**：
  - 活动栏图标 `draggable="true"`：dragstart 写入 `dataTransfer.setData('application/x-opentypora-plugin-id', id)` 与 `text/plain`；dragover 计算鼠标在目标图标上半/下半决定 before/after 并显示插入指示线，dragover preventDefault 允许放置；drop 调 `movePlugin`。
  - 从市场弹窗的 `.plugin-card` 拖拽：dragstart 设置同一 MIME 数据；活动栏图标或活动栏空白区 drop 时若插件未启用则调用 `enablePluginAt` 插入到对应位置（实现「从市场拖到右侧即启用并固定顺序」）。市场卡片上加一句轻提示「可拖到右侧栏快速固定」。
  - 非拖拽替代（无障碍/触屏）：每个插件在右侧面板顶部 `⋯` 菜单（或右键）提供「上移一位 / 下移一位 / 停用插件」，按钮禁用边界状态正确。移动后图标顺序立即更新并持久化到 `settings.plugins.order`。
- **右侧插件面板**（宽 `pluginPanelWidth`，左缘拖拽调宽 260–480px）：
  - 头部：插件图标 + 名称 + 版本小标签，右侧「在插件市场停用」（或从列表移除的 trash/close 按钮）、收起面板按钮。
  - 内容区：`<KeepAlive><component :is="activePluginComponent" /></KeepAlive>`（映射 id -> TodoPlugin/NovelPlugin/CalendarPlugin），切换 tab 不重置看小说的阅读位置或日历选中日期。
  - 响应式：宽屏（>=860px）作为 flex 项推挤布局；窄屏/移动端（<860px）右侧活动栏保留 40px，插件面板用 `position: fixed` 浮在编辑区右侧（宽 `min(320px, calc(100vw - 56px))`，z-index 高于编辑器但低于弹窗），避免把编辑器挤没。
  - 监听 `settings.plugins.enabled` 变化确保 `activeRightPluginId` 始终有效或面板收起；在 `App.vue` 全局 `onKeydown` 不因右侧输入框触发编辑器快捷键（输入框/textarea 本身已有原生行为？检查 App.vue 全局 Ctrl+F 等是否拦截 input —— `onKeydown` 当前未排除 INPUT/TEXTAREA？！检查 App.vue 110-120 行后若未排除，补上对 `input, textarea, [contenteditable=true], .xterm` 的快捷键豁免（仅豁免 F11/Esc/Ctrl+S? 程序员惯例在设置输入框 Ctrl+S 也不应意外保存背后文档）——作为通用快捷键 bug 一并验证修复）。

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
7. 文档导航小表（Markdown 与编辑指南、主题与外观、图片与导出、XMind、插件、AI 与终端、云同步、快捷键、常见问题）链接到 `./wiki/*.md`。
8. License（MIT）+ 贡献入口（`plugins/CONTRIBUTING.md`、`./wiki/Contributing.md`）。
- 删除 Star History 大图、100+ 条细节长 bullet、大段项目结构树（迁移到 Wiki）。

### 7.2 `wiki/` 扩充与修正（内容与 README 迁出细节一一对应）

现有 11 个文件全部校对扩写，并新增 3 个页面；所有文件保持标准 Markdown 换行与表格格式，版本号不再把未发布的 0.9.0 文件写成已可下载（示例文件名统一用 `<version>` 或注明「以最新已发布 Release 资产名为准，当前公开正式版示例为 0.8.0」；终端/AI 新特性在 Wiki 标注「开发版 / v0.9.0 起」如适用，避免与 v0.8.0 混淆）：

- `Home.md`：项目简介、文档目录地图（含新增页）、官网/教程/插件市场/Releases 直达。
- `Installation.md`：桌面端安装包（版本无关命名规则 + Windows WebView2 提示 + macOS Intel/Apple Silicon 说明与未签名打开方式 `xattr` 或右键打开）、IDEA 插件安装与 `OPENTYPORA_PATH`、浏览器扩展加载与功能边界、源码运行（Node/pnpm/Rust/WebView2/MSVC）、构建安装包（`pnpm tauri build`）与多平台 CI 说明。
- `Markdown-Guide.md`：承接 README「写作与编辑」全部细节（表格列宽/合并拆分、KaTeX 行内/块级点击编辑、Mermaid 编辑快捷键与行号错误、代码高亮/语言标签/复制、脚注跳转、批注 CriticMarkup 与相对路径文件同步、`[toc]`、Front Matter、行内格式全集、智能标点/自动配对/Emoji 开关、多标签、文件类型、自动保存与草稿恢复、源码模式行号/换行/Tab/Ctrl+G、查找替换选项、快速打开/命令面板、右键菜单、斜杠命令、内置教程下拉搜索/一键插入、链接弹窗）。
- 新增 `Appearance-and-Themes.md`：承接「外观与专注」全部细节（36 套主题与搜索、跟随系统、字号/宽度、专注、打字机、窗口主题同步、自定义 CSS、只读/F11/缩放/多窗口、窄屏自适应）。
- 新增 `Export-and-Images.md`：承接「文档与图片」（大纲/最近/工作区文件树、本地图片复制到 assets、粘贴拖拽与 assets 返回相对路径、双击灯箱、HTML/Word/Markdown/纯文本/PDF 导出全部选项与公式/Mermaid/脚注/目录渲染、分页优化、复制三种格式、状态栏与路径定位）。
- `XMind-MindMap.md`：从 README XMind 小节扩充全部 .xmind 读写、多画布、7 种布局、主题/标记/备注/标签/链接/图片/附件/关系线/边界/摘要/模板/演示/专注、导出 SVG/PNG/PDF/Markdown、Markdown 互转、嵌入实时预览与插入 PNG。
- `Plugins.md`：官方三插件详细功能、**右侧活动栏与右侧面板用法（启用即出现在右侧、拖动图标排序、从市场卡片拖入右侧固定、面板内直接使用不遮挡写作、上移/下移菜单）**、官网注册表与 PR+Manifest 贡献流程（与 `plugins/CONTRIBUTING.md` 一致并附 manifest 字段表）。
- `AI-Config-and-Terminal.md`：全面重写为新版程序员工作流说明——AI 预设与自定义 OpenAI 兼容服务、wire_api responses/chat 区别、会话环境注入 vs 写入全局 CLI 配置（含备份位置、受管键清理规则、不覆盖 Codex 其他配置、配置损坏保护）、连接测试与 CLI 版本检测、环境变量预览与 PowerShell 转义；PTY 终端多标签、PowerShell/CMD/$SHELL 登录 shell、底部面板拖拽高度/最大化或恢复（若有）、Ctrl+`、Ctrl+Shift+C/V、WebLinks、默认 cwd 规则、多窗口隔离、会话关闭即 kill 进程。
- `Cloud-Sync.md`：承接 README 云同步细节（默认关闭、WebDAV 坚果云/Nextcloud/OwnCloud、夸克/百度官方客户端同步目录、双向增量 SHA-256、冲突副本、删除同步开关、`.xmind` 同步）。
- `Shortcuts.md`：完整快捷键表（从 README 与代码 `App.vue` / `useCommands.ts` 核对真实键位，新增 `Ctrl+\`` 终端开关、终端内快捷键说明，纠正代码中不存在或已变的快捷键——先以代码为准核对）。
- `FAQ.md`：保留已有问答并扩充未签名提示、云同步默认关闭、AI 写入失败排查（原配置损坏保护）、第三方 OpenAI 接口选 chat、终端找不到 claude（登录 shell/终端 PATH）等。
- `Contributing.md`：承接 README「项目结构」树与模块职责说明、插件校验命令 `node scripts/validate-plugins.mjs`、提交前检查 `pnpm build`、`cargo test`、`node --test tests/*.test.ts`、Release 流程。
- `_Sidebar.md`：按分组（入门 / 写作与外观 / 思维导图与扩展 / 开发者）更新全部 14 个页面链接。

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

## 8. 官网 B 深色开发者科技风重做设计

### 8.1 视觉与全局规则

- 品牌色与软件本体 `src/style.css` 对齐：
  - 默认暗色：bg `#0c0c11`、panel `#15151d`、panel-elevated `#1b1b25`、border `#272732`、text `#e8e8ee`、muted `#9a9caa`、primary `#818cf8`（按钮实色可用 `#6366f1` + 白字保证对比度，普通链接/图标用 `#818cf8`）、secondary accent 少量青色 `#22d3ee`、success `#34d399`。
  - 浅色主题（切换可用且完整设计，不是反色糊弄）：bg `#ffffff`、bg-soft `#f6f6f8`、panel `#ffffff`、panel-2 `#f6f6f8`、border `#e5e6eb`、text `#17171c`、muted `#6f717c`、primary `#4f46e5`。
- 首次访问默认 dark（用户选「深色为主」），切换写入原有 localStorage key `opentypora-site-theme`；在 `<head>` CSS 前放一小段内联脚本设置 `document.documentElement.dataset.theme` 防 FOUC 闪烁。`app.js` 保留同一 key 与系统变化逻辑（仅在用户未手动保存偏好时默认 dark，不随系统变浅色）。
- 字体：系统无衬线栈（PingFang/Microsoft YaHei/Noto Sans SC）+ 等宽代码栈（JetBrains Mono/Cascadia Code/Consolas/ui-monospace），不加载会被墙或拖慢首屏的外部 Web Font。
- 背景：静态极淡的网格点阵/渐变晕光（CSS radial/linear-gradient，透明度克制），**删除鼠标追随 `cursor-glow` 与其 requestAnimationFrame 逻辑**。圆角统一 12–16px，1px 清晰边框，按钮主色对比度 AA；hover 轻微上移/边框高亮；滚动 reveal 只做 8px 轻位移且首屏与无 JS 时立即可见，支持 `prefers-reduced-motion`。

### 8.2 统一导航与页脚（4 个页面一致）

- 4 页：`index.html`、`plugins.html`、`guides.html`、`share.html`（新增）。
- 桌面 nav-links 统一 6 项：
  - 功能 `index.html#features`（首页或当前页同源锚点用相对链接，跨页用 `index.html#features`）
  - 实时演示 `index.html#demo`
  - 界面预览 `index.html#preview`
  - 插件市场 `plugins.html`
  - 教程中心 `guides.html`
  - 下载 `index.html#download`
  - 当前页面对应链接加 `.active` 与 `aria-current="page"`（插件页高亮插件市场、教程页高亮教程中心；分享页不强行高亮无关项）。
- nav-actions 统一：GitHub 图标按钮（教程页目前漏了 GitHub 图标，补上）、主题切换按钮、主按钮「立即下载」。
- 移动端 <=960px：隐藏横向 nav-links，显示汉堡按钮（`aria-expanded`、`aria-controls`、aria-label），点击展开下拉面板（包含全部 6 个导航链接 + 分享工具链接），点击链接、Esc、点击外部关闭；不再出现手机无法去插件页/教程页的问题。子页之间互相可达。
- 统一页脚：品牌图标+一句话简介，三组链接（产品：功能/预览/下载；资源：插件市场/教程中心/分享工具/更新日志；社区：GitHub/Releases/仓库 Wiki 目录 `tree/main/wiki`/MIT License），版权与 Tauri/Vue/TipTap 构建说明。

### 8.3 首页 `index.html`（顺序与导航一致）

1. Hero：
   - 居中文案区（max-width ~880px）：等宽字体 eyebrow 标签（`TAURI 2 · VUE 3 · TIPTAP · MIT`），固定主标题「所见即所得的<br> Markdown 写作工作台」风格文案（明确中文主标题如「专注写作，不止于 Markdown」+ 副标题点明 Typora 风格；确保断行自然，无循环打字、无光标闪烁残留），副文案 2 行内说清核心差异（WYSIWYG、XMind、Mermaid、PTY 终端与插件）。
   - 版本状态 pill：`v0.8.0`（元素带 `data-release-version`，静态兜底即当前公开正式版；JS 请求 GitHub latest 成功后更新）· MIT 开源 · Windows / macOS / Linux。
   - CTA：主按钮「下载 Windows 版」（自动识别 navigator.userAgent/platform 改文案与链接；下载链接由 release 模块填充，静态 HTML 初始就写死可工作的 v0.8.0 NSIS 直链）+ 次按钮「GitHub 源码」。
   - 移除 5 个外部 shields.io 徽章图（与暗色 UI 风格冲突且加载慢）。下方 4 个简洁 mono 指标：36 套主题 / 17 种 Mermaid 图 / 3 大桌面平台 / 本地优先离线可用。
   - 首屏下方大窗口展示框（max-width ~1120px）：模拟桌面窗口顶栏 + 视图切换按钮（深色 / 浅色 / 源码 / 思维导图），默认展示新截取的深色编辑器大图；切换按钮切换 img src/alt 与 active 态，图片宽高属性按新图真实尺寸写，不用 CSS 拉伸。窄屏下 tab 横向可滚动，图片自然缩放且清晰。
2. `#features` 核心能力（6 张卡，取代 15 张文字墙）：
   - 所见即所得与源码模式（含大纲、多标签、查找替换一句话）
   - XMind 思维导图（.xmind 读写、7 种布局、Markdown 互转、文档内嵌）
   - Mermaid、公式与代码（17 图、泳道图弹窗编辑、KaTeX、代码高亮）
   - 批注、任务与长文工具（CriticMarkup 相对路径批注、表格、脚注、TOC）
   - 右侧插件栏与市场（启用固定在右侧、拖拽排序、内联使用不挡写作）
   - AI 配置与集成 PTY 终端（多服务商 Profile、会话注入、PowerShell/bash 多标签终端）
   - 卡片下放一排紧凑能力标签链接（导出 Word/PDF、WebDAV/夸克/百度云同步、36 主题、专注/打字机模式）。
3. `#demo` 实时 Markdown 演示（替换假打字预览）：
   - 左侧可编辑 `<textarea>`（等宽字体、行号/高度美观），右侧实时渲染容器；顶部 4 个预设按钮（写作排版 / 任务与表格 / 代码与引用 / 批注与进阶语法示例——批注在纯静态演示中说明软件内效果并以标记样式呈现）+「恢复默认」按钮 + 字数统计。**取消所有自动 setInterval 轮播**。
   - 纯原生 JS 安全 Markdown 子集解析器（独立 `demo-markdown.js` 或纯函数模块供浏览器 script 与 node:test 双用）：先 HTML escape 输入，再支持 h1–h4、ul/ol/任务列表（disabled checkbox）、blockquote、hr、 fenced code block（escape 代码内容）、table、行内 code/bold/italic/del/mark；链接只允许 `http://`、`https://`、`mailto:`，加 `rel="noopener noreferrer"`；不执行原始 HTML（输入 `<script>` 或 `<img onerror>` 只显示文本，测试断言）。Mermaid/KaTeX 不做假渲染，改为卡片下方明确说明「Mermaid 与公式在软件内原生渲染」并链到真实预览大图。
4. `#preview` 大图预览区：单个大图查看器 + 4 个视图选项卡（浅色写作 / 深色界面 / 源码模式 / 思维导图）+ 图注；不复读同一图三次，也不塞 3 张看不清的小图。Hero 默认显示深色，本区默认浅色或思维导图，减少视觉重复。
5. `#workflow`（或并入 features/demo 后）开发者工作流双栏卡：左侧展示 PTY 终端特性与快捷键清单（PowerShell/bash、多标签、Ctrl+`、Ctrl+C 交互、AI 环境注入），右侧终端风格代码/命令示意块（静态示意明确是终端命令示例，不伪装成交互程序）+「查看 AI 与终端指南」链到 `guides.html`。
6. `#download` 下载区：
   - 说明当前版本 `data-release-version`、免费开源、未签名提示一句话（首次运行选择仍要运行）。
   - Windows / Linux / macOS 三张卡：OS 检测给当前用户平台卡加高亮边框与「当前系统」小标；列出真实安装包文件名 code + 格式说明 + **直接指向资产文件的下载按钮**（静态 HTML 初始全部写 v0.8.0 已验证资产直链 `https://github.com/dby321/openTypora/releases/download/v0.8.0/<asset>`，macOS 指向已验证存在的 `openTypora_0.8.0_universal.dmg`，不再写「完成后提供」）。
   - `home.js` 的 `loadLatestRelease()`：fetch `https://api.github.com/repos/dby321/openTypora/releases/latest`（AbortController 6s 超时），仅当 `res.ok` 且 JSON 含合法 `tag_name` 与数组 `assets` 时更新版本号文本与卡片/按钮 href（按文件名后缀/命名规则匹配 `.exe` setup、`.msi`、`.dmg`、`.AppImage`、`.deb`、`.rpm`，缺失某平台资产时该平台按钮降级为 Releases 页面链接并保留提示）。API 失败（限流/断网）静默保留已验证的静态 v0.8.0 直链，页面永远可下载。底部链到 Releases 历史与仓库。
7. `#start` 快速开始：左「从源码运行」终端样式代码卡（git clone / cd / pnpm install / pnpm tauri dev + 可用复制按钮），右常用快捷键（6–8 个真实键位 kbd 网格 + 查看完整快捷键链接到教程/文档）。放在 `#download` 后。
8. `#community` 教程与社区：4 张紧凑指南卡链接 `guides.html#software`、`#markdown`、`#mermaid`、`#build`（新教程页所有内容默认展开可见，锚点直接滚到对应位置），加一行干净的 GitHub Star / Issues / 分享工具入口链接（`share.html`）。删除 Star History SVG 大图与 `#share` 大面板。meta description 精简到 ~80–120 字真实摘要，去掉堆关键词的超长 meta。

### 8.4 新页 `share.html` 与 `share.js`

- 同一 head 主题初始化脚本、统一 header/footer、`style.css`。
- 标题「分享 openTypora」+ 一句用途说明（为自媒体/社区分享准备好的文案，可直接复制修改）；两个小按钮复制官网链接与 GitHub 仓库地址。
- 面板布局桌面双栏：左栏分组筛选（分段按钮 全部 / 国内 / 海外，替代下拉）+ 紧凑平台按钮网格；右栏 `<textarea>` 文案编辑 + 字数统计 + 「复制文案」主按钮 +「打开分享页」按钮（仅该平台有 url 时显示）+ 状态说明。把现有 `interactive.js` 中 22 条文案原样迁移到 `share.js`，不丢内容，移动端改单列。

### 8.5 插件市场页 `plugins.html` 优化

- 去掉内联 `<style>` 与内联脚本，样式统一进 `style.css` 插件页段落，脚本放 `plugins.js`（defer 加载）。修掉 `.market-stat span` 覆盖图标类选择器的 specificity 冲突。
- Hero：左侧标题说明 + CTA（浏览插件 / 贡献插件），右侧紧凑代码/终端卡片展示在软件内安装路径与右侧栏特性（替代 3 条重复统计条）。
- 保留 `fetch('./plugins/registry.json')` 渲染、关键词搜索与分类下拉（自定义样式统一），增加分类计数文本。卡片修复：
  - header 左 icon 固定 44px，右容器 flex column；第一行标题 + version pill + 官方徽章（flex-wrap 合理 gap，手机端不漂移到中间错位），第二行 `category · author`；权限区、安装说明、标签有清晰分隔与上下间距，卡片底部对齐。
- 新增 `#extensions`「IDEA 插件与浏览器扩展」双卡区：
  - 每张卡说明用途与安装方式（IDEA：Settings → Plugins → Install Plugin from Disk / 设置可执行文件路径或 `OPENTYPORA_PATH`；浏览器：解压 zip → chrome://extensions 开发者模式加载，支持 Ctrl+Shift+Y；浏览器扩展无本地文件/终端能力提示）。
  - 按钮默认链接到仓库 `idea-plugin`、`browser-extension` 目录的 README（构建/安装说明，立即可用）；`plugins.js` 复用 latest release 查询，**仅当已发布 release 的 assets 中真实存在对应 zip 时**才额外显示「下载扩展包」直链（草稿 0.9.0 资产不会生成死链）。
- 「安装方式」与「贡献插件」区块卡片化，Manifest 代码块等宽可滚动、复制按钮可用；贡献指南链接 `plugins/CONTRIBUTING.md`（GitHub blob 链接）。

### 8.6 教程中心页 `guides.html` 优化

- 去掉内联 `<style>` 与内联脚本（逻辑移 `guides.js`），补 GitHub 导航图标，统一 header/footer。
- 修正 Hero 复用两列 `.hero` 导致的半宽空白、渐变 `.grad` 换行出现蓝色色块且裁掉「一」字的问题：采用文档站紧凑页头（左对齐，主标题纯色或只给不换行 `inline-block` 短词加渐变/主色）。
- 桌面 >=1024px 文档布局：左侧 sticky 目录侧栏（4 章分组 + 小节锚点链接，带 scrollspy 高亮当前小节）+ 右侧主内容（宽 max 820px，行高舒适）。**所有章节同时渲染在页面中**（不再用 tab 隐藏其余 3 章，浏览器 Ctrl+F 可搜全部、锚点直达、利于 SEO）。
- 兼容旧链接：页面加载与 hashchange 时识别 `#software`、`#markdown`、`#mermaid`、`#build` 以及旧格式 `#/markdown`（映射到对应章节 id 平滑滚动，不强制重写用户 URL）。首页 4 张指南卡继续链 `guides.html#software` 等即可直接命中。
- 移动端：<1024px 左侧目录收成一个吸顶横向可滚动分类/小节快捷栏（或 select 跳转），正文单列；表格用 `.table-scroll`（`overflow-x:auto`）包裹防止撑破 390px 视口；代码块横向滚动 + 右上角复制按钮（JS 自动注入）。

### 8.7 前端 JS 文件拆分（纯原生无构建）

- `app.js`（四页共用）：读取 `data-theme` 初始已设置后的 toggle/localStorage 持久化、移动端菜单开关（Esc/外点/链接点击关闭，aria-expanded 同步）、轻量 reveal IntersectionObserver（立即对已在视口的元素加 visible）、通用 `[data-copy-target]` 复制按钮反馈。
- `home.js`（仅 index.html）：安全 Markdown demo 渲染器、预设切换、截图视图切换、`loadLatestRelease()` 与 OS 检测更新下载链接与 Hero 主 CTA。
- `plugins.js`（仅 plugins.html）：registry fetch/搜索/分类、extensions 直链检测（复用 release fetch 可放 `release.js` 小模块供 home/plugins 共用，避免重复代码；决定提取 `release.js` 暴露 `window.OpenTyporaRelease` 给 home.js 和 plugins.js 使用）。
- `guides.js`（仅 guides.html）：侧栏 scrollspy、hashchange/初始 hash 兼容、pre 代码块复制按钮注入与表格包裹。
- `share.js`（仅 share.html）：22 平台分组、选择、文案编辑字数、复制与跳转。
- 删除 `docs/interactive.js`（其有效功能已拆入 home.js/share.js，无残留引用，先 grep 确认后删除文件），不在首页保留无用脚本请求。

### 8.8 新界面截图更新

- 用已验证可行的方式：启动 Vite 开发服务器（桌面浏览器模式 `isTauri()` 为 false 时编辑器与导图/Mermaid 均可用；需等待冷启动依赖优化完成、`.ProseMirror` 与 `editorRef` 就绪）。
- 在页面内通过应用真实模块（取 performance resource 中真实 URL，避免 ?t= 双实例）向编辑器载入丰富的示例 Markdown（标题、引用、任务列表、表格、代码块、KaTeX 公式、Mermaid 图），切换软件自身主题（`useTheme` 或设置 localStorage `opentypora-settings` 后 reload）分别截取：
  - 更新 `docs/assets/screenshot-dark.jpg`：深色模式 + 富文本文档 + 大纲侧栏（1600x1000 或 2560x1600 清晰 JPEG quality 88）。
  - 更新 `docs/assets/screenshot-light.jpg`：浅色模式 + 同一富文档。
  - 更新 `docs/assets/screenshot-source.jpg`：源码模式（真实源码视图行号与文本）。
  - 新增 `docs/assets/screenshot-mindmap.jpg`：通过应用真实 `markdownToMindMap` / 工具栏导图入口打开当前文档生成的思维导图视图（含节点画布与工具栏，不用假画 SVG 冒充）。若导图模态需要 Tauri 专属命令导致在纯浏览器无法打开，则在设计允许范围内尝试通过 UI 按钮真实触发；若确实因桌面文件 API 限制无法运行，诚实记录并改截软件内真实可运行的 Mermaid 图表渲染视图（`renderMermaidDiagram` 客户端 mermaid 包可在浏览器渲染）命名为 `screenshot-mindmap.jpg` 或改用 `screenshot-diagram.jpg` 并同步文案，绝不伪造。
- 截图完成后检查文件大小、尺寸与 ViewImage 目视效果；HTML 中所有 width/height/og:image 同步正确尺寸。旧图文件名被覆盖更新，README 相对引用自动换新。

## 9. 测试先行与验收计划

### 9.1 单元测试（新增 `tests/*.test.ts`，package.json 加 `"test:unit": "node --test tests/*.test.ts"`）

- 先写失败测试再实现：
  - `tests/pluginOrder.test.ts`：过滤已停用/未知 id、保存顺序优先、新启用追加、拖拽 before/after 移动、市场拖入指定位置、不修改原数组、source===target 幂等。
  - `tests/aiEnv.test.ts`：claude/codex/openai 环境变量映射、空字段不写入、wireApi 默认规则、extraEnv 键校验；PowerShell 转义 `a$bc"d`e` 断言不被展开；Bash 单引号转义。
  - `tests/demoMarkdown.test.ts`：把官网安全 Markdown 解析器写成兼容浏览器与 Node 的 UMD/全局或纯 JS 模块（Node 用 `.mjs` 最稳妥：放 `docs/demo-markdown.js` 为普通 script 挂 `window.TyporaDemoMarkdown` 并 `if (typeof module !== 'undefined') module.exports = ...` 使 Node `require` 可测，CommonJS 导出兼容简单可靠）：测标题/列表/表格/代码围栏 escape、链接协议白名单（拒绝 `javascript:alert(1)`）、`<script>` 与 `onerror` 只作为文本不生成标签。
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

### 9.4 官网验收

- 本地 HTTP server + Edge CDP 检查 4 个页面（index/plugins/guides/share）在 1440x1000、1024x768、768x1024、390x844 下：
  - `document.documentElement.scrollWidth <= innerWidth` 无横向溢出（表格滚动容器内部滚动）。
  - 控制台无未捕获异常、本地资源请求无 404（registry.json 正常加载）。
  - 手机菜单可打开并跳转到插件/教程页；四个页面桌面导航链接一致且 active 正确；补回教程页 GitHub 图标。
  - 主题默认 dark，切换 light 后刷新保持 light，无闪烁脚本顺序错误。
  - 首页 demo 输入即时更新预览、无定时自动切走，恶意输入不执行；无 `cursor-glow`、无循环打字元素、无 star-history iframe/img、无 22 平台面板在首页。
  - 下载卡静态 href 为 v0.8.0 真实资产直链（mock GitHub API 成功时更新为新 tag/资产 href；mock 失败/超时时回退直链不空不变 `#`）。
  - 插件页搜索「小说」只剩看小说卡；分类筛选正常；`#extensions` 两张卡存在且按钮链接有效；手机端卡片徽章/标题不溢出。
  - 教程页 4 章全部在 DOM 可见（非 display:none 隐藏 pane），访问 `guides.html#markdown` 与 `guides.html#/markdown` 均滚动到 Markdown 章节；scrollspy 生效；代码复制按钮工作。
  - share.html 22 平台齐全，筛选国内/海外数量正确，选择平台文案进入 textarea 且可编辑复制。
- 用 ViewImage 逐张目视检查暗色/浅色桌面与手机截图，确认无重叠、裁切、低对比、大片空洞或图标错位。
- 检查官网所有原本指向 `https://github.com/dby321/openTypora/wiki` 的链接全部改为可访问目标（仓库 wiki 文件或官网 guides），README 同步。

## 10. 执行顺序建议（交给 writing-plans 细化）

1. 安装前端 xterm 依赖与 Rust portable-pty/toml_edit 依赖，确认 lock 与构建通过。
2. 先写纯函数与 Rust 失败测试 + 编辑器竞态复现脚本（红），再依次做：
   a. 编辑器卡顿与保存/文件打开/dirty/原子写修复 -> 跑绿基准与回归脚本。
   b. Rust PTY 模块 + 前端 xterm 底部终端面板 + 全局快捷键隔离 -> Rust PTY 测试与（可行时）WebView2 联调。
   c. AI 配置安全合并、状态读取、连接测试、CLI 检测、预设与前端面板重做。
   d. 右侧插件活动栏/面板、拖拽重排、市场弹窗精简与 KeepAlive。
   e. 用更新后的桌面应用浏览器模式重新截取官网与 README 共用的新界面截图。
3. 扩充仓库 `wiki/`、精简 README、修正文档链接；重做官网 4 页 HTML/CSS/JS。
4. 跑完整测试矩阵（`pnpm build`、`cargo test`、`node --test`、插件注册表校验、浏览器响应式/交互/性能脚本）并逐张检查截图。
5. 不主动 git commit 产品代码或 push（除非用户另行要求）；设计文档按 brainstorming 流程单独 path 提交一次。
