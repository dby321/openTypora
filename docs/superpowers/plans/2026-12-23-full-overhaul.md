# openTypora 桌面端与官网整体重构实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.（本项目由主会话按 executing-plans 内联执行，用户已批准开工并授权全部验收通过后提交推送 main。）

**Goal:** 修复编辑器卡顿与数据安全 bug，重构 AI 配置与真实 PTY 终端、Mermaid 缩放查看与右侧可排序插件栏，精简 README 并迁移细节到仓库 Wiki 与教程，官网改为 Vue 3 SFC 深色开发者科技风。

**Architecture:** 桌面端沿用 Vue 3 + TipTap + Pinia + Tauri 2/Rust：正文序列化防抖加边界 flush；终端用 Rust portable-pty + 前端 xterm.js 底部面板；AI 配置全局写入用 toml_edit/serde_json 合并加备份原子写，会话注入用 ANTHROPIC_* 环境变量或临时 CODEX_HOME；右侧插件栏用 settings.plugins.enabled + order 驱动内联 KeepAlive 视图。官网在 `site/` 写 Vue 3 SFC，经 `vite.website.config.ts` 多页构建到 `docs/`（base './'，提交静态产物给 GitHub Pages）。

**Tech Stack:** Vue 3.5、TypeScript、TipTap 3、Pinia 3、Tailwind 4、Tauri 2、Rust（portable-pty 0.9、toml_edit 0.25、ureq 2、url 2）、`@xterm/xterm` 6.0.0、`@xterm/addon-fit` 0.11.0、`@xterm/addon-web-links` 0.12.0、katex、mermaid 13（官网动态 import）、Node 24 `node --test`（原生 TS 类型擦除）。

**Spec:** `docs/superpowers/specs/2026-12-23-full-overhaul-design.md`（已批准，含根因数据与全部界面规格）

## Global Constraints

- 桌面构建入口与 `vite.config.ts` 不改；官网构建独立用 `vite.website.config.ts`（`root` = 绝对路径 `site/`，`outDir` = 绝对路径 `docs/`，`base: './'`，`emptyOutDir: false`，`publicDir: false`）。
- 官网只做 3 个页面：`index.html`、`plugins.html`、`guides.html`；不生成 `share.html`；分享统一为全站右下角悬浮 `ShareWidget.vue`；首页绝不显示 Star 趋势或教程中心推荐区块。
- 官网 H1 固定静态两行不做打字；打字演示舞台显式固定像素高度，切换任何语法页面 scrollHeight 不变；全站 DOM 中原生 `<select>` 数量为 0（全部用 `AppSelect.vue`）。
- 下载静态兜底必须用已验证公开正式版 **v0.8.0** 资产直链（Windows setup.exe/msi、Linux deb/AppImage/rpm、macOS `openTypora_0.8.0_universal.dmg`）；运行时才查 `releases/latest` 更新，失败静默保留静态直链；绝不硬链 draft v0.9.0 资产。
- 文档链接不再使用失效的 `https://github.com/dby321/openTypora/wiki`，改用仓库 `blob/main/wiki/*.md`、`tree/main/wiki` 或官网 `guides.html`。
- 纯函数单测文件只用可擦除 TS（不用 enum、参数属性构造器），被 Node 24 直接 import 的模块零 extensionless 本地相对导入。
- 涉及用户已有配置/文件写入：先解析校验，损坏原文件报错中止不覆盖；写前备份必须成功；临时文件原子替换；删除临时目录前必须校验 parent==temp_dir 且文件名以 `opentypora-codex-` 开头。
- API Key 不出现在错误 message、日志或未掩码的状态展示中；错误字符串包含 key 时替换为 `***`。
- 验收全部通过后：先 commit 业务改动，再用代理配置（直连失败时 `-c http.proxy=http://127.0.0.1:7897 -c https.proxy=http://127.0.0.1:7897`）`git push origin main`；不发布 draft Release，不推送 tags。

## Review Focus

