export type MarkerGroup = 'priority' | 'progress' | 'flag' | 'star' | 'smiley' | 'symbol'

export interface MarkerDef {
  id: string
  group: MarkerGroup
  label: string
  icon: string
  color?: string
  progress?: number
}

const PRIORITY_COLORS = ['#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6']
const FLAG_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6']
const STAR_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6']

export const MARKERS: MarkerDef[] = [
  ...Array.from({ length: 9 }, (_, i) => ({
    id: `priority-${i + 1}`,
    group: 'priority' as const,
    label: `优先级 ${i + 1}`,
    icon: String(i + 1),
    color: PRIORITY_COLORS[i],
  })),
  { id: 'task-start', group: 'progress', label: '进度 0%', icon: '0%', progress: 0, color: '#94a3b8' },
  { id: 'task-quarter', group: 'progress', label: '进度 25%', icon: '25%', progress: 25, color: '#3b82f6' },
  { id: 'task-half', group: 'progress', label: '进度 50%', icon: '50%', progress: 50, color: '#0ea5e9' },
  { id: 'task-3quar', group: 'progress', label: '进度 75%', icon: '75%', progress: 75, color: '#f59e0b' },
  { id: 'task-done', group: 'progress', label: '进度 100%', icon: '100%', progress: 100, color: '#22c55e' },
  ...FLAG_COLORS.map((color, i) => ({
    id: `flag-${['red', 'orange', 'yellow', 'green', 'blue', 'purple'][i]}`,
    group: 'flag' as const,
    label: '旗标',
    icon: '⚑',
    color,
  })),
  ...STAR_COLORS.map((color, i) => ({
    id: `star-${['red', 'orange', 'yellow', 'green', 'blue', 'purple'][i]}`,
    group: 'star' as const,
    label: '星标',
    icon: '★',
    color,
  })),
  { id: 'smiley-smile', group: 'smiley', label: '微笑', icon: '🙂' },
  { id: 'smiley-laugh', group: 'smiley', label: '大笑', icon: '😄' },
  { id: 'smiley-surprise', group: 'smiley', label: '惊讶', icon: '😮' },
  { id: 'smiley-sad', group: 'smiley', label: '难过', icon: '😢' },
  { id: 'smiley-angry', group: 'smiley', label: '生气', icon: '😠' },
  { id: 'smiley-cry', group: 'smiley', label: '哭泣', icon: '😭' },
  { id: 'smiley-think', group: 'smiley', label: '思考', icon: '🤔' },
  { id: 'symbol-check', group: 'symbol', label: '完成', icon: '✓', color: '#22c55e' },
  { id: 'symbol-warning', group: 'symbol', label: '警告', icon: '⚠', color: '#f59e0b' },
  { id: 'symbol-question', group: 'symbol', label: '疑问', icon: '?', color: '#3b82f6' },
  { id: 'symbol-exclamation', group: 'symbol', label: '重要', icon: '!', color: '#ef4444' },
  { id: 'symbol-heart', group: 'symbol', label: '喜欢', icon: '♥', color: '#ec4899' },
  { id: 'symbol-thumb-up', group: 'symbol', label: '点赞', icon: '👍' },
  { id: 'symbol-idea', group: 'symbol', label: '灵感', icon: '💡' },
  { id: 'symbol-fire', group: 'symbol', label: '紧急', icon: '🔥' },
  { id: 'symbol-star', group: 'symbol', label: '重点', icon: '⭐' },
]

const MARKER_MAP = new Map(MARKERS.map((m) => [m.id, m]))

export function getMarker(id: string): MarkerDef | undefined {
  return MARKER_MAP.get(id)
}

export function markerProgress(id: string): number | undefined {
  return MARKER_MAP.get(id)?.progress
}

export const MARKER_GROUPS: Array<{ id: MarkerGroup; label: string }> = [
  { id: 'priority', label: '优先级' },
  { id: 'progress', label: '任务进度' },
  { id: 'flag', label: '旗标' },
  { id: 'star', label: '星标' },
  { id: 'smiley', label: '表情' },
  { id: 'symbol', label: '符号' },
]
