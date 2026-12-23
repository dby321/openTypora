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

type ThemeSpec = [
  background: string,
  grid: string,
  rootFill: string,
  rootText: string,
  topicFill: string,
  topicText: string,
  topicStroke: string,
  branchColors: string[],
  accent: string,
]

function resolved(spec: ThemeSpec): ResolvedMapTheme {
  const [background, grid, rootFill, rootText, topicFill, topicText, topicStroke, branchColors, accent] = spec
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

function defineMapTheme(id: string, name: string, description: string, light: ThemeSpec, dark: ThemeSpec): MapThemeDefinition {
  return { id, name, description, light: resolved(light), dark: resolved(dark) }
}

export const MAP_THEMES: MapThemeDefinition[] = [
  defineMapTheme('classic', '经典', '靛蓝主色与清爽分支配色',
    ['#ffffff', '#eef0f6', '#4f46e5', '#ffffff', '#f8f9fc', '#1f2937', '#cbd5e1', ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'], '#4f46e5'],
    ['#0f1117', '#1b1e27', '#6366f1', '#ffffff', '#181b24', '#e5e7eb', '#343846', ['#818cf8', '#38bdf8', '#34d399', '#fbbf24', '#f87171', '#a78bfa', '#f472b6', '#2dd4bf'], '#818cf8']),
  defineMapTheme('rainbow', '彩虹', '高饱和彩色分支，活泼醒目',
    ['#ffffff', '#f2f2f7', '#111827', '#ffffff', '#ffffff', '#111827', '#d1d5db', ['#ef4444', '#f97316', '#f59e0b', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'], '#3b82f6'],
    ['#111217', '#1e2029', '#f8fafc', '#111827', '#1c1f29', '#f3f4f6', '#374151', ['#f87171', '#fb923c', '#fbbf24', '#4ade80', '#22d3ee', '#60a5fa', '#a78bfa', '#f472b6'], '#60a5fa']),
  defineMapTheme('business', '商务', '沉稳藏蓝与暖金点缀',
    ['#fbfcfe', '#e9eef6', '#1e3a5f', '#ffffff', '#ffffff', '#1e293b', '#c7d2e1', ['#1e3a5f', '#2563eb', '#0f766e', '#b45309', '#7c3aed', '#475569'], '#1e3a5f'],
    ['#0d1420', '#172235', '#2b5788', '#f8fafc', '#111c2c', '#e2e8f0', '#2c405c', ['#60a5fa', '#2b5788', '#5eead4', '#fbbf24', '#a78bfa', '#94a3b8'], '#60a5fa']),
  defineMapTheme('forest', '森林', '自然清新的绿色系',
    ['#f8fbf7', '#e6f1e6', '#166534', '#ffffff', '#ffffff', '#1c2b1f', '#c5dcc5', ['#166534', '#22c55e', '#0d9488', '#84cc16', '#ca8a04', '#4d7c0f'], '#166534'],
    ['#0c1510', '#15261b', '#22c55e', '#052e16', '#122019', '#e2f4e7', '#284433', ['#4ade80', '#86efac', '#2dd4bf', '#a3e635', '#facc15', '#65a30d'], '#4ade80']),
  defineMapTheme('ocean', '海洋', '清透的蓝青色海风感',
    ['#f7fbff', '#e2f0fb', '#0369a1', '#ffffff', '#ffffff', '#0f2a3d', '#bfdbe8', ['#0369a1', '#0891b2', '#0d9488', '#2563eb', '#38bdf8', '#1d4ed8', '#0f766e'], '#0369a1'],
    ['#08151f', '#102634', '#0ea5e9', '#082f49', '#0d1c27', '#e0f2fe', '#1e3f53', ['#38bdf8', '#22d3ee', '#2dd4bf', '#60a5fa', '#818cf8', '#0ea5e9', '#14b8a6'], '#38bdf8']),
  defineMapTheme('sunset', '日落', '温暖橙红与紫罗兰',
    ['#fffaf6', '#ffeadd', '#9a3412', '#ffffff', '#ffffff', '#3b2118', '#f0c8b3', ['#ea580c', '#f59e0b', '#e11d48', '#7c3aed', '#db2777', '#b45309', '#be123c'], '#ea580c'],
    ['#1a100c', '#2b1a13', '#fb923c', '#431407', '#21140f', '#ffedd5', '#4c2e20', ['#fb923c', '#fbbf24', '#fb7185', '#a78bfa', '#f472b6', '#fdba74', '#f43f5e'], '#fb923c']),
  defineMapTheme('sakura', '樱花', '柔和粉调，轻盈温柔',
    ['#fffafc', '#ffe8f0', '#be185d', '#ffffff', '#ffffff', '#4a1d32', '#f2c7da', ['#be185d', '#ec4899', '#d946ef', '#8b5cf6', '#f472b6', '#e11d48'], '#be185d'],
    ['#1a0f16', '#2a1723', '#f472b6', '#500724', '#20121b', '#fce7f3', '#4a2839', ['#f472b6', '#f9a8d4', '#e879f9', '#c084fc', '#fb7185', '#be185d'], '#f472b6']),
  defineMapTheme('mono', '极简', '黑白灰的克制设计',
    ['#ffffff', '#f1f1f1', '#111827', '#ffffff', '#ffffff', '#111827', '#d4d4d8', ['#111827', '#374151', '#6b7280', '#9ca3af', '#1f2937'], '#111827'],
    ['#111111', '#222222', '#f4f4f5', '#111111', '#1b1b1b', '#f4f4f5', '#3f3f46', ['#e4e4e7', '#a1a1aa', '#d4d4d8', '#71717a', '#fafafa'], '#e4e4e7']),
  defineMapTheme('amber', '琥珀', '温暖醇厚的琥珀棕金',
    ['#fffaf3', '#f7ead8', '#b45309', '#ffffff', '#ffffff', '#3f2a14', '#e6cfae', ['#b45309', '#d97706', '#f59e0b', '#ea580c', '#a16207', '#ca8a04'], '#b45309'],
    ['#1b1208', '#2c1d0f', '#f59e0b', '#2b1a05', '#22170c', '#fde8c8', '#4a3520', ['#fbbf24', '#fb923c', '#f59e0b', '#f97316', '#facc15', '#fdba74'], '#fbbf24']),
  defineMapTheme('glacier', '冰川', '冷冽纯净的冰蓝色调',
    ['#f7fbff', '#e6f2fb', '#0e7490', '#ffffff', '#ffffff', '#123347', '#c3dceb', ['#0e7490', '#0ea5e9', '#38bdf8', '#6366f1', '#14b8a6', '#3b82f6'], '#0e7490'],
    ['#07131f', '#112537', '#22d3ee', '#062a33', '#0c1c2b', '#d9f3ff', '#1f3d54', ['#67e8f9', '#38bdf8', '#22d3ee', '#818cf8', '#2dd4bf', '#60a5fa'], '#22d3ee']),
  defineMapTheme('mint', '薄荷', '清凉通透的夏日薄荷',
    ['#f4fcf9', '#e0f4ee', '#0f766e', '#ffffff', '#ffffff', '#123b35', '#bfe3da', ['#0f766e', '#14b8a6', '#2dd4bf', '#10b981', '#06b6d4', '#84cc16'], '#0f766e'],
    ['#071a17', '#0f2e28', '#2dd4bf', '#052e2b', '#0c2622', '#d5f7ef', '#1b4a42', ['#5eead4', '#2dd4bf', '#34d399', '#22d3ee', '#a3e635', '#4ade80'], '#2dd4bf']),
  defineMapTheme('lavender', '薰衣草', '柔和舒缓的香草紫',
    ['#faf8ff', '#efeafc', '#7c3aed', '#ffffff', '#ffffff', '#2e2350', '#dcd2f3', ['#7c3aed', '#8b5cf6', '#a855f7', '#6366f1', '#c084fc', '#4f46e5'], '#7c3aed'],
    ['#15112a', '#241c44', '#a78bfa', '#1e1338', '#1b1730', '#ede7ff', '#3c3160', ['#c4b5fd', '#a78bfa', '#c084fc', '#818cf8', '#e879f9', '#60a5fa'], '#a78bfa']),
  defineMapTheme('matcha', '抹茶', '清新回甘的日式茶绿',
    ['#f9fcf5', '#eaf4e2', '#3f6212', '#ffffff', '#ffffff', '#26351b', '#d2e5c2', ['#3f6212', '#65a30d', '#84cc16', '#15803d', '#0d9488', '#a3e635'], '#3f6212'],
    ['#111a0c', '#1e2f14', '#a3e635', '#1a2b0c', '#16220f', '#ebf6dc', '#344d22', ['#bef264', '#a3e635', '#84cc16', '#4ade80', '#2dd4bf', '#d9f99d'], '#a3e635']),
  defineMapTheme('coffee', '咖啡', '深烘焙咖啡的醇厚配色',
    ['#fdf8f3', '#f1e6d8', '#6b3f1d', '#ffffff', '#ffffff', '#3f2b1a', '#e3d0ba', ['#6b3f1d', '#8b5e3c', '#b07040', '#a16207', '#7c2d12', '#d97706'], '#6b3f1d'],
    ['#1a120c', '#2a1d14', '#c08552', '#2a1608', '#211710', '#f0e1d0', '#4a3728', ['#d9a066', '#c08552', '#e6b980', '#fbbf24', '#fb923c', '#a78bfa'], '#c08552']),
  defineMapTheme('wheat', '麦田', '金色麦浪般的丰收暖意',
    ['#fffdf5', '#f5efd9', '#a16207', '#ffffff', '#ffffff', '#463a19', '#e7dcb8', ['#a16207', '#ca8a04', '#eab308', '#d97706', '#65a30d', '#b45309'], '#a16207'],
    ['#1b170c', '#2b2514', '#facc15', '#33270a', '#221d10', '#f7efd4', '#4d4125', ['#fde047', '#facc15', '#fbbf24', '#fb923c', '#a3e635', '#fcd34d'], '#facc15']),
  defineMapTheme('coral', '珊瑚', '明快活泼的珊瑚红',
    ['#fff8f7', '#fde8e5', '#e05a47', '#ffffff', '#ffffff', '#472624', '#f5cfc9', ['#e05a47', '#fb7185', '#f97316', '#f43f5e', '#ec4899', '#f59e0b'], '#e05a47'],
    ['#201110', '#331a18', '#fb7185', '#3a0f18', '#281614', '#ffe4df', '#5a322d', ['#fb7185', '#fda4af', '#fb923c', '#f472b6', '#f87171', '#fbbf24'], '#fb7185']),
  defineMapTheme('midnight', '午夜', '深邃安静的午夜藏蓝',
    ['#f6f8fc', '#e8eef7', '#1e3a8a', '#ffffff', '#ffffff', '#1e293b', '#cbd8eb', ['#1e3a8a', '#2563eb', '#3b82f6', '#6366f1', '#0ea5e9', '#475569'], '#1e3a8a'],
    ['#090f1c', '#14213a', '#60a5fa', '#0b1a33', '#101a2d', '#e2ecfa', '#23375a', ['#60a5fa', '#3b82f6', '#818cf8', '#38bdf8', '#a5b4fc', '#93c5fd'], '#60a5fa']),
  defineMapTheme('aurora', '极光', '梦幻流动的极光色彩',
    ['#f5fbff', '#e3f4fb', '#0f766e', '#ffffff', '#ffffff', '#173042', '#c1dfe8', ['#0f766e', '#22c55e', '#06b6d4', '#8b5cf6', '#3b82f6', '#ec4899'], '#0f766e'],
    ['#07131a', '#102733', '#5eead4', '#052e2b', '#0c1c26', '#dff7f6', '#1e4652', ['#5eead4', '#a3e635', '#38bdf8', '#c084fc', '#60a5fa', '#f472b6'], '#5eead4']),
  defineMapTheme('vaporwave', '蒸汽波', '粉紫霓虹的复古未来',
    ['#fff5fd', '#fbe6fb', '#c026d3', '#ffffff', '#ffffff', '#3b1d4f', '#e9c5ef', ['#c026d3', '#d946ef', '#8b5cf6', '#ec4899', '#06b6d4', '#f472b6'], '#c026d3'],
    ['#160d24', '#281540', '#ff71ce', '#2a0a3c', '#1f1230', '#f9dcff', '#4e2a69', ['#ff71ce', '#01cdfe', '#05ffa1', '#b967ff', '#fffb96', '#ff9dd9'], '#ff71ce']),
  defineMapTheme('cyberpunk', '赛博朋克', '霓虹青与洋红的未来都市',
    ['#f7f5ff', '#e9e4ff', '#7c3aed', '#ffffff', '#ffffff', '#1b1533', '#d4c9f5', ['#7c3aed', '#06b6d4', '#ec4899', '#22d3ee', '#f43f5e', '#a3e635'], '#7c3aed'],
    ['#090714', '#191133', '#00f0ff', '#001a1f', '#120f24', '#e6e0ff', '#2e2455', ['#00f0ff', '#ff00a0', '#a855f7', '#22d3ee', '#f43f5e', '#a3e635'], '#00f0ff']),
  defineMapTheme('vintage', '复古报纸', '泛黄纸张与旧式印刷感',
    ['#f6ecd9', '#eee0c8', '#6b4e2e', '#ffffff', '#fbf5e9', '#3d3122', '#d8c7a7', ['#6b4e2e', '#8b6b43', '#a16207', '#7f5539', '#9a6b2f', '#6b705c'], '#6b4e2e'],
    ['#1e1912', '#2e2519', '#d4b483', '#2b1d0d', '#261f16', '#efe2ca', '#4e402c', ['#d4b483', '#c9a35a', '#b08968', '#e6ccb2', '#a68a64', '#d6bfa0'], '#d4b483']),
  defineMapTheme('ink', '水墨', '东方极简的黑白墨韵',
    ['#fbfbfb', '#eeeeee', '#111827', '#ffffff', '#ffffff', '#171717', '#d4d4d4', ['#111827', '#404040', '#525252', '#737373', '#1f2937', '#6b7280'], '#111827'],
    ['#0f0f0f', '#1f1f1f', '#f5f5f5', '#111111', '#1a1a1a', '#f5f5f5', '#3a3a3a', ['#e5e5e5', '#a3a3a3', '#d4d4d4', '#737373', '#fafafa', '#9ca3af'], '#e5e5e5']),
  defineMapTheme('morandi', '莫兰迪', '低饱和的温柔高级灰',
    ['#f7f5f2', '#ece7e1', '#7c6f64', '#ffffff', '#ffffff', '#3f3a35', '#d8cfc4', ['#7c6f64', '#9c8f83', '#a8998a', '#8f9d8c', '#8a95a5', '#b08f8f'], '#7c6f64'],
    ['#1b1815', '#2b2621', '#b8a99a', '#231c15', '#211d19', '#ede7df', '#473e35', ['#b8a99a', '#9c8f83', '#a8b5a3', '#a3adbd', '#c4a6a6', '#d4cbc0'], '#b8a99a']),
  defineMapTheme('macaron', '马卡龙', '粉嫩甜美的马卡龙色系',
    ['#fffdfd', '#fbeff3', '#ec4899', '#ffffff', '#ffffff', '#4a2736', '#f2cfe0', ['#ec4899', '#f59e0b', '#22d3ee', '#a78bfa', '#34d399', '#fb7185'], '#ec4899'],
    ['#1d141a', '#2d1e28', '#f9a8d4', '#4a1532', '#241922', '#fce7f3', '#52303f', ['#f9a8d4', '#fde68a', '#67e8f9', '#c4b5fd', '#6ee7b7', '#fda4af'], '#f9a8d4']),
  defineMapTheme('candy', '糖果', '缤纷高甜的糖果配色',
    ['#fffaff', '#f9e8fb', '#db2777', '#ffffff', '#ffffff', '#401a37', '#f1c6e8', ['#db2777', '#8b5cf6', '#06b6d4', '#f59e0b', '#22c55e', '#f472b6'], '#db2777'],
    ['#1c0f1d', '#2e1730', '#f472b6', '#3a0d2b', '#251529', '#ffe4f5', '#4d2a50', ['#f472b6', '#c084fc', '#22d3ee', '#fbbf24', '#4ade80', '#f9a8d4'], '#f472b6']),
  defineMapTheme('autumn', '秋枫', '层林尽染的暖橙秋色',
    ['#fffaf3', '#f7e9d7', '#b45309', '#ffffff', '#ffffff', '#442a17', '#e9d1b6', ['#b45309', '#c2410c', '#d97706', '#ca8a04', '#9a3412', '#ea580c'], '#b45309'],
    ['#1c1209', '#2d1d10', '#fb923c', '#35170a', '#21160d', '#f8e6d3', '#4c3220', ['#fb923c', '#f59e0b', '#fdba74', '#f97316', '#facc15', '#f87171'], '#fb923c']),
  defineMapTheme('winter', '冬日', '素净清冷的雪后蓝白',
    ['#f7faff', '#e8f1fa', '#3b82f6', '#ffffff', '#ffffff', '#1c3148', '#cbdff2', ['#3b82f6', '#60a5fa', '#38bdf8', '#818cf8', '#0ea5e9', '#64748b'], '#3b82f6'],
    ['#0b1524', '#172a44', '#93c5fd', '#0c1e3a', '#101e32', '#e3efff', '#233d5d', ['#93c5fd', '#60a5fa', '#7dd3fc', '#a5b4fc', '#38bdf8', '#cbd5e1'], '#93c5fd']),
  defineMapTheme('tropical', '热带', '明快热烈的热带雨林',
    ['#f7fdf6', '#e2f3dd', '#0f766e', '#ffffff', '#ffffff', '#1a3327', '#c5e1d0', ['#0f766e', '#16a34a', '#f59e0b', '#0ea5e9', '#f43f5e', '#14b8a6'], '#0f766e'],
    ['#08160f', '#132b1d', '#34d399', '#052e1c', '#0d1e16', '#dcfce7', '#1f4431', ['#34d399', '#fbbf24', '#38bdf8', '#fb7185', '#2dd4bf', '#a3e635'], '#34d399']),
  defineMapTheme('coast', '海岸', '海天相接的清爽蓝绿',
    ['#f7fbff', '#e3f1fa', '#0e7490', '#ffffff', '#ffffff', '#143243', '#c2dbe6', ['#0e7490', '#0284c7', '#38bdf8', '#14b8a6', '#f59e0b', '#6366f1'], '#0e7490'],
    ['#07141c', '#112833', '#38bdf8', '#07293a', '#0c1c26', '#e0f2fe', '#1e404f', ['#38bdf8', '#22d3ee', '#2dd4bf', '#fbbf24', '#818cf8', '#60a5fa'], '#38bdf8']),
  defineMapTheme('desert', '沙漠', '沙丘与驼铃的暖色风情',
    ['#fdf9f1', '#f2e8d3', '#b45309', '#ffffff', '#ffffff', '#40321b', '#e5d4b5', ['#b45309', '#c2853b', '#d97706', '#ca8a04', '#92400e', '#a16207'], '#b45309'],
    ['#1d160c', '#2e2213', '#e6b980', '#2b1c0a', '#211a10', '#f5e7d0', '#4e3b24', ['#e6b980', '#d4a373', '#fbbf24', '#fb923c', '#fcd34d', '#a3e635'], '#e6b980']),
  defineMapTheme('wisteria', '紫藤', '淡雅绵长的紫藤花色',
    ['#faf7ff', '#efe6fa', '#8b5cf6', '#ffffff', '#ffffff', '#332350', '#dbcdf0', ['#8b5cf6', '#a855f7', '#c084fc', '#6366f1', '#d946ef', '#7c3aed'], '#8b5cf6'],
    ['#161024', '#271b40', '#c084fc', '#241238', '#1c1630', '#f0e6ff', '#3f2c63', ['#c084fc', '#a78bfa', '#e879f9', '#818cf8', '#d8b4fe', '#60a5fa'], '#c084fc']),
  defineMapTheme('peach', '蜜桃', '甜美温暖的蜜桃橙粉',
    ['#fff9f5', '#fdeadd', '#e07a4f', '#ffffff', '#ffffff', '#432a1d', '#f2d1bb', ['#e07a4f', '#fb923c', '#f472b6', '#f59e0b', '#fb7185', '#fbbf24'], '#e07a4f'],
    ['#1f150e', '#301f15', '#fb923c', '#36160a', '#251911', '#ffe9db', '#523222', ['#fb923c', '#fda4af', '#f472b6', '#fbbf24', '#fb7185', '#fdba74'], '#fb923c']),
  defineMapTheme('lemon', '柠檬', '清新明快的柠檬黄绿',
    ['#fffef5', '#faf5d4', '#ca8a04', '#ffffff', '#ffffff', '#423a17', '#eae0b3', ['#ca8a04', '#eab308', '#a3e635', '#f59e0b', '#84cc16', '#d97706'], '#ca8a04'],
    ['#1a180b', '#2b2812', '#fde047', '#2d2607', '#201d0f', '#fef9c3', '#4b4420', ['#fde047', '#facc15', '#a3e635', '#fbbf24', '#bef264', '#fdba74'], '#fde047']),
  defineMapTheme('starry', '星空', '深邃浪漫的璀璨星夜',
    ['#f7f8ff', '#e8eaf8', '#4338ca', '#ffffff', '#ffffff', '#1d1f4b', '#ccd0ee', ['#4338ca', '#6366f1', '#8b5cf6', '#0ea5e9', '#ec4899', '#f59e0b'], '#4338ca'],
    ['#060818', '#111633', '#818cf8', '#0b0f2e', '#0c1024', '#e0e4ff', '#252b58', ['#818cf8', '#60a5fa', '#c084fc', '#f472b6', '#fbbf24', '#38bdf8'], '#818cf8']),
  defineMapTheme('volcano', '火山', '炽热奔放的熔岩红橙',
    ['#fff8f5', '#f7e5dd', '#b91c1c', '#ffffff', '#ffffff', '#421b16', '#e8c8be', ['#b91c1c', '#dc2626', '#ea580c', '#f97316', '#991b1b', '#f59e0b'], '#b91c1c'],
    ['#190b0a', '#2d1412', '#f87171', '#350b0b', '#201110', '#ffe4e0', '#4c2522', ['#f87171', '#fb923c', '#ef4444', '#fbbf24', '#fdba74', '#fca5a5'], '#f87171']),
  defineMapTheme('emerald', '翡翠', '通透浓郁的宝石绿',
    ['#f5fbf8', '#e2f3ea', '#047857', '#ffffff', '#ffffff', '#12362b', '#c3e0d0', ['#047857', '#059669', '#10b981', '#14b8a6', '#0d9488', '#84cc16'], '#047857'],
    ['#061c14', '#0d3325', '#34d399', '#052e20', '#0b241b', '#d7f8e9', '#194a38', ['#34d399', '#2dd4bf', '#4ade80', '#6ee7b7', '#a3e635', '#22d3ee'], '#34d399']),
]

export function getMapTheme(id: string): MapThemeDefinition {
  return MAP_THEMES.find((t) => t.id === id) ?? MAP_THEMES[0]
}

export function resolveMapTheme(id: string, isDark: boolean): ResolvedMapTheme {
  const def = getMapTheme(id)
  return isDark ? def.dark : def.light
}