以下 5 个规格未显式写全测试、但最容易伤到用户的场景，已各自绑定到所属任务的测试步骤：
1. 自动保存/手动保存飞行中用户继续打字或切换标签，保存完成后不能把新输入误标已保存，也不能把旧标签内容写到新标签 -> Task 3 浏览器竞态断言。
2. 等长文字替换后应用崩溃/重启，未命名草稿恢复不能恢复到旧文本（content.length 不变陷阱） -> Task 3 `editorStore.test.ts` version 递增断言 + 持久化签名测试。
3. 用户的 `~/.codex/config.toml` 含注释、`[mcp_servers]`、自定义 provider，或原文件 TOML/JSON 已损坏时，写配置不能丢注释/丢段，损坏时不能覆盖 -> Task 5 Rust 测试断言原文件字节不变与注释保留。
4. 终端聚焦时按 Ctrl+W/Ctrl+S/Ctrl+` 或输入中文、`claude` 交互界面，不能触发编辑器关标签/保存，也不能把 Ctrl+` 的 0x00 发给 shell -> Task 6 WebView2/CDP 键盘测试。
5. 网站在某网络受限环境 GitHub API 超时/限流，或分享面板在 390px 手机上展开，下载直链仍可用且面板不超出视口 -> Task 10 网站构建产物 CDP 断言。

---

### Task 1: 依赖、测试脚本与纯函数模块（TDD）

