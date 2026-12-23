export interface SyntaxDemoItem {
  id: string
  name: string
  group: string
  hint: string
  code: string
  kind: 'markdown' | 'math' | 'mermaid' | 'rich'
  mathTex?: string
  mermaidCode?: string
  zoomImage?: string
  previewOverride?: string
}

const tick = String.fromCharCode(96)
const f3 = tick.repeat(3)

export const SYNTAX_DEMOS: SyntaxDemoItem[] = [
  { id: 'heading', name: '标题层级', group: '基础排版', hint: '# 号生成 H1–H6 标题', code: '# 一级标题\n\n## 二级标题\n\n### 三级标题，聚焦章节结构', kind: 'markdown' },
  { id: 'inline', name: '粗体与样式', group: '基础排版', hint: '加粗、斜体、高亮与行内代码', code: '支持 **加粗**、*斜体*、~~删除线~~、==高亮== 与 ' + tick + 'const x = 1' + tick + ' 代码。', kind: 'markdown' },
  { id: 'quote', name: '引用块', group: '基础排版', hint: '适合摘录与强调段落', code: '> 简单的事情重复做，就是专业。\n>\n> 保持专注，享受纯粹的写作。', kind: 'markdown' },
  { id: 'task', name: '任务清单', group: '列表与任务', hint: '交互式待办复选框', code: '- [x] 完成 Markdown 即时渲染\n- [x] 接入 KaTeX 与 Mermaid\n- [ ] 用思维导图梳理解题思路\n- [ ] 导出 Word 分享给团队', kind: 'markdown' },
  { id: 'list', name: '多级列表', group: '列表与任务', hint: '无序嵌套列表自动缩进', code: '- 收集灵感\n  - 随手记录想法\n  - 标签与批注\n- 整理成文\n- 一键导出', kind: 'markdown' },
  { id: 'ordered', name: '有序步骤', group: '列表与任务', hint: '自动编号的步骤列表', code: '1. 按下 Ctrl+N 新建文档\n2. 输入 Markdown 快捷语法\n3. 按 Ctrl+/ 随时查看源码', kind: 'markdown' },
  { id: 'table', name: 'Markdown 表格', group: '表格与代码', hint: '结构对齐的轻量表格', code: '| 功能 | 支持情况 |\n| --- | --- |\n| 即时渲染 | 原生支持 |\n| XMind 导图 | 读写与嵌入 |\n| 云同步 | 可选开启 |', kind: 'markdown' },
  { id: 'codeblock', name: '代码块', group: '表格与代码', hint: '多语言代码与语法高亮', code: f3 + 'typescript\nexport interface Note {\n  title: string\n  tags: string[]\n}\n' + f3, kind: 'markdown' },
  { id: 'link', name: '超链接', group: '基础排版', hint: 'Ctrl+Click 打开链接', code: '欢迎访问 [openTypora GitHub 仓库](https://github.com/dby321/openTypora) 获取源码。', kind: 'markdown' },
  { id: 'image', name: '插入图片', group: '进阶扩展', hint: '本地路径与粘贴拖拽', code: '![openTypora 图标](./assets/icon.png)', kind: 'markdown' },
  { id: 'divider', name: '分割线', group: '基础排版', hint: '用 --- 分隔段落章节', code: '上一章节的小结内容。\n\n---\n\n下一章节的全新开始。', kind: 'markdown' },
  { id: 'math', name: '数学公式', group: '公式与图表', hint: 'KaTeX 行内与块级公式', code: '欧拉公式 $e^{i\\pi} + 1 = 0$ 广为流传。\n\n$$\n\\int_0^1 x^2\\,dx = \\frac{1}{3}\n$$', kind: 'math' },
  {
    id: 'mermaid', name: 'Mermaid 流程图', group: '公式与图表', hint: '代码即时变流程图',
    code: f3 + 'mermaid\nflowchart LR\n  A[开始写作] --> B{检查语法}\n  B -->|通过| C[即时排版]\n  B -->|待修| D[调整修改]\n  D --> A\n' + f3,
    kind: 'mermaid',
    mermaidCode: 'flowchart LR\n  A[开始写作] --> B{检查语法}\n  B -->|通过| C[即时排版]\n  B -->|待修| D[调整修改]\n  D --> A',
  },
  {
    id: 'swimlane', name: 'Mermaid 泳道图', group: '公式与图表', hint: '跨角色泳道一目了然',
    code: f3 + 'mermaid\nswimlane LR\n  subgraph 用户\n    a[提交需求]\n  end\n  subgraph 团队\n    b[评审实现]\n  end\n  a --> b\n' + f3,
    kind: 'mermaid',
    mermaidCode: 'swimlane LR\n  subgraph 用户\n    a[提交需求]\n  end\n  subgraph 团队\n    b[评审实现]\n  end\n  a --> b',
  },
  {
    id: 'footnote', name: '脚注与引用', group: '进阶扩展', hint: '文末自动收集注释',
    code: '正文中的这句话附带说明[^1]，阅读更清爽。\n\n[^1]: 点击引用即可跳转到文末脚注定义。',
    kind: 'rich',
    previewOverride: '<p>正文中的这句话附带说明<sup><a href="#fn1">[1]</a></sup>，阅读更清爽。</p><hr><p style="font-size:12px;color:var(--muted)"><small id="fn1">[1] 点击引用即可跳转到文末脚注定义。</small></p>',
  },
  {
    id: 'annotation', name: 'CriticMarkup 批注', group: '进阶扩展', hint: '气泡批注不污染正文',
    code: '这段重点文字{>>请核对数据来源<<}需要团队复核。',
    kind: 'rich',
    previewOverride: '<p>这段<span style="border-bottom:2px solid #f59e0b">重点文字</span><span class="demo-annotation-badge">批注</span>需要团队复核。</p><div class="doc-callout" style="margin-top:12px;font-size:12px">请核对数据来源</div><p style="font-size:12px;color:var(--muted)">支持选中文字一键添加批注、集中管理，以及相对路径批注文件。</p>',
  },
  {
    id: 'toc', name: '自动目录 [toc]', group: '进阶扩展', hint: '根据标题自动生成目录',
    code: '[toc]\n\n## 第一章 准备\n\n## 第二章 写作',
    kind: 'rich',
    previewOverride: '<div style="border:1px solid var(--border);border-radius:9px;padding:12px;background:var(--bg-soft)"><strong style="font-size:13px">本文目录</strong><div style="margin-top:8px;font-size:12.5px;color:var(--primary);line-height:1.9">· 第一章 准备<br>· 第二章 写作</div></div><p style="font-size:12px;color:var(--muted)">输入 [toc] 自动生成可点击目录，随标题实时更新。</p>',
  },
  {
    id: 'xmind', name: '嵌入 XMind 导图', group: '进阶扩展', hint: '文档里实时嵌入思维导图',
    code: '![项目计划](./assets/plan.xmind)',
    kind: 'rich',
    zoomImage: './assets/screenshot-mindmap.jpg',
    previewOverride: '<img src="./assets/screenshot-mindmap.jpg" alt="XMind 思维导图嵌入预览" style="max-height:230px"><p style="font-size:11.5px;color:var(--muted);margin-top:8px">支持 .xmind 读写、Markdown 互转与实时 SVG 嵌入（点击右上角放大查看真实导图界面）。</p>',
  },
]
