export interface GuideBlock {
  type: 'html' | 'code' | 'table' | 'callout' | 'roadmap' | 'list'
  html?: string
  text?: string
  code?: string
  lang?: string
  headers?: string[]
  rows?: string[][]
  cards?: Array<{ title: string; text: string }>
}

export interface GuideSection { id: string; title: string; blocks: GuideBlock[] }
export interface GuideChapter { id: string; title: string; sections: GuideSection[] }

const tick = String.fromCharCode(96)
const f3 = tick.repeat(3)

export const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: 'software',
    title: '软件使用指南',
    sections: [
      {
        id: 'install',
        title: '安装与扩展版本',
        blocks: [
          { type: 'html', html: '<p>从 <a href="index.html#download">下载页</a> 或 GitHub Releases 获取桌面安装包。Windows 提供 NSIS（<code>.exe</code>）与 MSI，macOS 提供 Universal DMG，Linux 提供 <code>.deb</code>、<code>.AppImage</code> 与 <code>.rpm</code>。安装包未做代码签名，Windows 首次运行选择「仍要运行」，macOS 可右键应用选择「打开」。</p>' },
          { type: 'list', html: '<ul><li><strong>版本说明</strong>：官网下载按钮静态兜底当前公开正式版直链，并在联网时自动同步 Releases 中最新已发布的版本与资产。</li><li><strong>IDEA 插件与浏览器扩展</strong>：安装步骤与入口见 <a href="plugins.html#extensions">插件市场 · 扩展版本</a>，仓库内 <code>idea-plugin</code> 与 <code>browser-extension</code> 目录的 README 提供源码构建说明。</li><li><strong>首次使用</strong>：工具栏「使用教程」内置 Markdown 与 17 种 Mermaid 示例，支持下拉搜索、复制与一键插入文档。</li></ul>' },
          { type: 'code', lang: 'bash', code: 'git clone https://github.com/dby321/openTypora.git\ncd openTypora\npnpm install\npnpm tauri dev\n# 打包安装包：pnpm tauri build' },
        ],
      },
      {
        id: 'writing',
        title: '写作、语法与批注',
        blocks: [
          { type: 'html', html: '<p>openTypora 是 Typora 风格的所见即所得编辑器：输入 <code># </code>、<code>**</code>、<code>- </code> 或 <code>&gt; </code> 等语法即刻排版，光标原位保留，无需左右分栏预览。按 <code>Ctrl+/</code> 或点击工具栏「源码」可切换源码视图，支持行号开关、自动换行、Tab / Shift+Tab 缩进与 <code>Ctrl+G</code> 跳转行。</p>' },
          { type: 'table', headers: ['能力', '说明与快捷方式'], rows: [
            ['表格与任务', '可视化表格支持列宽拖拽、增删行列、合并/拆分单元格与表头切换；支持待办任务复选框。'],
            ['公式与图表', 'KaTeX 行内公式与块级公式，点击公式编辑 LaTeX；Mermaid 代码块渲染流程图、时序图、泳道图等。'],
            ['代码与语言标签', '代码块左上角常显语言标签，支持语言切换与一键复制代码。'],
            ['批注 CriticMarkup', '选中文字点工具栏批注或 Ctrl+Alt+M 添加；正文保存为 {>>内容<<}，也可用 {>>@./notes/review.md<<} 引用相对路径文件并同步保存。'],
            ['目录与脚注', '独立一行输入 [toc] 生成可点击目录；[^1] 引用与 [^1]: 定义支持跳转；YAML Front Matter 独立面板编辑。'],
            ['行内格式', '粗体、斜体、下划线、删除线、高亮 ==text==、上标 ^x^、下标 ~x~、链接与行内代码。'],
            ['智能输入', '智能标点、括号引号自动配对、Emoji 短代码均可在设置中独立开关。'],
            ['链接弹窗', '主题一致的插入/编辑超链接弹窗，支持文字、地址补全与移除链接。'],
          ] },
        ],
      },
      {
        id: 'editing',
        title: '多标签、查找与大纲',
        blocks: [
          { type: 'html', html: '<ul><li><strong>多标签与未保存保护</strong>：多文档标签页编辑，关闭未保存标签或退出应用时二次确认，避免内容丢失。</li><li><strong>自动保存与恢复</strong>：按可配置间隔自动保存已命名文档；未命名草稿与上次会话自动保留，异常退出重启后恢复。</li><li><strong>大纲与侧栏</strong>：自动提取 H1–H6 标题生成侧边栏大纲，代码块内的 # 不会误识别；「最近」持久保存最近文件；「文件」支持工作区文件夹树浏览、刷新与新建文档。</li><li><strong>查找替换</strong>：Ctrl+F 查找、Ctrl+H 替换，支持全部匹配高亮、区分大小写、全词匹配、正则表达式、上一个/下一个、替换当前与全部替换。</li><li><strong>快速打开与命令面板</strong>：Ctrl+P 快速切换标签和最近文件，Ctrl+Shift+P 搜索并执行任意命令。</li><li><strong>右键菜单与斜杠命令</strong>：编辑区右键提供格式、列表、批注与剪贴板操作；输入 <code>/</code> 打开斜杠联想菜单，支持关键词筛选、↑/↓ 选择、Enter/Tab 插入、Esc 关闭。</li><li><strong>插入图片</strong>：支持网络 URL 与本地文件；本地图片自动复制到同级 <code>assets</code> 目录；可直接粘贴或拖拽图片；双击图片打开缩放预览灯箱。</li></ul>' },
        ],
      },
      {
        id: 'themes',
        title: '主题、专注与快捷键',
        blocks: [
          { type: 'html', html: '<p>内置 <strong>36 套主题</strong>（默认、GitHub、羊皮纸、北欧、日光、樱花、海洋、森林、德古拉、莫诺凯、东京夜、猫布奇诺、复古暖色、赛博朋克、蒸汽波、复古报纸等），每套均有浅色/深色版本，支持按名称搜索与跟随系统明暗。支持编辑器字号（12–26px）、编辑区宽度（窄/适中/宽/铺满）与自定义 CSS 实时生效。</p><p><strong>专注模式</strong>突出当前段落；<strong>打字机模式</strong>让光标保持在中部。支持只读、全屏（F11）、界面缩放与多窗口（Ctrl+Shift+N）。窄窗口下侧边栏自动变抽屉、工具栏可横向滑动。</p>' },
          { type: 'table', headers: ['功能', '快捷键'], rows: [
            ['新建标签 / 新建窗口', 'Ctrl+N / Ctrl+Shift+N'],
            ['打开 / 保存 / 另存为', 'Ctrl+O / Ctrl+S / Ctrl+Shift+S'],
            ['关闭标签页', 'Ctrl+W'],
            ['切换源码模式', 'Ctrl+/'],
            ['查找 / 替换', 'Ctrl+F / Ctrl+H'],
            ['快速打开 / 命令面板', 'Ctrl+P / Ctrl+Shift+P'],
            ['添加批注', 'Ctrl+Alt+M'],
            ['跳转行', 'Ctrl+G（源码模式）'],
            ['全屏 / 缩放重置', 'F11 / Ctrl+0'],
            ['显隐集成终端', 'Ctrl+反引号'],
          ] },
        ],
      },
      {
        id: 'export-images',
        title: '导出与复制',
        blocks: [
          { type: 'html', html: '<ul><li><strong>多格式导出</strong>：导出带样式/无样式 HTML、Word（<code>.docx</code>）、Markdown、纯文本，或通过系统打印导出 PDF。HTML 导出会渲染公式、Mermaid、脚注与目录。</li><li><strong>PDF 精细设置</strong>：支持 A4 / A3 / A5 / Letter / Legal 纸张、纵横向、页边距预设与自定义毫米值、打印背景色，并优化标题与代码块/表格分页。</li><li><strong>复制与状态栏</strong>：支持复制为 Markdown、HTML 或纯文本；底部状态栏显示保存状态、路径与当前模式。</li></ul>' },
        ],
      },
      {
        id: 'mindmap',
        title: '思维导图与 XMind',
        blocks: [
          { type: 'html', html: '<p>内置 XMind 风格思维导图编辑器，可打开、编辑并保存 <code>.xmind</code> 文件：</p><ul><li><strong>结构与布局</strong>：多画布、7 种布局结构、主题样式、大纲视图与演示模式。</li><li><strong>富标注</strong>：优先级/进度/旗标标记、备注、标签、超链接、图片、附件、关系线、边界、摘要与模板。</li><li><strong>互转与嵌入</strong>：Markdown 一键生成思维导图或反向转为新文档；写 <code>![导图](./assets/plan.xmind)</code> 或 <code>@import "./assets/plan.xmind"</code> 实时嵌入预览，也可插入导图 PNG。</li><li><strong>导出</strong>：SVG、PNG、PDF、Markdown 与系统打印。</li></ul>' },
        ],
      },
      {
        id: 'plugins-guide',
        title: '插件市场与右侧插件栏',
        blocks: [
          { type: 'table', headers: ['官方插件', '主要功能'], rows: [
            ['TODO 清单', '待办增删改、状态筛选、清除已完成、一键插入文档 Markdown 任务列表'],
            ['看小说', '本地 TXT 章节自动识别、目录切换、字号调节、阅读进度记忆、内置示例'],
            ['日历', '月视图、按日期添加/删除日程、圆点标记、本地持久化'],
          ] },
          { type: 'html', html: '<p><strong>右侧插件栏用法：</strong></p><ul><li>打开「插件市场」点击「安装并启用」，插件图标出现在软件<strong>右侧活动栏</strong>并自动在右侧打开面板。</li><li><strong>拖动排序</strong>：在右侧按住图标上下拖动即可调整顺序（或用面板右上角「⋯」菜单的上移/下移），顺序自动持久化。</li><li><strong>内联调用</strong>：在编辑器右边直接并排使用插件面板，切换时保留组件状态；再次点击当前图标收起面板。</li><li><strong>停用与命令调用</strong>：在市场或菜单停用后图标移除；命令面板中的插件入口同样直接在右侧打开。</li></ul>' },
        ],
      },
      {
        id: 'sync',
        title: '云同步',
        blocks: [
          { type: 'html', html: '<p>云同步<strong>默认关闭</strong>，在「设置 → 云同步」开启。支持标准 WebDAV（坚果云、Nextcloud、OwnCloud 等）与<strong>夸克网盘、百度网盘</strong>（通过官方客户端的本地同步目录双向同步，由官方客户端负责上传下载）。支持增量同步、<code>.xmind</code> 同步、冲突副本保留，以及独立的「自动同步」「同步删除」开关。</p>' },
        ],
      },
      {
        id: 'ai-terminal',
        title: 'AI 配置与集成 PTY 终端',
        blocks: [
          { type: 'html', html: '<p>「设置 → AI 与终端」按程序员工作流设计，把<strong>会话环境注入</strong>与<strong>写入全局 CLI 配置</strong>分开：</p><ul><li><strong>预设与多配置</strong>：支持 Claude Code、Codex CLI 与通用 OpenAI 兼容服务，内置 Anthropic、OpenAI、DeepSeek、Moonshot Kimi、通义千问、OpenRouter、Ollama 预设，支持复制配置与额外环境变量（extraEnv）。</li><li><strong>连接测试与 CLI 检测</strong>：自动检测 <code>claude</code> / <code>codex</code> 安装与版本并只读显示全局配置摘要（Key 掩码）；「测试连接」请求模型列表接口，返回状态码、延迟与脱敏错误信息。</li><li><strong>wire_api</strong>：Codex 支持 <code>chat</code>（第三方中转兼容好）与 <code>responses</code>（OpenAI 官方协议）切换。</li></ul>' },
          { type: 'table', headers: ['方式', '行为与安全边界'], rows: [
            ['Claude 会话注入', '启动新终端会话时注入 ANTHROPIC_BASE_URL / AUTH_TOKEN / MODEL 等环境变量，不写全局文件。'],
            ['Codex 会话注入', '在系统临时目录生成隔离 CODEX_HOME（继承你的 MCP/沙箱配置并合并当前 provider），会话结束自动清理，不改全局 ~/.codex。'],
            ['写入 Claude 全局', '先强制备份 .opentypora.bak 再原子替换；保留非受管键并记录上次受管键以清理删掉的 extraEnv；原 JSON 损坏拒绝写入；检测 ANTHROPIC_API_KEY 冲突提示并可选择移除。'],
            ['写入 Codex 全局', '用 TOML 解析合并保留注释、MCP 服务器与其他 provider，使用独立 opentypora-xxx provider；原 TOML 损坏拒绝写入。'],
          ] },
          { type: 'html', html: '<h3 style="margin:14px 0 6px;font-size:16px">VS Code 风格集成终端</h3><p>终端基于真实 PTY（伪终端）+ xterm.js，是底部可停靠面板而非弹窗：</p><ul><li><strong>交互式 Shell</strong>：Windows 默认 PowerShell（可选 pwsh / CMD），macOS / Linux 用登录 Shell（<code>-l</code>）加载完整 PATH；支持 Claude Code、Codex、vim、Python REPL 与 ANSI 颜色。</li><li><strong>多标签独立</strong>：多个会话并行，各自有独立 cwd 与环境变量；默认目录取工作区或上次目录。</li><li><strong>快捷键</strong>：<code>Ctrl+反引号</code> 全局显隐；<code>Ctrl+C</code> 有选区复制、无选区发送真正的中断信号（Windows 兼容 ConPTY Win32 input 模式）；<code>Ctrl+Shift+C/V</code> 复制粘贴；终端聚焦时 Ctrl+W / Ctrl+S 不误触编辑器。</li><li><strong>面板细节</strong>：顶部拖拽条调高、最大化/恢复、清屏、终止会话、终端内可点击链接；隐藏面板不销毁会话，多窗口事件隔离，退出应用自动结束后台 shell 并清理临时目录。</li></ul>' },
        ],
      },
    ],
  },
  {
    id: 'markdown',
    title: 'Markdown 教程',
    sections: [
      {
        id: 'md-basic',
        title: '基础语法速查',
        blocks: [
          { type: 'table', headers: ['效果', '写法'], rows: [
            ['标题', '# 一级 ~ ###### 六级'],
            ['粗体 / 斜体 / 粗斜体', '**粗体** / *斜体* / ***粗斜体***'],
            ['删除线 / 高亮 / 下划线', '~~删除线~~ / ==高亮== / <u>下划线</u>'],
            ['上标 / 下标', 'x^2^ / H~2~O'],
            ['无序 / 有序列表', '- 项目 / 1. 项目'],
            ['任务列表', '- [ ] 未完成 / - [x] 已完成'],
            ['引用 / 分割线', '> 引用文字 / ---'],
            ['行内代码 / 代码块', '`代码` / ```语言 ... ```'],
            ['链接 / 图片', '[文字](https://...) / ![说明](./assets/a.png)'],
            ['表格', '| 列1 | 列2 | 加一行 | --- | --- |'],
          ] },
          { type: 'html', html: '<p>想边看边练？前往 <a href="index.html#demo">官网首页的实时语法演示</a> 观看逐字高亮输入与同步排版，或直接在软件中按工具栏「使用教程」一键插入示例。</p>' },
        ],
      },
      {
        id: 'md-advanced',
        title: '进阶语法示例',
        blocks: [
          { type: 'code', lang: 'markdown', code: '行内公式：$E = mc^2$\n块级公式：\n$$\n\\int_0^1 x\\,dx = \\frac{1}{2}\n$$\n\n脚注引用[^1]\n[^1]: 脚注内容\n\n[toc]\n---\ntitle: 文档标题\n---\n批注：重点文字{>>批注内容<<} 或 {>>@./notes/review.md<<}\nXMind 嵌入：![导图](./assets/plan.xmind)' },
        ],
      },
    ],
  },
  {
    id: 'mermaid',
    title: 'Mermaid 图表教程',
    sections: [
      {
        id: 'mm-start',
        title: '语法、编辑与放大查看',
        blocks: [
          { type: 'html', html: '<p>在独立代码块中使用 <code>```mermaid```</code> 即可渲染图表。点击「编辑源码」打开主题化弹窗编辑器，支持实时预览、错误行号提示、Tab / Shift+Tab 缩进、Ctrl+Enter 完成与 Esc 取消。</p><p><strong>放大查看：</strong>图表内置缩放工具条（缩小 / 百分比 / 放大 / 适应宽度 / 放大查看），支持 <code>Ctrl+滚轮</code> 缩放和拖拽平移；点击「放大查看」或<strong>双击图表</strong>打开全屏矢量放大窗口（支持 100% 原始尺寸），文字放大依然清晰。</p>' },
          { type: 'code', lang: 'markdown', code: f3 + 'mermaid\nflowchart TD\n  A[开始] --> B{需要帮助}\n  B -->|是| C[查看教程]\n  B -->|否| D[继续写作]\n' + f3 },
        ],
      },
      {
        id: 'mm-types',
        title: '17 种图表与泳道图',
        blocks: [
          { type: 'html', html: '<p>内置教程覆盖流程图、<strong>泳道图（swimlane）</strong>、方向调整、子图分组、时序图、类图、状态图、ER 图、Git 分支图、甘特图、时间线、饼图、象限图、桑基图、XY 图表、思维导图与看板。</p>' },
          { type: 'code', lang: 'markdown', code: f3 + 'mermaid\nswimlane LR\n  subgraph Customer\n    request[提交需求]\n    receive[收到回复]\n  end\n  subgraph Support\n    triage[分类问题]\n    answer[回复解决方案]\n  end\n  request --> triage\n  answer --> receive\n' + f3 },
        ],
      },
    ],
  },
  {
    id: 'build',
    title: '自研同类软件路线',
    sections: [
      {
        id: 'build-roadmap',
        title: '从 0 实现编辑器：十步学习路线',
        blocks: [
          { type: 'roadmap', cards: [
            { title: '① 前端与框架', text: 'TypeScript、Vue 3 Composition API、Tailwind CSS、Pinia 状态管理；组件与事件流。' },
            { title: '② 富文本内核', text: 'TipTap / ProseMirror：Schema、Selection、Transaction、Plugin、NodeView。' },
            { title: '③ Markdown 双向解析', text: 'marked 词法分析、自定义 tokenizer、@tiptap/markdown 与 AST 互转。' },
            { title: '④ 桌面壳与权限', text: 'Tauri 2：Rust Command、invoke、capabilities 权限、对话框与窗口管理。' },
            { title: '⑤ Rust 后端能力', text: '文件读写、base64、ZIP、增量同步、portable-pty 伪终端与子进程管理。' },
            { title: '⑥ 富内容渲染', text: 'KaTeX、Mermaid（含泳道布局）、代码高亮、docx 导出与 PDF 打印样式。' },
            { title: '⑦ XMind 与布局', text: 'XMind ZIP 结构、树布局算法、SVG 渲染与 Markdown 嵌入。' },
            { title: '⑧ 交互与扩展', text: '斜杠菜单、右键菜单、CSS 变量主题、搜索高亮、插件 Manifest 注册表。' },
            { title: '⑨ 同步与 AI 工作流', text: 'WebDAV、网盘同步目录、环境变量注入、TOML/JSON 安全合并与原子写入。' },
            { title: '⑩ 工程化与发布', text: 'GitHub Actions 多平台打包、Release、自动化测试与语义化版本。' },
          ] },
        ],
      },
      {
        id: 'build-arch',
        title: '本仓库模块与工程命令',
        blocks: [
          { type: 'html', html: '<p>对应模块：<code>src/extensions/</code>、<code>src/components/</code>、<code>src/mindmap/</code>、<code>src/composables/</code>、<code>src-tauri/src/</code>。完整说明见 <a href="https://github.com/dby321/openTypora/blob/main/wiki/Contributing.md" target="_blank" rel="noopener">仓库文档 · 贡献指南</a>。</p>' },
          { type: 'code', lang: 'bash', code: 'pnpm install\npnpm build              # 桌面端前端类型检查与打包\npnpm build:site         # 构建官网 Vue SFC 到 docs/\npnpm test:unit          # 纯函数单元测试\nnode scripts/validate-plugins.mjs\n# Rust 测试：cd src-tauri && cargo test' },
        ],
      },
    ],
  },
]
