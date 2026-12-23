# AI 配置与集成 PTY 终端

「设置 → AI 与终端」面向程序员工作流设计，核心原则：**日常推荐「会话隔离注入」直接拉起 CLI，只有明确需要时才写入全局配置文件**；内置终端是真实操作系统伪终端（PTY），不是模拟输出框。

## AI 多配置管理

支持三类配置：Claude Code、Codex CLI、通用 OpenAI 兼容服务。

- **内置服务商预设**：Anthropic、OpenAI、DeepSeek、Moonshot Kimi、阿里云 DashScope（通义千问）、OpenRouter、Ollama 本地服务。选择预设自动填充 Base URL、推荐模型与 wireApi。
- **字段说明**：名称、Base URL、API Key、模型（model）、Codex 接口协议 `wireApi`（`responses` 或 `chat`；自定义中转站默认 `chat` 兼容性更好，OpenAI 官方默认 `responses`）、额外环境变量 `extraEnv`（键值对行）。
- **环境变量合并规则**：自定义 `extraEnv` 中合法键先注入，核心的 `ANTHROPIC_BASE_URL` / `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_MODEL` 或 `OPENAI_*` 等键由当前配置核心字段生成，避免误写冲突。也可勾选移除 API Key 以测试不携带鉴权的本地服务。
- **CLI 状态与安装检测**：面板顶部只读展示本机 `~/.claude/settings.json`、`~/.codex/config.toml` 是否存在与关键摘要（API Key 自动打码，解析错误明确提示），并后台检测 `claude --version` 与 `codex --version`（Unix 下通过登录 Shell 执行以获取完整 PATH，超时 6 秒）。
- **测试连接**：请求服务商模型列表接口（自动处理 Base URL 尾部斜杠与 `/v1` 路径规则），超时 12 秒；返回状态码、延迟与错误原因，错误文本中的 API Key 会被自动脱敏替换为 `***`。
- **环境变量预览**：可预览 PowerShell（`$env:XXX="..."`）与 Bash（`export XXX='...'`）命令片段（引号、`$`、反引号等特殊字符已正确转义）；预览区默认显示掩码 Key，「复制真实环境变量」才复制含真实 Key 的完整命令，请谨慎粘贴到公共位置。

## 会话隔离注入 vs 写入全局配置

| 方式 | 作用范围 | 是否修改全局文件 | 适用场景 |
| --- | --- | --- | --- |
| 在终端使用此配置 / 启动 claude / 启动 codex | 仅新开的这一个终端 PTY 会话 | 否（Codex 使用临时隔离目录） | 多项目切换不同 Key / 中转站，最安全推荐 |
| 写入 Claude 全局 | `~/.claude/settings.json` | 是（先备份） | 希望系统里所有终端默认走该配置 |
| 写入 Codex 全局 | `~/.codex/auth.json` 与 `config.toml` | 是（先备份） | 希望全局 codex 命令默认走该配置 |
| OpenAI 兼容配置导出 | `~/.opentypora/ai/openai.json` | 仅独立配置档案 | 给支持读取该档案的脚本使用 |

### Claude 会话注入

点击「启动 claude」会在底部 PTY 终端新开一个会话，并在该进程环境中注入当前配置的 Base URL、Token、Model 与 `extraEnv`，直接运行 `claude` 命令；不会改动 `~/.claude/settings.json`。系统默认配置与临时会话可以同时并存。

### Codex 会话注入（隔离 CODEX_HOME）

Codex 进程启动时读取环境变量与 `CODEX_HOME` 下的配置：

1. openTypora 在系统临时目录创建形如 `opentypora-codex-XXXXXX` 的专属临时目录。
2. 把用户全局 `~/.codex/config.toml` 合并进临时 `config.toml`（保留你的 `mcp_servers` 与沙箱配置），写入当前会话选中的 provider、Base URL、模型与 `wire_api`，并生成临时 `auth.json`。
3. 仅在该 PTY 会话中把 `CODEX_HOME` 指向此目录后启动 `codex`；你真实的 `~/.codex` 不被改动。
4. 终端会话结束或软件退出时自动删除该临时目录；后端对清理路径有严格白名单校验（只允许系统临时目录下且以 `opentypora-codex-` 开头的目录），不会误删其他目录。

### 安全写入全局配置的保护措施

