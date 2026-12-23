export interface DraftWatchTab {
  id: string
  title: string
  version: number
  dirty: boolean
  path: string | null
}

export function buildDraftWatchSignature(tabs: DraftWatchTab[]): string {
  return tabs
    .filter((t) => !t.path && t.dirty)
    .map((t) => t.id + ':' + t.version + ':' + t.title)
    .join('|')
}

export function buildSessionWatchSignature(
  activeId: string | null,
  tabs: Array<{ path: string | null }>,
): string {
  return JSON.stringify([activeId, tabs.map((t) => t.path)])
}
