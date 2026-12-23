# openTypora IntelliJ IDEA 插件

在 IntelliJ IDEA 中通过右键菜单或 Tools 菜单，把当前 Markdown 文件交给 openTypora 打开与编辑。

## 功能

- 项目视图 / 编辑器右键菜单：在 openTypora 中打开
- Tools 菜单：在 openTypora 中打开 / 设置 openTypora 路径…
- 可执行文件路径保存在 IDE 本机偏好设置中，也支持 `OPENTYPORA_PATH` 环境变量或 PATH 中的 openTypora

## 安装

发布 Release 中提供 `openTypora-idea-plugin-0.9.0.zip`：在 IDEA 的 Settings → Plugins → 齿轮菜单 → Install Plugin from Disk… 选择该 zip 即可。需要 IntelliJ Platform 2022.3+（Java 17 运行时）。

## 构建

正常开发构建（需要 JDK 17 与网络下载 IntelliJ Platform SDK）：

```bash
cd idea-plugin
gradle buildPlugin
```

在缺少 IntelliJ SDK 的环境下，仓库提供轻量打包脚本（使用本机 JDK 与 API stub 编译，仅编译期使用、不会打进 jar）：

```bash
node scripts/build-idea-plugin.mjs
```

产物位于 `release-artifacts/openTypora-idea-plugin-0.9.0.zip` 与同目录 jar。