**Files:**
- Modify: `package.json`（加 `test:unit`、`build:site` 占位到 Task 10 前也可后加）、`pnpm-lock.yaml`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`
- Create: `tests/pluginOrder.test.ts`、`tests/aiEnv.test.ts`、`tests/svgSize.test.ts`、`tests/demoMarkdown.test.ts`、`tests/releaseMatch.test.ts`
- Create: `src/utils/pluginOrder.ts`、`src/utils/aiEnv.ts`、`src/utils/svgSize.ts`、`site/utils/markdownDemo.ts`、`site/utils/release.ts`

**Interfaces:**
- Produces:
  - `normalizeEnabledOrder(registryIds: string[], enabled: Record<string, boolean>, savedOrder: string[]): string[]`
  - `reorderPluginIds(order: string[], sourceId: string, targetId: string, position: 'before' | 'after'): string[]`（返回新数组）
  - `AiProfileLike`（`type: 'claude'|'codex'|'openai'`、`baseUrl`、`apiKey`、`model`、`wireApi?: 'responses'|'chat'`、`extraEnv?: Record<string,string>`）
  - `buildProfileEnv(profile: AiProfileLike | null | undefined): Record<string, string>`、`powershellEnv(env: Record<string,string>): string`、`bashEnv(env: Record<string,string>): string`、`defaultWireApi(profile): 'responses'|'chat'`
  - `parseSvgSize(svg: string): { width: number; height: number }`（viewBox 优先，其次数值 width/height 支持 px/pt，失败 `{width:800,height:450}`）
  - `renderDemoMarkdown(md: string): string`（安全 HTML 字符串）、`tokenizeDemoMarkdown(line: string): Array<{ text: string; kind: string }>`（供语法高亮 span）
  - `isValidEnvKey(key: string): boolean`（`/^[A-Za-z_][A-Za-z0-9_]*$/`）、`matchReleaseAssets(assets: Array<{name:string; browser_download_url:string}>, tagName: string): PlatformAssets`

- [ ] **Step 1:** `pnpm add @xterm/xterm@6.0.0 @xterm/addon-fit@0.11.0 @xterm/addon-web-links@0.12.0`；检查 `node_modules/katex/package.json` 是否自带 types，无则 `pnpm add -D @types/katex`。Cargo.toml 加 `portable-pty = "0.9"`、`toml_edit = "0.25"`，跑 `cargo check --manifest-path src-tauri/Cargo.toml` 拉取并验证编译。
- [ ] **Step 2:** 先写上述 5 个测试文件（断言覆盖 spec 9.1 全部用例 + Review Focus：PowerShell `a$b"c\`d` 与 Windows 路径 `C:\x` 转义；pluginOrder 去重/停用过滤/before/after 不改原数组；parseSvgSize viewBox/pt；markdownDemo XSS/javascript: 链接拒绝/图片白名单/表格代码围栏；releaseMatch 从 v0.8.0 资产名匹配平台文件）。package.json 加 `"test:unit": "node --test tests/*.test.ts"`。
- [ ] **Step 3:** 运行 `pnpm test:unit` 确认失败（模块不存在）。
- [ ] **Step 4:** 实现 5 个纯函数模块（无 Vue/localStorage 依赖；markdownDemo 先整体 HTML escape，再按行块解析代码围栏/表格/标题/列表/引用，最后行内 token；链接协议白名单 http/https/mailto，图片 src 白名单 `./assets/` 或 `https://`）。
- [ ] **Step 5:** `pnpm test:unit` 全绿；cargo check 通过。

### Task 2: 编辑器卡顿治理与保存/文件/导图状态 bug 修复 + Rust 原子写

**Files:**
- Create: `src-tauri/src/fs_util.rs`、`tests/editorStore.test.ts`
- Modify: `src/stores/editor.ts`、`src/composables/useEditor.ts`、`src/composables/usePersistence.ts`、`src/composables/useFiles.ts`、`src/composables/useMindmap.ts`、`src/components/Sidebar.vue`、`src/composables/useAnnotations.ts`、`src/App.vue`（beforeunload/onCloseRequested flush）、`src-tauri/src/lib.rs`

**Interfaces:**
- Consumes: `store.tabs` 新字段 `version: number`（所有构造函数初始化为 0，`updateContent` 每次写入递增 version）。
- Produces: `useEditor.ts` 导出 `flushEditorContent(): void`、`getLiveMarkdown(): string`、`flushAnnotations(): void` 或清理函数 `destroyAnnotations(): void`；`usePersistence.ts` 保持导出 `initPersistence/flushDraftsOnUnload/clearDrafts/restoreSession/restoreDrafts/autoSaveDirtyTabs`。

- [ ] **Step 1:** 写失败测试 `tests/editorStore.test.ts`（stub 全局 localStorage 后动态 import pinia 与 store）：连续两次同长度文本 `updateContent` 后 `version` 增加 2；`openTab`/`newTab`/`openDraftTab` version 为 0。先跑确认失败。
- [ ] **Step 2:** 写 Rust `fs_util.rs` 单测（新建写入、覆盖已存在文件、失败无残留 tmp）并先确认失败；实现 `write_atomic(path:&Path, bytes:&[u8]) -> Result<(),String>`，接入 `lib.rs` 的 `save_markdown` 和 `save_binary`。
- [ ] **Step 3:** 实现 `Tab.version` 与 `useEditor` 防抖提交（约 150ms，`editingTabId` 追踪当前编辑器所属 tab，`onUpdate` 立即 setDirty、防抖 commit，`flushEditorContent` 幂等写回未提交内容；activeId watch 开头先 flush 旧 tab 再 setContent；blur 调 flush；`loadMarkdown` setContent 后同步 store；`getLiveMarkdown` 按 sourceMode 返回 sourceText 或 editor.getMarkdown()）。跑 `tests/editorStore.test.ts` 通过。
- [ ] **Step 4:** 改 `usePersistence`（session watch 仅 `activeId` 与 paths；draft watch version 签名 500ms 防抖；`autoSaveInFlight` 防重叠、循环前 flush、`snapshot` 比对 dirty）；改 `useFiles`（已存在 tab 只 setActive 不读盘覆盖；新文件删冗余 `loadMarkdown`；doSave 用 `getLiveMarkdown` 快照与写后比较 dirty，非活动 tab 不刷错窗口标题）；改 `useMindmap` 转换新草稿保持 dirty:true 且去掉手动重复 load/setContent；改 Sidebar 与 useAnnotations 用 `update`/防抖 source watch + 结果浅比较不重复替换数组。
- [ ] **Step 5:** 启动 Vite 浏览器跑 CDP 基准与竞态脚本（临时放系统 Temp），断言：200KB 文档连续 12 键 `getMarkdown` 调用 ≤2 次、平均周期相比基线 19.91ms 显著下降；打开已打开未保存文件保留编辑器内容；新打开文件内容正确且仅一次主 setContent；光标移动 20 次大纲/批注 refresh 计数为 0。`pnpm build` 类型检查与构建通过。

### Task 3: MermaidViewer 缩放/平移/全屏查看与编辑弹窗布局修复

**Files:**
- Create: `src/components/MermaidViewer.vue`
- Modify: `src/components/MermaidView.vue`、`src/components/TutorialModal.vue`、`src/style.css`

**Interfaces:**
- Consumes: Task 1 `parseSvgSize(svg)`。
- Produces: `<MermaidViewer :svg="svg" :inline-max-height="480" :compact="false" />`（内部自管全屏放大弹窗，Props: `svg: string`, `inlineMaxHeight?: number`, `compact?: boolean`）。

- [ ] **Step 1:** 实现 `MermaidViewer.vue`：fit/manual 缩放 0.25–5、显式像素内层画布、`Ctrl/Cmd+wheel` passive:false 锚点缩放并阻止冒泡、拖拽平移、双击图表或点「放大查看」开全屏弹窗（Teleport body，z-index 100，工具栏含 100% 原始尺寸与适应窗口），Esc capture 监听 stopPropagation 只关全屏。
- [ ] **Step 2:** 接入 MermaidView（去掉 `@dblclick="startEdit"`）、修 `.mermaid-edit-head` 与补 `.mermaid-edit-body` grid 样式、编辑预览换用 MermaidViewer（外层 overflow hidden 防双滚动条）；接入 TutorialModal 预览（compact）；清理 `src/style.css` `.mermaid-output` cursor:pointer 并确保 viewer SVG 不被 max-width 压缩。
- [ ] **Step 3:** `pnpm build` 通过；在 Vite 浏览器 CDP 打开教程 Mermaid 页断言渲染出 SVG 且点放大出现 role=dialog、放大后 svg 宽度增大、Esc 关闭后教程弹窗仍在；检查 MermaidView 编辑弹窗（可挂载组件或代码静态验证 + 后续桌面 WebView2 检查）桌面宽度下 `.mermaid-edit-body` 为 grid 两列。

### Task 4: Rust PTY 模块与安全 AI 配置后端

**Files:**
- Create: `src-tauri/src/terminal.rs`
- Modify: `src-tauri/src/ai.rs`、`src-tauri/src/lib.rs`

**Interfaces:**
- Produces Tauri commands（camelCase 参数）：
  - `terminal_create(window: WebviewWindow, state: State<TerminalManager>, id: String, cols: u16, rows: u16, cwd: Option<String>, shell: Option<String>, env: Option<HashMap<String,String>>, cleanupDirs: Option<Vec<String>>) -> Result<(), String>`
  - `terminal_write(state, id: String, dataBase64: String) -> Result<(), String>`
  - `terminal_resize(state, id: String, cols: u16, rows: u16) -> Result<(), String>`
  - `terminal_kill(state, id: String) -> Result<(), String>`
  - PTY 事件：`terminal:data` payload `{ id, dataBase64 }`（base64 字节流）、`terminal:exit` payload `{ id, exitCode: number | null }`，均通过传入的 `window` 定向 emit 到所属窗口。
  - `prepare_codex_session_home(input: AiConfigInput) -> Result<String, String>`
  - `read_ai_cli_status() -> Result<AiCliStatus, String>`（Claude/Codex 的 model/baseUrl/provider/wireApi 与掩码 key）
  - `test_ai_connection(input: AiConfigInput) -> Result<AiTestResult, String>`（`{ ok, status, latencyMs, message }`）
  - `detect_ai_clis() -> Result<Vec<CliToolInfo>, String>`（`{ name, command, installed, version }`）
  - `apply_ai_config(input: AiConfigInput)`（`AiConfigInput` 新增可选 serde default 字段：`wireApi: Option<String>`、`profileId: Option<String>`、`removeApiKey: Option<bool>`，保证旧调用不炸且新调用完整）。

- [ ] **Step 1:** 先写 Rust 失败测试（在 `ai.rs` `#[cfg(test)]` 与 `terminal.rs`）：Claude 合并保留自定义键、清理上次 managed extraEnv 与空核心键、`removeApiKey` 开关、损坏 JSON 不改原文件、ai-managed.json 记录更新；Codex `merge_codex_toml` 保留注释/`[mcp_servers]`/已有自定义 provider、正确写入 `opentypora-<8位>` provider 与 wire_api chat/responses、损坏 TOML 返回 Err 文件不变；`prepare_codex_session_home` 生成隔离 config/auth 且不动真实 home（用可注入 home 参数的纯/内部函数测试）；`cleanupDirs` 白名单校验拒绝非 temp 直属目录与非 `opentypora-codex-` 前缀；连接测试 URL 规则与 key 脱敏 + 本地 TcpListener mock 200/401 测试；真实 PTY 集成测试（创建会话写命令读输出含 marker 与中文 UTF-8 完整解码、env 注入、cleanupDirs 退出清理、kill 退出）。运行 `cargo test` 确认新增测试失败/编译失败。
- [ ] **Step 2:** 实现 `fs_util` 复用、`merge_codex_toml`、`apply_claude_config`/`apply_codex_config` 安全合并与备份+原子写、`ai-managed.json`、`read_ai_cli_status`、`test_ai_connection`（ureq timeout 12s）、`detect_ai_clis`（5s 超时循环 try_wait + kill，登录 shell）、`prepare_codex_session_home`。
- [ ] **Step 3:** 实现 `terminal.rs`（Manager map、shell 选择 PowerShell/cmd/`$SHELL -l`、env 键白名单、reader 线程 base64 `window.emit` 与退出 wait/emit/清理 cleanupDirs、kill_all、初始化清理 >24h 残留 `opentypora-codex-*`）。
- [ ] **Step 4:** `lib.rs` 声明模块、`.manage(TerminalManager::default())`、注册全部命令、删除旧 `run_cli_command`/`resolve_cli_dir` 导出（grep 前端确认 Task 5 会替换，若先保留旧函数不注册也可——为保持 `cargo test` 独立先移除注册并删函数，紧接着 Task 5 改前端），builder 改 `.build()` + `app.run` 在 `RunEvent::Exit` 调 `kill_all()`。跑 `cargo test` 全绿。

### Task 5: 前端 xterm 底部终端与全局快捷键隔离

**Files:**
- Create: `src/utils/terminalHelpers.ts`、`tests/terminalHelpers.test.ts`
- Modify: `src/composables/useTerminal.ts`（重写）、`src/components/TerminalPanel.vue`（重写为内嵌底部面板非模态）、`src/App.vue`（把 TerminalPanel 放到 app-main 与 StatusBar 之间，修改 onKeydown）、`src/components/AiConfigPanel.vue` 或调用点适配（Task 6 完整重写前先保证编译）

**Interfaces:**
- Consumes: Task 4 PTY commands/events、`buildProfileEnv`（Task 1）。
- Produces `useTerminal.ts`: `terminalOpen`（面板是否可见）、`terminalHeight`、`toggleTerminal()`、`openTerminal()`、`closeTerminal()`（隐藏面板不杀会话）、`createTerminalSession(options?: { shell?: 'powershell'|'cmd'|'default', profile?: AiProfile, launch?: 'claude'|'codex' }): Promise<string>`、`sendTextToSession(id: string, text: string)`、`killTerminalSession(id: string)`。

- [ ] **Step 1:** 写 `terminalHelpers.test.ts`（base64 与 UTF-8 中文互转往返无乱码、shell 选项归一化）先失败；实现 `terminalHelpers.ts` 通过。
- [ ] **Step 2:** 实现 `useTerminal.ts` 会话管理：xterm `Terminal` + `FitAddon` + `WebLinksAddon` Map、Tauri `listen` `terminal:data`/`terminal:exit`（注意卸载 unlisten）、`onData` 写 `terminal_write`、ResizeObserver + fit 后 `terminal_resize`、主题随 `isDark` 更新、隐藏用 `v-show` 保活。
- [ ] **Step 3:** 重写 `TerminalPanel.vue`（VS Code 底部面板外观、顶部分隔拖拽条改高度、标签切换、新建下拉或菜单选择 shell/profile、最大化/恢复、隐藏、清屏、trash kill；非 Tauri 显示桌面端专用空态）。
- [ ] **Step 4:** `App.vue` 调整布局与 `onKeydown` 顺序（先 Esc 与 Ctrl+` 切换终端且 preventDefault，再 input/textarea/.xterm 早退，再其他全局快捷键）；检查其他引用 `closeTerminal` 处语义（原来是关弹窗，现在为隐藏面板合理）。跑 `pnpm build` 通过。
- [ ] **Step 5:** 启动 `pnpm tauri dev`（环境变量 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223`）做 WebView2 CDP 联调（若构建成功）：验证真实 PowerShell PTY 启动、执行 `echo`、跨命令 `cd` 状态保持、多标签独立 cwd、Ctrl+C 中断长命令（如 `ping -t 127.0.0.1` 或超时 sleep）、Ctrl+W 不关编辑器标签、关闭应用后子 shell 不残留。若 native 联调环境受限，记录真实阻塞输出并以 Rust PTY 测试兜底。

### Task 6: AI 配置前端面板重构

**Files:**
- Modify: `src/composables/useSettings.ts`（AiProfile 加 `wireApi?`、`extraEnv?` 及 normalize）、`src/composables/useAi.ts`（改为 re-export/包装 `src/utils/aiEnv.ts` 并提供 `AI_PRESETS`）、`src/components/AiConfigPanel.vue`（重写）
- Test: 在 `tests/aiEnv.test.ts` 增补预设/wireApi/extraEnv 合并断言

**Interfaces:**
- Consumes: `apply_ai_config`、`read_ai_cli_status`、`test_ai_connection`、`detect_ai_clis`、`prepare_codex_session_home`（Task 4），`createTerminalSession`（Task 5）。

- [ ] **Step 1:** 扩展 `AiProfile` 字段与 `normalizeAiProfiles` 白名单清洗（wireApi 仅接受 responses/chat，extraEnv 过滤合法键名），aiEnv 合并 extraEnv（受管核心键优先于冲突 extraEnv 防覆盖），单测跑绿。
- [ ] **Step 2:** 重写 `AiConfigPanel.vue`（CLI 状态条含版本徽章与重检、预设新建、编辑表单含 wireApi 下拉与 extraEnv 键值编辑、主按钮「在终端使用此配置」「启动 Claude/Codex」、测试连接状态展示、写入全局确认区带 ANTHROPIC_API_KEY 冲突警告复选框、掩码 PowerShell/Bash 预览与复制）。
- [ ] **Step 3:** `pnpm build`（vue-tsc）通过，并在浏览器模式挂载 SettingsModal AI tab 用 CDP 检查无运行时报错、窄屏布局不破。

### Task 7: 右侧插件活动栏、内联面板与拖拽排序

**Files:**
- Modify: `src/composables/useSettings.ts`（`PluginSettings.order: string[]` 与 normalize）、`src/composables/usePlugins.ts`（重写状态）
- Create: `src/components/PluginDock.vue`
- Modify: `src/components/PluginMarketModal.vue`（精简为纯市场浏览/安装/卸载）、`src/App.vue`（`.app-main` 内 EditorPane 后挂 PluginDock）

**Interfaces:**
- Produces `usePlugins`: `enabledOrderedPlugins` computed、`pluginPanelOpen`、`activeRightPluginId`、`pluginPanelWidth`、`enablePlugin(id)`、`disablePlugin(id)`、`openPlugin(id)`、`toggleRightPlugin(id)`、`closePluginPanel()`、`movePlugin(sourceId, targetId, position)`。

- [ ] **Step 1:** 更新 `PluginSettings` normalize（order 去重字符串）与 `usePlugins`（openPlugin 关闭市场弹窗并打开右侧栏；enablePlugin 追加 order 并打开右侧；disablePlugin 清 enabled/order 并维护 activeRightPluginId）。
- [ ] **Step 2:** 实现 `PluginDock.vue`（右侧 44px rail 可拖拽排序 HTML5 DragEvent dataTransfer MIME `application/x-opentypora-plugin-id`、上下插入指示线、底部固定插件市场按钮、260–480px 可拖宽面板、`KeepAlive` 渲染 Todo/Novel/Calendar、面板菜单上移/下移/停用、窄屏 fixed 浮层避免挤压编辑器）。
- [ ] **Step 3:** 精简 `PluginMarketModal.vue`（去掉内嵌插件组件渲染，安装并启用/打开均关闭弹窗在右侧呈现，卡片提示可在右侧拖动排序）。
- [ ] **Step 4:** `pnpm build` 通过；浏览器 CDP 测启用/打开/排序 drop 更新 order 与 localStorage、停用切换、KeepAlive 状态保留、390px 宽度无溢出。

### Task 8: 重新截取当前软件真实截图

**Files:**
- Modify: `docs/assets/screenshot-dark.jpg`、`screenshot-light.jpg`、`screenshot-source.jpg`
- Create: `docs/assets/screenshot-mindmap.jpg`（必要时 `screenshot-mermaid.jpg`）

- [ ] **Step 1:** 启动 Vite 开发服务器并用 Edge CDP（1600x1000、deviceScaleFactor 1）从 performance resource 拿真实带 query 的模块 URL，载入富 Markdown 示例文档并打开大纲，分别设置软件 dark/light、源码模式截取三张同名覆盖图。
- [ ] **Step 2:** 调用真实导图转换打开思维导图组件并截图存为 `screenshot-mindmap.jpg`；若浏览器环境导图确实打不开，改截软件内真实 Mermaid 渲染图并在官网文案中对应写「图表预览」。用 ViewImage 逐张确认清晰、内容真实、尺寸一致。

### Task 9: Vue 3 SFC 官网工程与共享组件（AppSelect、悬浮分享等）

**Files:**
- Create: `vite.website.config.ts`、`scripts/build-website.mjs`、`site/tsconfig.json`、`site/main.ts`、`site/style.css`、`site/AppShell.vue`、
  `site/index.html`、`site/plugins.html`、`site/guides.html`、`site/composables/useSiteTheme.ts`、
  `site/components/AppSelect.vue`、`SiteHeader.vue`、`SiteFooter.vue`、`ShareWidget.vue`、`ZoomLightbox.vue`、`ShowcaseWindow.vue`、`AppIcon.vue`
- Modify: `package.json` 加 `"build:site": "node scripts/build-website.mjs"`

**Interfaces:**
- Produces `AppSelect` props：`modelValue: string`、`options: Array<{ value: string; label: string; description?: string; group?: string; badge?: string }>`、`placeholder?: string`、`searchable?: boolean`、`ariaLabel?: string`、`size?: 'sm'|'md'`，emit `update:modelValue`。
- Produces `ZoomLightbox` props：`open: boolean`、`imageSrc?: string`、`svg?: string`、`title?: string`，emit `update:open`（支持图片和 SVG 的放大/缩小/拖拽查看，Esc 关闭）。
- Produces `build-website.mjs`：先跑 `vue-tsc --noEmit -p site/tsconfig.json`，再只删除 `docs/assets/site/` 与 `docs/index.html|plugins.html|guides.html`，调用 Vite build 输出到 docs 并校验三个 HTML 含 `./assets/site/` 引用且 registry.json/图片/.nojekyll 未被动。

- [ ] **Step 1:** 写 `vite.website.config.ts`（`root` 绝对 `site/`、`outDir` 绝对 `docs/`、`base:'./'`、`publicDir:false`、`emptyOutDir:false`、三个绝对 input、`assets/site/[name]-[hash]` 文件名）与 `build-website.mjs`。
- [ ] **Step 2:** 写主题 composable 与 `site/style.css` 全套设计 token 与按钮/卡片/窗口/代码块/表单样式（dark 默认、light 完整、无 cursor glow、reveal reduced-motion）。
- [ ] **Step 3:** 实现 `AppSelect.vue`（Teleport body、上下翻转坐标、搜索过滤、键盘循环/Home/End/Enter/Esc、ARIA combobox/listbox、外点关闭）与共享 Header/Footer/ShareWidget/ZoomLightbox（ShareWidget 迁移原 interactive.js 22 条文案与分享 URL，分组分段按钮）。
- [ ] **Step 4:** `pnpm build:site` 类型检查与构建跑通（先用占位页面，随后 Task 10/11 填页面）。

### Task 10: 首页、插件市场与打字炫酷演示 Vue 实现

**Files:**
- Create: `site/pages/HomePage.vue`、`site/pages/PluginsPage.vue`、`site/components/SyntaxDemo.vue`、`GalleryViewer.vue`、`DownloadSection.vue`、`QuickStart.vue`、`site/utils/releaseClient.ts`、`site/utils/markdownRenderAsync.ts`（处理 KaTeX/Mermaid 异步渲染）、`site/data/syntaxDemos.ts`
- Modify: `site/main.ts`（按 data-page 挂载对应页面并插入 favicon link、清理构建后删除旧 `docs/app.js`、`docs/interactive.js`、`docs/style.css`）

**Interfaces:**
- Consumes: `markdownDemo.ts`（Task 1）、`AppSelect`、`ShowcaseWindow`、`ZoomLightbox`（Task 9）。

- [ ] **Step 1:** 实现 `HomePage.vue`：Hero 固定两行 H1（无打字）、版本 pill 静态 v0.8.0、OS 自动识别下载主按钮、ShowcaseWindow 固定比例切换；`#features` 6 张精炼卡；`#demo` `SyntaxDemo.vue`；`#preview` `GalleryViewer.vue`；`#workflow` AI/终端双栏卡链接 `guides.html#ai-terminal`；`#download` `DownloadSection.vue`；`#start` `QuickStart.vue`。不放 Star 趋势、教程推荐区块、底部分享区块。
- [ ] **Step 2:** 实现 `SyntaxDemo.vue` 炫酷固定舞台（430px/360px 固定 height、token 高亮 + 光标 + 进度条、AppSelect 搜索 22 项 + 分组 chips、重播/暂停/自动连播默认关、首次入视口播放一次；公式动态 import katex 真渲染、Mermaid 与 swimlane 动态 import mermaid 真渲染并可 ZoomLightbox 放大、图片用真实本地图、自由编辑模式、reduced-motion 直接全文）。
- [ ] **Step 3:** 实现 `PluginsPage.vue`（搜索 + AppSelect 分类 + 修正后的插件卡布局 + `#extensions` 两张扩展卡默认链仓库 README、仅 latest release 真含 zip 才显示下载直链 + 安装三步与贡献卡）。
- [ ] **Step 4:** 跑 `pnpm build:site` 通过，并在本地 HTTP 服务测 `docs/` 生产产物（固定 H1 与舞台高度断言、select 数量为 0、AppSelect 键盘/搜索/外点、悬浮分享视口内、KaTeX/Mermaid 真渲染与 XSS 安全、下载 mock 成功/失败回退、插件搜索分类、无 Star/community/share 区块）。

### Task 11: 教程中心 Vue 页面承接文档细节

**Files:**
- Create: `site/pages/GuidesPage.vue`、`site/data/guides.ts`、`site/components/CodeBlock.vue`
- Modify: `site/main.ts`

**Interfaces:**
- Produces `guides.ts` 导出 `guideChapters`（id/title/sections[{id,title,blocks}]），锚点包含 `software`、`install`、`writing`、`themes`、`mindmap`、`plugins-guide`、`sync`、`ai-terminal`、`markdown`、`mermaid`、`build`。

- [ ] **Step 1:** 编写结构化 `guides.ts` 与 `GuidesPage.vue`：单栏页头、桌面 sticky 侧栏 scrollspy + 全章节同时渲染（不隐藏 pane）、窄屏 AppSelect 分组小节跳转、`#markdown` 与 `#/markdown` hash 兼容、CodeBlock 复制与 `.table-scroll` 表格容器；内容覆盖 README 迁出的核心实用细节（含右侧插件栏、AI 会话注入/全局写入与 PTY 终端快捷键、Mermaid 放大查看说明、自研 10 步路线与工程命令）。
- [ ] **Step 2:** `pnpm build:site` 跑通并在生产产物上验证全部章节可见、hash 定位、移动端 AppSelect 与表格无横向溢出。

### Task 12: 精简 README、扩写仓库 Wiki 13 篇并交叉校验

**Files:**
- Modify: `README.md`（精简至 ~120 行）、`wiki/` 现有 12 个文件（11 正文 + `_Sidebar.md`）
- Create: `wiki/Appearance-and-Themes.md`、`wiki/Export-and-Images.md`

- [ ] **Step 1:** 写 README（≤3 徽章、新截图相对引用 `docs/assets/screenshot-dark.jpg`、官网/教程/仓库内 wiki 链接、7 条核心亮点、平台简表、4 行源码命令、文档导航表含 Mermaid-Guide 等 13 篇、License/贡献），不含 Star History 或失效 `/wiki` 链接。
- [ ] **Step 2:** 按 spec 7.2 扩写 13 个正文页与 `_Sidebar.md`（13 链接分组），迁入 README 全部细节并新增右侧插件栏、新 AI 工作流与 PTY 终端、Mermaid 放大查看、Wiki 命令（`pnpm test:unit`、`cargo test`、`pnpm build`、`pnpm build:site`）；版本示例不误导 0.9.0 已公开发布。
- [ ] **Step 3:** 跑链接检查脚本（Node 遍历 README/wiki/guides.ts 中 `./wiki/*.md` 与 wiki 内相对 `(PageName)` 链接，确认目标文件均存在），grep 确认无 `github.com/dby321/openTypora/wiki` 失效链接。

### Task 13: 全量测试、桌面 WebView2 联调、官网视觉审查与提交推送

**Files:**
- Modify: 验证过程中发现的问题修复

- [ ] **Step 1:** 全量自动测试：`pnpm test:unit`、`cd src-tauri && cargo test`、`pnpm build`、`pnpm build:site`、`node scripts/validate-plugins.mjs`，记录所有输出并全部通过。
- [ ] **Step 2:** 官网生产产物 CDP 矩阵测试（1440/1024/768/390，dark/light，三页）：无横向溢出/控制台错/本地 404；固定 H1 与 demo 高度；0 个原生 select；悬浮分享完整在视口内；导航一致、active 正确、手机菜单可用、教程页 GitHub 图标在；教程全部章节可见且锚点正常。保存截图并用 ViewImage 逐张目视检查美观度，发现排版问题立即修正后重跑。
- [ ] **Step 3:** 桌面端 `pnpm tauri dev` + WebView2 CDP 联调（PTY 终端真实交互、AI 面板、右侧插件栏拖拽、Mermaid 放大与编辑弹窗双列），记录验证结果；若某项原生环境限制确实无法自动化，如实记录已通过的 Rust 测试与构建证据。
- [ ] **Step 4:** 用 requesting-code-review 或 verification-before-completion skill 检查证据；确认 `git status` 变更范围符合预期（无残留调试临时文件、旧 `docs/app.js` 等已清理）。
- [ ] **Step 5:** 用户已授权全部通过后提交并推送 main：按路径 `git add` 业务改动并 `git commit`（可分 2–3 个清晰语义 commit 或一个完整 feat commit），推送到 `origin main`（直连失败加代理参数），查询 GitHub Pages/Actions 状态确认官网构建部署成功。