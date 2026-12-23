# 安装与平台

## 桌面端安装包

从 [GitHub Releases](https://github.com/dby321/openTypora/releases/latest) 下载对应平台安装包：

| 平台 | 文件 |
| --- | --- |
| Windows | `openTypora_0.9.0_x64-setup.exe`、`openTypora_0.9.0_x64_en-US.msi` |
| macOS | `openTypora_0.9.0_universal.dmg`、`openTypora_0.9.0_universal.app.tar.gz` |
| Linux | `openTypora_0.9.0_amd64.deb`、`openTypora_0.9.0_amd64.AppImage`、`openTypora-0.9.0-1.x86_64.rpm` |

安装包未做代码签名，首次运行如被系统提示请选择「仍要打开」。

## 扩展版本

- **IntelliJ IDEA 插件**：下载 `openTypora-idea-plugin-0.9.0.zip`，在 IDEA 中通过 Settings → Plugins → Install Plugin from Disk 安装；在项目树或编辑器右键即可「在 openTypora 中打开」，可通过 Tools → 设置 openTypora 路径… 或 `OPENTYPORA_PATH` 指定可执行文件。
- **浏览器插件（Chrome / Edge）**：下载 `openTypora-browser-extension-0.9.0.zip`，解压后在 `chrome://extensions` 开启开发者模式并「加载已解压的扩展程序」；点击图标或按 `Ctrl+Shift+Y` 打开编辑器新标签页。桌面专属的文件读写与终端能力在浏览器中不可用。

## 从源码运行

需要 Node.js 18+、pnpm、Rust 工具链；Windows 另需 WebView2 与 MSVC C++ 生成工具。

```bash
pnpm install
pnpm tauri dev
```
