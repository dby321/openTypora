# openTypora 浏览器插件（Chrome / Edge）

基于 openTypora 的 Web 构建打包的 Manifest V3 浏览器扩展：点击工具栏图标或按 `Ctrl+Shift+Y` 在新标签页打开 openTypora Markdown 编辑器；也支持页面右键菜单打开。

## 功能

- 完整 Markdown 所见即所得编辑、源码模式、大纲、查找替换
- Mermaid 图表与弹窗源码编辑（含实时预览）
- 代码块左上角语言标签、右键菜单、斜杠命令
- 内置 Markdown / Mermaid 教程（17 种图表、下拉搜索）
- 插件市场（TODO 清单、看小说、日历，数据保存在浏览器本地）
- 界面与桌面端一致：主题、明暗模式、批注、XMind 预览等
- 浏览器端不提供本地文件系统读写、内嵌终端与 CLI 配置写入等桌面专属能力

## 安装（开发者模式加载）

1. 在仓库根目录执行 `node scripts/build-browser-extension.mjs` 生成构建目录（脚本同时产出 Release zip）
2. 打开 Chrome / Edge 的 `chrome://extensions` 或 `edge://extensions`
3. 开启「开发者模式」，点击「加载已解压的扩展程序」
4. 选择本目录下的 `unpacked/`（打包脚本生成）或解压 Release 中的 zip

## 从源码打包

```bash
node scripts/build-browser-extension.mjs
```

产物：

- `browser-extension/unpacked/`（可直接加载的未打包目录）
- `release-artifacts/openTypora-browser-extension-0.9.0.zip`（用于发布的压缩包）
