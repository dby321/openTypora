# AI 配置与内置终端

## AI 配置（类似 CC Switch）

在「设置 → AI 与终端」中管理多个 AI 服务配置（Claude Code、Codex CLI、OpenAI 兼容）：

- 新建 / 删除 / 切换当前配置，保存名称、Base URL、API Key、模型
- 预览并复制 PowerShell / Bash 环境变量命令
- 一键写入本机 CLI 配置：
  - Claude Code：`~/.claude/settings.json` 的 `env` 字段
  - Codex：`~/.codex/auth.json` 与 `~/.codex/config.toml`
  - OpenAI 兼容：`~/.opentypora/ai/openai.json`
  - 写入前自动备份为 `.opentypora.bak`

API Key 仅保存在本机设置中，请勿分享设置文件。

## 内置终端

工具栏终端图标或命令面板打开终端面板：

- 执行本地 CLI 命令，自动注入当前生效 AI 配置的环境变量
- 选择工作目录，支持 `cd` 切换目录
- 命令历史（↑ / ↓）、快捷命令、复制输出、清屏（Ctrl+L）、Esc 关闭
- 终端功能仅在桌面端可用
