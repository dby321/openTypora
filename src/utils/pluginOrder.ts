export function normalizeEnabledOrder(
  registryIds: string[],
  enabled: Record<string, boolean>,
  savedOrder: string[],
): string[] {
  const active = new Set(registryIds.filter((id) => enabled[id] === true))
  const result: string[] = []
  const seen = new Set<string>()
  for (const id of [...savedOrder, ...registryIds]) {
    if (!active.has(id) || seen.has(id)) continue
    seen.add(id)
    result.push(id)
  }
  return result
}

export function reorderPluginIds(
  order: string[],
  sourceId: string,
  targetId: string,
  position: 'before' | 'after',
): string[] {
  if (sourceId === targetId || !order.includes(sourceId) || !order.includes(targetId)) return [...order]
  const next = order.filter((id) => id !== sourceId)
  const targetIndex = next.indexOf(targetId)
  next.splice(position === 'before' ? targetIndex : targetIndex + 1, 0, sourceId)
  return next
}
