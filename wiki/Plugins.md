# 插件市场与插件开发

## 应用内插件市场

点击工具栏拼图图标或命令面板「打开插件市场」，可搜索、按分类下拉筛选、安装 / 停用 / 打开插件。

官方内置插件：

| 插件 | 功能 |
| --- | --- |
| TODO 清单 | 待办增删改、状态筛选、清除已完成、一键插入文档 Markdown 任务列表 |
| 看小说 | 本地 TXT 章节自动识别、目录切换、字号调节、阅读进度记忆、示例小说 |
| 日历 | 月视图、按日期添加 / 删除日程、圆点标记、本地持久化 |

## 官网插件市场

https://dby321.github.io/openTypora/plugins.html 从 `docs/plugins/registry.json` 动态渲染，支持搜索与分类下拉筛选。

## 贡献插件的方式

采用 **GitHub Pull Request + JSON Manifest 注册表**：

1. Fork 仓库，在 `plugins/<plugin-id>/` 添加源码与 README
2. 参考 `plugins/template/plugin.json` 编写清单，并添加到 `docs/plugins/registry.json`
3. 运行 `node scripts/validate-plugins.mjs` 校验
4. 提交 Pull Request，由维护者审核权限与源码后合并

详见仓库 `plugins/CONTRIBUTING.md`。
