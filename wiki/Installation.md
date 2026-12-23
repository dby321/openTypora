# 安装与平台

## 桌面端安装包

前往 [GitHub Releases 最新正式版](https://github.com/dby321/openTypora/releases/latest) 下载对应平台的安装包（文件名中的 `版本号` 以实际 Release 为准）：

| 平台 | 常见产物名称 | 说明 |
| --- | --- | --- |
| Windows x64 | `openTypora_<版本>_x64-setup.exe` 或 `openTypora_<版本>_x64_en-US.msi` | 优先选 NSIS `setup.exe`；企业环境可用 MSI |
| macOS 通用 | `openTypora_<版本>_universal.dmg` | Universal 包同时支持 Intel 与 Apple Silicon |
| Linux x64 | `openTypora_<版本>_amd64.deb` / `openTypora_<版本>_amd64.AppImage` | Debian/Ubuntu 用 `.deb`，其他发行版可用免安装 AppImage |

> Draft（草稿）状态的预发布版本不会出现在 Releases 首页，请以下载页的正式 Latest 版本为准。

### 首次运行系统提示

安装包未购买商业代码签名证书，首次打开可能遇到系统安全提示：

- **Windows**：SmartScreen 提示「Windows 已保护你的电脑」时，点击「更多信息」→「仍要运行」。
- **macOS**：若提示「无法打开，因为无法验证开发者」，可在「系统设置 → 隐私与安全性」中点击「仍要打开」，或按住 Control 点击应用图标选择「打开」。仍被拦截时可在终端执行 `sudo xattr -dr com.apple.quarantine /Applications/openTypora.app`（路径以实际安装位置为准）。
- **Linux AppImage**：下载后执行 `chmod +x openTypora-*.AppImage` 再双击运行；若系统缺少 WebKitGTK 运行库，请按发行版文档安装（如 `libwebkit2gtk-4.1-0`）。

### 自动更新检查

软件启动时或手动点击「检查更新」会访问 GitHub Releases API（每天最多自动检查一次），展示新版本号、更新说明和下载页链接；下载与安装仍由用户在浏览器中确认完成。

## 扩展版本

### IntelliJ IDEA 插件

- 若对应 Release 页面提供 `openTypora-idea-plugin-<版本>.zip`，可直接下载；也可在仓库根目录运行 `node scripts/build-idea-plugin.mjs` 从源码打包。
- 安装：IDEA 中打开 **Settings → Plugins → ⚙ → Install Plugin from Disk…**，选择 zip 后重启 IDEA。
- 用法：在项目树文件或编辑器右键选择「在 openTypora 中打开」，或在 **Tools** 菜单选择「设置 openTypora 路径…」指定可执行文件路径；也可以通过环境变量 `OPENTYPORA_PATH` 指定。

### 浏览器扩展（Chrome / Edge，Manifest V3）

- 若对应 Release 页面提供 `openTypora-browser-extension-<版本>.zip`，下载解压；或在仓库根目录运行 `node scripts/build-browser-extension.mjs` 生成扩展目录。
- 安装：浏览器打开 `chrome://extensions`（Edge 为 `edge://extensions`），右上角开启「开发者模式」，点击「加载已解压的扩展程序」并选择解压目录。
- 用法：点击工具栏图标或按 `Ctrl+Shift+Y` 在新标签页打开 Markdown 编辑器，支持 Mermaid、代码块高亮、内置教程和插件市场。
- 差异：浏览器沙箱内不支持本地系统文件直接读写、集成 PTY 终端、AI CLI 全局配置写入与桌面 WebDAV 后台同步等桌面专属能力。

## 从源码运行

环境要求：

- Node.js 18+（推荐 20 LTS 或更高）、pnpm
- Rust 稳定版（`rustup` 安装）与 Cargo
- Windows：WebView2 Runtime（Win10/11 一般自带）与 Visual Studio Build Tools（MSVC C++ 工作负载）
- macOS：Xcode Command Line Tools
- Linux：WebKitGTK、libappindicator / ayatana-appindicator、librsvg 等 Tauri 2 系统依赖

~~~bash
git clone https://github.com/dby321/openTypora.git
cd openTypora
pnpm install
pnpm tauri dev
~~~

打包正式安装包：`pnpm tauri build`，产物位于 `src-tauri/target/release/bundle/`。
