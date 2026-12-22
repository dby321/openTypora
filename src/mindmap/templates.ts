import type { MindMapDocument, Sheet, Topic } from './types'

export function uid(prefix = 'topic'): string {
  const rand = Math.random().toString(36).slice(2, 10)
  return `${prefix}-${Date.now().toString(36)}-${rand}`
}

export function makeTopic(title: string, children: Topic[] = [], extra: Partial<Topic> = {}): Topic {
  return { id: uid(), title, children, ...extra }
}

export function makeSheet(root: Topic, extra: Partial<Sheet> = {}): Sheet {
  return {
    id: uid('sheet'),
    title: '画布 1',
    root,
    structure: 'mindmap',
    theme: 'classic',
    relationships: [],
    boundaries: [],
    summaries: [],
    lineStyle: 'solid',
    lineWidth: 2,
    ...extra,
  }
}

export function makeDocument(rootTitle = '中心主题', templateChildren: Topic[] = [], extra: Partial<Sheet> = {}): MindMapDocument {
  return {
    version: '1.0',
    sheets: [makeSheet(makeTopic(rootTitle, templateChildren), extra)],
  }
}

export interface TemplateDef {
  id: string
  name: string
  description: string
  glyph: string
  create: () => MindMapDocument
}

export const MINDMAP_TEMPLATES: TemplateDef[] = [
  {
    id: 'blank',
    name: '空白导图',
    description: '从中心主题开始自由创作',
    glyph: '＋',
    create: () => makeDocument('中心主题', []),
  },
  {
    id: 'project',
    name: '项目计划',
    description: '目标、里程碑、任务与风险',
    glyph: '📋',
    create: () =>
      makeDocument('项目计划', [
        makeTopic('项目目标', [makeTopic('核心目标'), makeTopic('成功指标')]),
        makeTopic('里程碑', [makeTopic('需求评审'), makeTopic('开发完成'), makeTopic('上线发布')]),
        makeTopic('任务拆解', [makeTopic('设计'), makeTopic('开发'), makeTopic('测试')]),
        makeTopic('风险与应对', [makeTopic('进度风险'), makeTopic('资源风险')]),
      ]),
  },
  {
    id: 'meeting',
    name: '会议纪要',
    description: '议题、讨论、决策与行动项',
    glyph: '🗒️',
    create: () =>
      makeDocument('会议纪要', [
        makeTopic('会议信息', [makeTopic('时间'), makeTopic('参会人')]),
        makeTopic('议题', [makeTopic('议题一'), makeTopic('议题二')]),
        makeTopic('讨论要点', [makeTopic('要点 1'), makeTopic('要点 2')]),
        makeTopic('决策', [makeTopic('结论')]),
        makeTopic('行动项', [makeTopic('负责人 / 截止时间')]),
      ]),
  },
  {
    id: 'reading',
    name: '读书笔记',
    description: '书籍信息、观点、摘录与思考',
    glyph: '📚',
    create: () =>
      makeDocument('读书笔记', [
        makeTopic('书籍信息', [makeTopic('书名'), makeTopic('作者')]),
        makeTopic('核心观点', [makeTopic('观点 1'), makeTopic('观点 2')]),
        makeTopic('精彩摘录', [makeTopic('摘录')]),
        makeTopic('个人思考', [makeTopic('启发'), makeTopic('行动')]),
      ]),
  },
  {
    id: 'todo',
    name: '待办清单',
    description: '按时间维度组织任务',
    glyph: '✅',
    create: () =>
      makeDocument('待办清单', [
        makeTopic('今天', [makeTopic('重要且紧急'), makeTopic('重要不紧急')]),
        makeTopic('本周', [makeTopic('工作'), makeTopic('生活')]),
        makeTopic('长期目标', [makeTopic('学习'), makeTopic('健康')]),
      ]),
  },
  {
    id: 'swot',
    name: 'SWOT 分析',
    description: '优势、劣势、机会与威胁',
    glyph: '🎯',
    create: () =>
      makeDocument('SWOT 分析', [
        makeTopic('优势 S', [makeTopic('内部优势')]),
        makeTopic('劣势 W', [makeTopic('内部短板')]),
        makeTopic('机会 O', [makeTopic('外部机会')]),
        makeTopic('威胁 T', [makeTopic('外部挑战')]),
      ]),
  },
  {
    id: 'org',
    name: '组织架构',
    description: '纵向组织架构图',
    glyph: '🏢',
    create: () =>
      makeDocument(
        '组织架构',
        [
          makeTopic('产品部', [makeTopic('产品经理'), makeTopic('设计师')]),
          makeTopic('研发部', [makeTopic('前端'), makeTopic('后端'), makeTopic('测试')]),
          makeTopic('市场部', [makeTopic('品牌'), makeTopic('增长')]),
          makeTopic('运营部', [makeTopic('用户运营'), makeTopic('内容运营')]),
        ],
        { structure: 'org', title: '组织架构' },
      ),
  },
  {
    id: 'timeline',
    name: '时间线',
    description: '横向时间轴规划',
    glyph: '🗓️',
    create: () =>
      makeDocument(
        '2026 年度计划',
        [
          makeTopic('Q1', [makeTopic('一季度目标')]),
          makeTopic('Q2', [makeTopic('二季度目标')]),
          makeTopic('Q3', [makeTopic('三季度目标')]),
          makeTopic('Q4', [makeTopic('四季度目标')]),
        ],
        { structure: 'timeline', title: '时间线' },
      ),
  },
  {
    id: 'fishbone',
    name: '鱼骨图',
    description: '因果分析：人机料法环测',
    glyph: '🐟',
    create: () =>
      makeDocument(
        '问题分析',
        [
          makeTopic('人员', [makeTopic('技能'), makeTopic('协作')]),
          makeTopic('机器', [makeTopic('设备'), makeTopic('工具')]),
          makeTopic('材料', [makeTopic('供应商'), makeTopic('质量')]),
          makeTopic('方法', [makeTopic('流程'), makeTopic('标准')]),
          makeTopic('环境', [makeTopic('工作环境')]),
          makeTopic('测量', [makeTopic('指标')]),
        ],
        { structure: 'fishbone', title: '鱼骨图' },
      ),
  },
]
