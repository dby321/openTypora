export interface ResolvedMapTheme {
  background: string
  grid: string
  rootFill: string
  rootText: string
  rootStroke: string
  topicFill: string
  topicText: string
  topicStroke: string
  branchColors: string[]
  lineColor: string
  lineWidth: number
  muted: string
  panel: string
  accent: string
}

export interface MapThemeDefinition {
  id: string
  name: string
  description: string
  light: ResolvedMapTheme
  dark: ResolvedMapTheme
}

function theme(
  background: string,
  grid: string,
  rootFill: string,
  rootText: string,
  topicFill: string,
  topicText: string,
  topicStroke: string,
  branchColors: string[],
  accent: string,
): ResolvedMapTheme {
  return {
    background,
    grid,
    rootFill,
    rootText,
    rootStroke: rootFill,
    topicFill,
    topicText,
    topicStroke,
    branchColors,
    lineColor: topicStroke,
    lineWidth: 2.2,
    muted: '#64748b',
    panel: topicFill,
    accent,
  }
}

export const MAP_THEMES: MapThemeDefinition[] = [
  {
    id: 'classic',
    name: '经典',
    description: '靛蓝主色与清爽分支配色',
    light: theme('#ffffff', '#eef0f6', '#4f46e5', '#ffffff', '#f8f9fc', '#1f2937', '#cbd5e1', ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'], '#4f46e5'),
    dark: theme('#0f1117', '#1b1e27', '#6366f1', '#ffffff', '#181b24', '#e5e7eb', '#343846', ['#818cf8', '#38bdf8', '#34d399', '#fbbf24', '#f87171', '#a78bfa', '#f472b6', '#2dd4bf'], '#818cf8'),
  },
  {
    id: 'rainbow',
    name: '彩虹',
    description: '高饱和彩色分支，活泼醒目',
    light: theme('#ffffff', '#f2f2f7', '#111827', '#ffffff', '#ffffff', '#111827', '#d1d5db', ['#ef4444', '#f97316', '#f59e0b', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'], '#3b82f6'),
    dark: theme('#111217', '#1e2029', '#f8fafc', '#111827', '#1c1f29', '#f3f4f6', '#374151', ['#f87171', '#fb923c', '#fbbf24', '#4ade80', '#22d3ee', '#60a5fa', '#a78bfa', '#f472b6'], '#60a5fa'),
  },
  {
    id: 'business',
    name: '商务',
    description: '沉稳藏蓝与暖金点缀',
    light: theme('#fbfcfe', '#e9eef6', '#1e3a5f', '#ffffff', '#ffffff', '#1e293b', '#c7d2e1', ['#1e3a5f', '#2563eb', '#0f766e', '#b45309', '#7c3aed', '#475569'], '#1e3a5f'),
    dark: theme('#0d1420', '#172235', '#2b5788', '#f8fafc', '#111c2c', '#e2e8f0', '#2c405c', ['#60a5fa', '#2b5788', '#5eead4', '#fbbf24', '#a78bfa', '#94a3b8'], '#60a5fa'),
  },
  {
    id: 'forest',
    name: '森林',
    description: '自然清新的绿色系',
    light: theme('#f8fbf7', '#e6f1e6', '#166534', '#ffffff', '#ffffff', '#1c2b1f', '#c5dcc5', ['#166534', '#22c55e', '#0d9488', '#84cc16', '#ca8a04', '#4d7c0f'], '#166534'),
    dark: theme('#0c1510', '#15261b', '#22c55e', '#052e16', '#122019', '#e2f4e7', '#284433', ['#4ade80', '#86efac', '#2dd4bf', '#a3e635', '#facc15', '#65a30d'], '#4ade80'),
  },
  {
    id: 'ocean',
    name: '海洋',
    description: '清透的蓝青渐变感',
    light: theme('#f7fbff', '#e2f0fb', '#0369a1', '#ffffff', '#ffffff', '#0f2a3d', '#bfdbe8', ['#0369a1', '#0891b2', '#0d9488', '#2563eb', '#38bdf8', '#1d4ed8', '#0f766e'], '#0369a1'),
    dark: theme('#08151f', '#102634', '#0ea5e9', '#082f49', '#0d1c27', '#e0f2fe', '#1e3f53', ['#38bdf8', '#22d3ee', '#2dd4bf', '#60a5fa', '#818cf8', '#0ea5e9', '#14b8a6'], '#38bdf8'),
  },
  {
    id: 'sunset',
    name: '日落',
    description: '温暖橙红与紫罗兰',
    light: theme('#fffaf6', '#ffeadd', '#9a3412', '#ffffff', '#ffffff', '#3b2118', '#f0c8b3', ['#ea580c', '#f59e0b', '#e11d48', '#7c3aed', '#db2777', '#b45309', '#be123c'], '#ea580c'),
    dark: theme('#1a100c', '#2b1a13', '#fb923c', '#431407', '#21140f', '#ffedd5', '#4c2e20', ['#fb923c', '#fbbf24', '#fb7185', '#a78bfa', '#f472b6', '#fdba74', '#f43f5e'], '#fb923c'),
  },
  {
    id: 'sakura',
    name: '樱花',
    description: '柔和粉调，轻盈温柔',
    light: theme('#fffafc', '#ffe8f0', '#be185d', '#ffffff', '#ffffff', '#4a1d32', '#f2c7da', ['#be185d', '#ec4899', '#d946ef', '#8b5cf6', '#f472b6', '#e11d48'], '#be185d'),
    dark: theme('#1a0f16', '#2a1723', '#f472b6', '#500724', '#20121b', '#fce7f3', '#4a2839', ['#f472b6', '#f9a8d4', '#e879f9', '#c084fc', '#fb7185', '#be185d'], '#f472b6'),
  },
  {
    id: 'mono',
    name: '极简',
    description: '黑白灰的克制设计',
    light: theme('#ffffff', '#f1f1f1', '#111827', '#ffffff', '#ffffff', '#111827', '#d4d4d8', ['#111827', '#374151', '#6b7280', '#9ca3af', '#1f2937'], '#111827'),
    dark: theme('#111111', '#222222', '#f4f4f5', '#111111', '#1b1b1b', '#f4f4f5', '#3f3f46', ['#e4e4e7', '#a1a1aa', '#d4d4d8', '#71717a', '#fafafa'], '#e4e4e7'),
  },
]

export function getMapTheme(id: string): MapThemeDefinition {
  return MAP_THEMES.find((t) => t.id === id) ?? MAP_THEMES[0]
}

export function resolveMapTheme(id: string, isDark: boolean): ResolvedMapTheme {
  const def = getMapTheme(id)
  return isDark ? def.dark : def.light
}
