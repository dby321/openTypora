export type ThemeId = 'default' | 'github' | 'sepia' | 'nord' | 'solarized' | 'rose'

export interface ThemePalette {
  background: string
  foreground: string
  panel: string
  border: string
  muted: string
  primary: string
  selection: string
}

export interface ThemeDefinition {
  id: ThemeId
  name: string
  description: string
  light: ThemePalette
  dark: ThemePalette
}

export const THEMES: ThemeDefinition[] = [
  {
    id: 'default',
    name: '默认',
    description: '简洁明亮的现代风格',
    light: {
      background: '#ffffff',
      foreground: '#18181b',
      panel: '#fafafa',
      border: '#e4e4e7',
      muted: '#71717a',
      primary: '#2563eb',
      selection: '#2563eb33',
    },
    dark: {
      background: '#0b0b0e',
      foreground: '#e4e4e7',
      panel: '#161619',
      border: '#2a2a2f',
      muted: '#a1a1aa',
      primary: '#60a5fa',
      selection: '#60a5fa40',
    },
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'GitHub 文档经典配色',
    light: {
      background: '#ffffff',
      foreground: '#1f2328',
      panel: '#f6f8fa',
      border: '#d0d7de',
      muted: '#656d76',
      primary: '#0969da',
      selection: '#0969da33',
    },
    dark: {
      background: '#0d1117',
      foreground: '#e6edf3',
      panel: '#161b22',
      border: '#30363d',
      muted: '#8b949e',
      primary: '#58a6ff',
      selection: '#58a6ff40',
    },
  },
  {
    id: 'sepia',
    name: '羊皮纸',
    description: '温暖护眼的纸感阅读色',
    light: {
      background: '#f8f3e9',
      foreground: '#3b3123',
      panel: '#f1e9db',
      border: '#ddd0ba',
      muted: '#7a6a55',
      primary: '#b45309',
      selection: '#b4530933',
    },
    dark: {
      background: '#1f1a14',
      foreground: '#ebe1d0',
      panel: '#292218',
      border: '#3d3327',
      muted: '#a6957f',
      primary: '#d9a066',
      selection: '#d9a06640',
    },
  },
  {
    id: 'nord',
    name: '北欧',
    description: '低饱和的冷静蓝灰色调',
    light: {
      background: '#eceff4',
      foreground: '#2e3440',
      panel: '#e5e9f0',
      border: '#d8dee9',
      muted: '#4c566a',
      primary: '#5e81ac',
      selection: '#5e81ac40',
    },
    dark: {
      background: '#2e3440',
      foreground: '#eceff4',
      panel: '#3b4252',
      border: '#434c5e',
      muted: '#9aa5b8',
      primary: '#88c0d0',
      selection: '#88c0d040',
    },
  },
  {
    id: 'solarized',
    name: '日光',
    description: 'Solarized 经典护眼色',
    light: {
      background: '#fdf6e3',
      foreground: '#586e75',
      panel: '#eee8d5',
      border: '#dcd5c1',
      muted: '#93a1a1',
      primary: '#268bd2',
      selection: '#268bd233',
    },
    dark: {
      background: '#002b36',
      foreground: '#93a1a1',
      panel: '#073642',
      border: '#0f4a57',
      muted: '#839496',
      primary: '#2aa198',
      selection: '#2aa19840',
    },
  },
  {
    id: 'rose',
    name: '樱花',
    description: '柔和粉调的轻松氛围',
    light: {
      background: '#fff7f9',
      foreground: '#3d2b33',
      panel: '#fdf0f4',
      border: '#f3dbe2',
      muted: '#9a7683',
      primary: '#e11d74',
      selection: '#e11d7433',
    },
    dark: {
      background: '#1a1216',
      foreground: '#f3e6ec',
      panel: '#241820',
      border: '#3a2630',
      muted: '#b08b9c',
      primary: '#f472b6',
      selection: '#f472b640',
    },
  },
]

export function getTheme(id: ThemeId): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}