- **先强制备份**：写入任何已有文件前先复制为同目录 `.opentypora.bak`；备份失败则中止写入。
- **原子写入**：先写同目录临时文件再 rename 覆盖，避免中途失败留下半个文件。
- **损坏拒绝写**：若原配置文件 JSON / TOML 语法损坏，直接报错并中止，不会覆盖你原有的内容。
- **Claude 合并保留非托管键**：结构化 JSON 合并保留 `statusLine`、`permissions` 等原有字段；通过 `~/.opentypora/ai-managed.json` 记录上次由 openTypora 写入的 `extraEnv` 键，下次删掉这些额外环境变量并保存时能正确清理旧键。
- **ANTHROPIC_API_KEY 冲突提示**：若配置中存在与 `ANTHROPIC_AUTH_TOKEN` 冲突的 `ANTHROPIC_API_KEY`，面板给出提示与勾选处理项。
- **Codex TOML 注释保留**：使用 `toml_edit` 语法树合并，保留注释、`[mcp_servers]` 与其他 provider；openTypora 写入的 provider 使用独立的 `opentypora-<随机8位>` 键名，不会覆盖官方默认 provider。

API Key 保存在本机应用设置中，请勿把设置文件或截图外发。

## VS Code 风格集成 PTY 终端

底部终端基于 **Rust portable-pty（Windows ConPTY / Unix PTY）+ xterm.js** 实现，支持交互式 Shell、ANSI 颜色、光标控制序列与全屏 TUI 程序。

### 打开与关闭

- **全局快捷键 `Ctrl+反引号`**（`Ctrl` + 数字 1 左侧的反引号键）：随时显示或隐藏底部终端面板，即使光标正在正文输入也能触发。
- 也可点击工具栏终端图标或命令面板打开。

### Shell 与多会话

- **默认 Shell**：Windows 为 Windows PowerShell（`-NoLogo`），也可切换 `pwsh` 或 `cmd.exe`；macOS / Linux 使用环境变量 `SHELL`（如 zsh、bash）加 `-l` 登录模式启动，确保加载你的 `PATH` 与别名配置，从图形界面启动也能找到 nvm / Homebrew 下的 `claude`、`codex`。
- **多标签独立**：点击「+ 新建」或顶部 Shell 下拉可同时开启多个会话，每个会话拥有独立的当前目录（cwd）与环境变量，互不干扰；新会话默认继承当前工作区或最近会话目录。
- **顶部工具栏**：Shell 选择、AI 配置档案选择、「+ 新建」、「Claude」「Codex」一键拉起按钮，以及选择工作目录（文件夹图标）、最大化 / 还原面板、隐藏面板按钮。
- **底部标签页**：显示各会话名称与状态；会话进程退出后标签自动清理，关闭单个标签即终止对应 Shell 进程。

### 交互与快捷键细节

- **真交互输入**：按键直接发给 PTY，支持 Tab 补全、上下方向键翻命令历史、`vim` / `python` / `ssh` 等交互式程序；输出按字节流传给 xterm，跨数据包的 UTF-8 中文不会乱码。
- **`Ctrl+C` 智能处理**：终端内有选中文字时执行复制；无选中内容时向 PTY 发送真正的中断信号（Windows 兼容 ConPTY Win32 Input Mode 发送 Ctrl+C 控制序列，可立即停止正在运行的 `ping`、`npm run dev` 或卡住的长命令，不会排在普通输入队列后面）。
- **复制粘贴**：`Ctrl+Shift+C` 复制选区，`Ctrl+Shift+V` 从剪贴板粘贴到终端；终端内的 URL 渲染为可点击链接。
- **不误触编辑器**：终端聚焦时，`Ctrl+W` 不会关闭编辑器标签页、`Ctrl+F` / `Ctrl+S` 不会触发全局查找或保存文档；`Ctrl+反引号` 在终端内按一次只切换一次面板。
- **尺寸自适应**：拖动终端顶部的拖拽条调整高度；窗口或面板尺寸变化时自动同步 PTY 行列数（`ResizePseudoConsole` / `TIOCSWINSZ`），vim、htop 等全屏程序不会错行。
- **隐藏不杀进程、退出全清理**：点「隐藏」或按 `Ctrl+反引号` 只是收起面板，后台正在运行的开发服务器继续运行，下次展开原样恢复。退出整个应用时，后端统一终止所有子进程、关闭 PTY 句柄并清理临时 `CODEX_HOME` 目录。
