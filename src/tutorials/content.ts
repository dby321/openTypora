export interface TutorialExample {
  id: string
  title: string
  description: string
  /** Markdown snippet, or raw Mermaid source when `mermaid` is true. */
  code: string
  mermaid?: boolean
}

export interface TutorialSection {
  id: string
  title: string
  intro?: string
  examples: TutorialExample[]
}

export const MARKDOWN_TIPS: string[] = [
  "输入 / 打开斜杠命令菜单，快速插入标题、列表、表格、公式与 XMind 导图",
  "选中文字后点击鼠标右键，可快速加粗、斜体、下划线、高亮或添加批注",
  "按 Ctrl+/ 可以在所见即所得编辑与 Markdown 源码模式之间切换",
  "常用快捷键：Ctrl+S 保存、Ctrl+F 查找、Ctrl+P 快速打开、Ctrl+Shift+P 命令面板"
]

export const MARKDOWN_SECTIONS: TutorialSection[] = [
  {
    "id": "basics",
    "title": "标题与段落",
    "intro": "Markdown 用简单的符号表示排版，输入后即可实时看到效果。",
    "examples": [
      {
        "id": "md-headings",
        "title": "标题",
        "description": "在行首输入 1–6 个 # 加上空格，即可创建对应级别的标题。",
        "code": "# 一级标题\n\n## 二级标题\n\n### 三级标题"
      },
      {
        "id": "md-paragraphs",
        "title": "段落与分割线",
        "description": "空一行即可开始新段落；独立一行输入 --- 可以创建分割线。",
        "code": "这是第一段文字。\n\n这是第二段文字，空一行就会开始新段落。\n\n---"
      }
    ]
  },
  {
    "id": "styles",
    "title": "文字样式",
    "intro": "用符号包裹文字即可改变样式，也可以选中文字后使用右键菜单。",
    "examples": [
      {
        "id": "md-emphasis",
        "title": "加粗、斜体与粗斜体",
        "description": "两个星号是加粗，一个星号是斜体，三个星号同时加粗与斜体。",
        "code": "**加粗文字**\n\n*斜体文字*\n\n***粗斜体文字***"
      },
      {
        "id": "md-strike-highlight",
        "title": "删除线与高亮",
        "description": "两个波浪线表示删除线，两个等号表示高亮文字。",
        "code": "~~被删除的文字~~\n\n==需要高亮的文字=="
      },
      {
        "id": "md-underline-script",
        "title": "下划线与上下标",
        "description": "使用 <u> 标签添加下划线；^ 包裹上标，~ 包裹下标。",
        "code": "<u>下划线文字</u>\n\n上标：x^2^ + y^2^\n\n下标：H~2~O"
      },
      {
        "id": "md-code",
        "title": "行内代码",
        "description": "用反引号包裹代码，适合在正文中标注函数名、命令或变量。",
        "code": "输入 `const message = \"Hello\"` 即可显示行内代码。"
      }
    ]
  },
  {
    "id": "lists",
    "title": "列表与引用",
    "intro": "列表适合整理步骤与要点，引用适合摘录或强调一段内容。",
    "examples": [
      {
        "id": "md-lists",
        "title": "无序与有序列表",
        "description": "以 - 开头是无序列表，以数字加句点开头是有序列表，缩进即可嵌套。",
        "code": "- 第一项\n- 第二项\n  - 嵌套子项\n\n1. 第一步\n2. 第二步"
      },
      {
        "id": "md-task-list",
        "title": "任务列表",
        "description": "在列表中使用 [ ] 或 [x]，可以创建可勾选的待办事项。",
        "code": "- [ ] 待完成的任务\n- [x] 已完成的任务"
      },
      {
        "id": "md-quote",
        "title": "引用",
        "description": "在行首输入 > 加空格即可创建引用块。",
        "code": "> 这是一段引用文字。\n>\n> 引用中可以包含多段内容。"
      }
    ]
  },
  {
    "id": "media",
    "title": "链接、图片与表格",
    "intro": "把文档与外部资源连接起来，并用表格整理结构化信息。",
    "examples": [
      {
        "id": "md-link",
        "title": "链接",
        "description": "方括号中写链接文字，圆括号中写地址；按住 Ctrl 点击可打开。",
        "code": "[openTypora GitHub 仓库](https://github.com/dby321/openTypora)"
      },
      {
        "id": "md-image",
        "title": "图片",
        "description": "支持网络图片、本地绝对路径与相对路径，也可以直接粘贴或拖拽图片。",
        "code": "![图片说明](./assets/example.png)"
      },
      {
        "id": "md-table",
        "title": "表格",
        "description": "使用 | 分隔单元格，第二行的 --- 用于分隔表头与内容。",
        "code": "| 功能 | 说明 |\n| --- | --- |\n| 公式 | 支持 KaTeX 行内与块级公式 |\n| 图表 | 支持 Mermaid 流程图与时序图 |"
      }
    ]
  },
  {
    "id": "advanced",
    "title": "进阶语法",
    "intro": "掌握这些扩展语法，可以让文档更专业、更易读。",
    "examples": [
      {
        "id": "md-math",
        "title": "数学公式",
        "description": "行内公式用单个 $ 包裹，独立公式块用 $$ 包裹，使用 KaTeX 渲染。",
        "code": "行内公式：$E = mc^2$\n\n$$\n\\int_0^\\infty e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}\n$$"
      },
      {
        "id": "md-footnote",
        "title": "脚注",
        "description": "使用 [^1] 插入引用，并在下方用 [^1]: 写脚注内容。",
        "code": "这是一段带有脚注的文字[^1]。\n\n[^1]: 脚注内容会显示在文末，点击引用可以跳转。"
      },
      {
        "id": "md-toc",
        "title": "目录",
        "description": "在独立一行输入 [toc]，会根据文档中的标题自动生成可点击的目录。",
        "code": "[toc]"
      },
      {
        "id": "md-annotation",
        "title": "批注",
        "description": "批注用 {>>内容<<} 表示；写成 {>>@路径<<} 可以引用相对路径的批注文件。",
        "code": "选中的文字{>>这是一条批注<<}\n\n文件批注{>>@./notes/review.md<<}"
      },
      {
        "id": "md-xmind",
        "title": "嵌入 XMind 思维导图",
        "description": "在独立一行用图片语法或 @import 引用 .xmind 文件，编辑器会实时渲染导图预览。",
        "code": "![项目计划](./assets/plan.xmind)\n\n@import \"./assets/plan.xmind\""
      },
      {
        "id": "md-front-matter",
        "title": "YAML Front Matter",
        "description": "在文档开头用 --- 包裹元数据，可用来记录标题、作者、标签等信息。",
        "code": "---\ntitle: 我的文档\nauthor: 作者\ntags: [笔记, 教程]\n---"
      }
    ]
  }
]

