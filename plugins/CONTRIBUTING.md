# 贡献插件

openTypora 的插件市场采用 **GitHub Pull Request + JSON 注册表（Manifest）** 的方式贡献插件：

- 官方维护 `docs/plugins/registry.json` 作为唯一注册表，官网插件市场页面直接读取它展示
- 内置插件市场内置官方插件；社区插件审核合并后同步到官网与客户端目录
- 不采用 npm 自动安装或远程执行任意脚本的方式，所有插件源码必须公开可审计

## 贡献流程

1. Fork 本仓库并新建分支
2. 在 `plugins/<plugin-id>/` 下添加插件源码、README 与截图（如适用）
3. 参考 `plugins/template/plugin.json` 编写插件清单，将条目添加到 `docs/plugins/registry.json` 的 `plugins` 数组
4. 运行校验脚本：

```bash
node scripts/validate-plugins.mjs
```

5. 提交 Pull Request，说明插件功能、权限用途与测试方式

## Manifest 字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 全局唯一的小写字母 / 数字 / 连字符 id |
| `name` | 是 | 插件显示名称 |
| `version` | 是 | 语义化版本，如 `1.0.0` |
| `author` | 是 | 作者或团队名称 |
| `category` | 是 | 分类，如 效率 / 阅读 / 生活 / 开发 |
| `tags` | 是 | 用于下拉搜索的关键词数组 |
| `icon` | 是 | openTypora 内置图标名（如 `puzzle`、`checklist`、`calendar`、`book-open`） |
| `summary` | 是 | 一句话简介 |
| `description` | 是 | 详细说明 |
| `features` | 是 | 功能要点数组 |
| `permissions` | 是 | 权限声明，如 `localStorage`、`file-read`、`network` |
| `entry` | 否 | 插件入口文件（相对仓库根目录） |
| `homepage` | 否 | 插件主页或仓库地址 |
| `install` | 是 | 安装方式说明 |

## 审核原则

- 插件必须开源、可审计，不包含混淆代码
- 不得在未明确告知的情况下上传用户文档、API Key 或隐私数据
- 需要网络、文件读取等敏感权限时必须在 `permissions` 中声明并在 README 说明用途
- 优先鼓励与编辑器增强相关的插件：TODO、阅读、日历、写作辅助、导出转换、数据可视化等

维护者合并后，插件会出现在官网插件市场页面，并在后续版本的内置插件市场目录中同步展示。