export const MERMAID_TIPS: string[] = [
  "在独立代码块中输入 Mermaid 语法（或点击工具栏的 Mermaid 图表按钮），编辑器会自动渲染图表",
  "点击图表右上角的「编辑源码」或双击图表进入编辑：Ctrl+Enter 完成、Esc 取消、Tab 缩进、点击编辑框外部自动保存",
  "语法错误时会显示具体的错误行号与原因，修正后点击「完成」即可重新渲染",
  "图表会自动适配浅色 / 深色主题；下方示例都可以直接复制，或点击「插入到文档」开始修改"
]

export const MERMAID_SECTIONS: TutorialSection[] = [
  {
    "id": "mermaid-basics",
    "title": "流程图基础",
    "intro": "从流程图开始，用节点与箭头表达步骤、判断与方向。",
    "examples": [
      {
        "id": "mm-flowchart",
        "title": "流程图",
        "description": "用 [ ] 创建矩形节点，{ } 创建判断节点，--> 连接节点，|文字| 标注连线。",
        "mermaid": true,
        "code": "flowchart TD\n  A[开始] --> B{需要帮助}\n  B -->|是| C[查看教程]\n  B -->|否| D[继续写作]\n  C --> D"
      },
      {
        "id": "mm-direction",
        "title": "调整图表方向",
        "description": "TD 表示从上到下，LR 表示从左到右，RL 与 BT 也可以使用。",
        "mermaid": true,
        "code": "flowchart LR\n  A[输入内容] --> B[实时渲染]\n  B --> C[导出文档]"
      },
      {
        "id": "mm-subgraph",
        "title": "子图分组",
        "description": "使用 subgraph 把相关节点放进一个分组框中，便于表达流程阶段。",
        "mermaid": true,
        "code": "flowchart LR\n  subgraph 输入\n    A[Markdown 文档]\n  end\n  subgraph 输出\n    B[HTML] --> C[PDF]\n  end\n  A --> B"
      }
    ]
  },
  {
    "id": "mermaid-diagrams",
    "title": "常用图表",
    "intro": "Mermaid 还支持时序图、类图、状态图、ER 图、甘特图与饼图等常见图表。",
    "examples": [
      {
        "id": "mm-sequence",
        "title": "时序图",
        "description": "用 participant 声明参与者，->> 表示消息，-->> 表示返回。",
        "mermaid": true,
        "code": "sequenceDiagram\n  participant U as 用户\n  participant E as openTypora\n  participant F as 本地文件\n  U->>E: 编辑 Markdown\n  E->>E: 实时渲染\n  U->>E: 保存 (Ctrl+S)\n  E->>F: 写入文件\n  F-->>U: 保存成功"
      },
      {
        "id": "mm-class",
        "title": "类图",
        "description": "用 class 定义类与成员，<|-- 表示继承关系。",
        "mermaid": true,
        "code": "classDiagram\n  class Document {\n    +String title\n    +String content\n    +save()\n    +export()\n  }\n  class MarkdownDocument {\n    +render()\n  }\n  class MindMap {\n    +addTopic()\n  }\n  Document <|-- MarkdownDocument\n  Document <|-- MindMap"
      },
      {
        "id": "mm-state",
        "title": "状态图",
        "description": "用 stateDiagram-v2 描述状态以及触发状态变化的事件。",
        "mermaid": true,
        "code": "stateDiagram-v2\n  [*] --> Editing\n  Editing: 编辑中\n  Saved: 已保存\n  Preview: 预览中\n  Editing --> Saved: Ctrl+S\n  Saved --> Editing: 继续修改\n  Editing --> Preview: 预览模式\n  Preview --> Editing: 关闭预览"
      },
      {
        "id": "mm-er",
        "title": "实体关系图",
        "description": "用 erDiagram 描述实体、字段以及实体之间的数量关系。",
        "mermaid": true,
        "code": "erDiagram\n  USER ||--o{ DOCUMENT : 创建\n  DOCUMENT ||--o{ ANNOTATION : 包含\n  USER {\n    string name\n  }\n  DOCUMENT {\n    string title\n    string path\n  }\n  ANNOTATION {\n    string content\n  }"
      },
      {
        "id": "mm-gantt",
        "title": "甘特图",
        "description": "用 gantt 规划时间线与任务进度，after 可以表示任务先后依赖。",
        "mermaid": true,
        "code": "gantt\n  title 项目计划\n  dateFormat YYYY-MM-DD\n  section 设计\n    需求分析 :a1, 2026-01-01, 3d\n    原型设计 :a2, after a1, 4d\n  section 开发\n    功能实现 :b1, after a2, 7d\n    测试发布 :b2, after b1, 3d"
      },
      {
        "id": "mm-pie",
        "title": "饼图",
        "description": "用 pie 展示占比数据，标题写在 pie title 后面。",
        "mermaid": true,
        "code": "pie title 文档类型统计\n  \"笔记\" : 45\n  \"教程\" : 25\n  \"项目文档\" : 20\n  \"其他\" : 10"
      }
    ]
  }
]
