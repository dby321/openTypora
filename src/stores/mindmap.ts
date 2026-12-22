import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type {
  Boundary,
  MindMapDocument,
  Relationship,
  Sheet,
  StructureType,
  Summary,
  Topic,
  TopicAttachment,
  TopicImage,
  TopicStyle,
} from '../mindmap/types'
import { MINDMAP_TEMPLATES, makeDocument, makeSheet, makeTopic, uid } from '../mindmap/templates'
import { resolveMapTheme } from '../mindmap/themes'

interface TopicEntry {
  topic: Topic
  parent: Topic | null
  index: number
}

const MAX_HISTORY = 60

function findTopicEntry(root: Topic, id: string): TopicEntry | null {
  if (root.id === id) return { topic: root, parent: null, index: -1 }
  const stack: Array<{ topic: Topic; parent: Topic; index: number }> = []
  for (let i = root.children.length - 1; i >= 0; i--) {
    stack.push({ topic: root.children[i], parent: root, index: i })
  }
  while (stack.length > 0) {
    const item = stack.pop()!
    if (item.topic.id === id) return item
    for (let i = item.topic.children.length - 1; i >= 0; i--) {
      stack.push({ topic: item.topic.children[i], parent: item.topic, index: i })
    }
  }
  return null
}

function cloneTopic(topic: Topic, idMap?: Map<string, string>): Topic {
  const id = uid()
  idMap?.set(topic.id, id)
  return {
    ...topic,
    id,
    children: (topic.children || []).map((child) => cloneTopic(child, idMap)),
    notes: topic.notes,
    labels: topic.labels ? [...topic.labels] : undefined,
    markers: topic.markers ? [...topic.markers] : undefined,
    image: topic.image ? { ...topic.image } : undefined,
    attachments: topic.attachments ? topic.attachments.map((a) => ({ ...a })) : undefined,
    style: topic.style ? { ...topic.style } : undefined,
  }
}

function normalizeTopic(raw: any): Topic {
  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : uid(),
    title: typeof raw?.title === 'string' ? raw.title : '主题',
    children: Array.isArray(raw?.children) ? raw.children.map(normalizeTopic) : [],
    notes: typeof raw?.notes === 'string' ? raw.notes : undefined,
    labels: Array.isArray(raw?.labels) ? raw.labels.filter((v: unknown) => typeof v === 'string') : undefined,
    href: typeof raw?.href === 'string' ? raw.href : undefined,
    image: raw?.image && typeof raw.image.src === 'string' ? { ...raw.image } : undefined,
    attachments: Array.isArray(raw?.attachments) ? raw.attachments : undefined,
    markers: Array.isArray(raw?.markers) ? raw.markers.filter((v: unknown) => typeof v === 'string') : undefined,
    style: raw?.style && typeof raw.style === 'object' ? { ...raw.style } : undefined,
    collapsed: Boolean(raw?.collapsed),
    structure: raw?.structure,
  }
}

function normalizeSheet(raw: any): Sheet {
  const root = normalizeTopic(raw?.root ?? { title: '中心主题' })
  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : uid('sheet'),
    title: typeof raw?.title === 'string' && raw.title ? raw.title : '画布 1',
    root,
    structure: raw?.structure || 'mindmap',
    theme: raw?.theme || 'classic',
    relationships: Array.isArray(raw?.relationships) ? raw.relationships : [],
    boundaries: Array.isArray(raw?.boundaries) ? raw.boundaries : [],
    summaries: Array.isArray(raw?.summaries) ? raw.summaries : [],
    background: typeof raw?.background === 'string' ? raw.background : undefined,
    lineStyle: raw?.lineStyle || 'solid',
    lineWidth: typeof raw?.lineWidth === 'number' ? raw.lineWidth : 2,
  }
}

function normalizeDocument(raw: any): MindMapDocument {
  const sheets = Array.isArray(raw?.sheets) && raw.sheets.length > 0 ? raw.sheets.map(normalizeSheet) : [makeSheet(makeTopic('中心主题'))]
  return { version: typeof raw?.version === 'string' ? raw.version : '1.0', sheets }
}

function collectSubtreeIds(topic: Topic, set: Set<string>) {
  set.add(topic.id)
  for (const child of topic.children || []) collectSubtreeIds(child, set)
}

function isDescendant(topic: Topic, id: string): boolean {
  for (const child of topic.children || []) {
    if (child.id === id || isDescendant(child, id)) return true
  }
  return false
}

export type StylePatch = { [K in keyof TopicStyle]?: TopicStyle[K] | null }

export const useMindmapStore = defineStore('mindmap', () => {
  const doc = ref<MindMapDocument>(makeDocument('中心主题', []))
  const activeSheetId = ref<string>(doc.value.sheets[0].id)
  const selectedIds = ref<string[]>([doc.value.sheets[0].root.id])
  const selectedRelationshipId = ref<string | null>(null)
  const selectedBoundaryId = ref<string | null>(null)
  const selectedSummaryId = ref<string | null>(null)
  const editingId = ref<string | null>(null)
  const filePath = ref<string | null>(null)
  const dirty = ref(false)
  const past = ref<string[]>([])
  const future = ref<string[]>([])
  const clipboard = ref<Topic | null>(null)

  let lastCoalesceKey = ''
  let lastCoalesceTime = 0

  const activeSheet = computed<Sheet>(() => {
    return doc.value.sheets.find((s) => s.id === activeSheetId.value) ?? doc.value.sheets[0]
  })
  const root = computed<Topic>(() => activeSheet.value.root)
  const selectedTopics = computed<Topic[]>(() =>
    selectedIds.value
      .map((id) => findTopicEntry(root.value, id)?.topic)
      .filter((t): t is Topic => Boolean(t)),
  )
  const canUndo = computed(() => past.value.length > 0)
  const canRedo = computed(() => future.value.length > 0)

  function snapshot(): string {
    return JSON.stringify(doc.value)
  }

  function mutate(fn: () => void, coalesceKey?: string) {
    const before = snapshot()
    fn()
    const now = Date.now()
    const coalesce = Boolean(coalesceKey) && coalesceKey === lastCoalesceKey && now - lastCoalesceTime < 900
    if (!coalesce) {
      past.value.push(before)
      if (past.value.length > MAX_HISTORY) past.value.shift()
      future.value = []
    }
    lastCoalesceKey = coalesceKey || ''
    lastCoalesceTime = now
    dirty.value = true
  }

  function ensureSheetValid() {
    if (!doc.value.sheets.some((s) => s.id === activeSheetId.value)) {
      activeSheetId.value = doc.value.sheets[0]?.id ?? ''
    }
  }

  function pruneSelection() {
    if (!doc.value.sheets.some((s) => s.id === activeSheetId.value)) {
      activeSheetId.value = doc.value.sheets[0]?.id ?? ''
    }
    const sheet = activeSheet.value
    selectedIds.value = selectedIds.value.filter((id) => Boolean(findTopicEntry(sheet.root, id)))
    if (selectedIds.value.length === 0) selectedIds.value = [sheet.root.id]
    selectedRelationshipId.value = sheet.relationships.some((r) => r.id === selectedRelationshipId.value)
      ? selectedRelationshipId.value
      : null
    selectedBoundaryId.value = sheet.boundaries.some((b) => b.id === selectedBoundaryId.value)
      ? selectedBoundaryId.value
      : null
    selectedSummaryId.value = (sheet.summaries || []).some((s) => s.id === selectedSummaryId.value)
      ? selectedSummaryId.value
      : null
    if (editingId.value && !findTopicEntry(sheet.root, editingId.value)) editingId.value = null
  }

  function undo() {
    const prev = past.value.pop()
    if (!prev) return
    future.value.push(snapshot())
    doc.value = JSON.parse(prev) as MindMapDocument
    ensureSheetValid()
    pruneSelection()
    dirty.value = true
    lastCoalesceKey = ''
  }

  function redo() {
    const next = future.value.pop()
    if (!next) return
    past.value.push(snapshot())
    doc.value = JSON.parse(next) as MindMapDocument
    ensureSheetValid()
    pruneSelection()
    dirty.value = true
    lastCoalesceKey = ''
  }

  function loadDocument(newDoc: MindMapDocument, path: string | null = null) {
    doc.value = normalizeDocument(newDoc)
    activeSheetId.value = doc.value.sheets[0].id
    selectedIds.value = [doc.value.sheets[0].root.id]
    selectedRelationshipId.value = null
    selectedBoundaryId.value = null
    selectedSummaryId.value = null
    editingId.value = null
    filePath.value = path
    dirty.value = false
    past.value = []
    future.value = []
    lastCoalesceKey = ''
  }

  function newDocument(templateId = 'blank') {
    const tpl = MINDMAP_TEMPLATES.find((t) => t.id === templateId) ?? MINDMAP_TEMPLATES[0]
    loadDocument(tpl.create(), null)
  }

  function markSaved(path?: string | null) {
    if (path !== undefined) filePath.value = path
    dirty.value = false
  }

  function findTopic(id: string): Topic | null {
    return findTopicEntry(root.value, id)?.topic ?? null
  }

  function findEntry(id: string): TopicEntry | null {
    return findTopicEntry(root.value, id)
  }

  function clearAuxSelection() {
    selectedRelationshipId.value = null
    selectedBoundaryId.value = null
    selectedSummaryId.value = null
  }

  function selectTopic(id: string, additive = false) {
    if (!findTopicEntry(root.value, id)) return
    clearAuxSelection()
    if (additive) {
      if (selectedIds.value.includes(id)) {
        if (selectedIds.value.length > 1) selectedIds.value = selectedIds.value.filter((x) => x !== id)
      } else {
        selectedIds.value = [...selectedIds.value, id]
      }
    } else {
      selectedIds.value = [id]
    }
  }

  function selectMany(ids: string[]) {
    const valid = ids.filter((id) => Boolean(findTopicEntry(root.value, id)))
    if (valid.length > 0) selectedIds.value = valid
    clearAuxSelection()
  }

  function clearSelection() {
    clearAuxSelection()
    selectedIds.value = []
  }

  function selectRelationship(id: string | null) {
    selectedRelationshipId.value = id
    selectedIds.value = []
    selectedBoundaryId.value = null
    selectedSummaryId.value = null
  }

  function selectBoundary(id: string | null) {
    selectedBoundaryId.value = id
    selectedIds.value = []
    selectedRelationshipId.value = null
    selectedSummaryId.value = null
  }

  function selectSummary(id: string | null) {
    selectedSummaryId.value = id
    selectedIds.value = []
    selectedRelationshipId.value = null
    selectedBoundaryId.value = null
  }

  function setEditing(id: string | null) {
    editingId.value = id
  }

  function addChild(parentId?: string): string | null {
    const targetId = parentId ?? selectedIds.value[0] ?? root.value.id
    const parent = findTopic(targetId)
    if (!parent) return null
    parent.collapsed = false
    const child = makeTopic('新主题')
    mutate(() => {
      parent.children.push(child)
    })
    clearAuxSelection()
    selectedIds.value = [child.id]
    editingId.value = child.id
    return child.id
  }

  function addSibling(topicId?: string): string | null {
    const refId = topicId ?? selectedIds.value[0] ?? root.value.id
    if (refId === root.value.id) return addChild(root.value.id)
    const entry = findEntry(refId)
    if (!entry || !entry.parent) return addChild(refId)
    const sibling = makeTopic('新主题')
    const parent = entry.parent
    mutate(() => {
      parent.children.splice(entry.index + 1, 0, sibling)
    })
    clearAuxSelection()
    selectedIds.value = [sibling.id]
    editingId.value = sibling.id
    return sibling.id
  }

  function deleteSelected() {
    const ids = selectedIds.value.filter((id) => id !== root.value.id)
    if (ids.length === 0) return
    const removed = new Set<string>()
    for (const id of ids) {
      const topic = findTopic(id)
      if (topic) collectSubtreeIds(topic, removed)
    }
    // Choose a fallback selection: parent of first removed
    const firstEntry = findEntry(ids[0])
    const fallbackId = firstEntry?.parent?.id ?? root.value.id
    mutate(() => {
      for (const id of ids) {
        const entry = findEntry(id)
        if (entry?.parent) {
          const idx = entry.parent.children.findIndex((c) => c.id === id)
          if (idx >= 0) entry.parent.children.splice(idx, 1)
        }
      }
      const sheet = activeSheet.value
      sheet.relationships = sheet.relationships.filter((r) => !removed.has(r.from) && !removed.has(r.to))
      sheet.boundaries = sheet.boundaries.filter((b) => !removed.has(b.topicId))
      sheet.summaries = sheet.summaries
        .map((s) => ({ ...s, targetIds: s.targetIds.filter((tid) => !removed.has(tid)) }))
        .filter((s) => s.targetIds.length > 0)
    })
    clearAuxSelection()
    selectedIds.value = [fallbackId]
    editingId.value = null
  }

  function moveSibling(id: string, dir: -1 | 1) {
    const entry = findEntry(id)
    if (!entry?.parent) return
    const siblings = entry.parent.children
    const newIndex = entry.index + dir
    if (newIndex < 0 || newIndex >= siblings.length) return
    mutate(() => {
      const [item] = siblings.splice(entry.index, 1)
      siblings.splice(newIndex, 0, item)
    })
    selectedIds.value = [id]
  }

  function indentTopic(id: string): boolean {
    if (id === root.value.id) return false
    const entry = findEntry(id)
    if (!entry?.parent) return false
    const prev = entry.parent.children[entry.index - 1]
    if (!prev) return false
    mutate(() => {
      entry.parent!.children.splice(entry.index, 1)
      prev.children.push(entry.topic)
      prev.collapsed = false
    })
    selectedIds.value = [id]
    return true
  }

  function outdentTopic(id: string): boolean {
    if (id === root.value.id) return false
    const entry = findEntry(id)
    if (!entry?.parent || entry.parent.id === root.value.id) return false
    const parentEntry = findEntry(entry.parent.id)
    if (!parentEntry?.parent) return false
    mutate(() => {
      entry.parent!.children.splice(entry.index, 1)
      const parentIdx = parentEntry.parent!.children.findIndex((c) => c.id === parentEntry.topic.id)
      parentEntry.parent!.children.splice(parentIdx + 1, 0, entry.topic)
    })
    selectedIds.value = [id]
    return true
  }

  function toggleCollapse(id: string) {
    const topic = findTopic(id)
    if (!topic || topic.children.length === 0) return
    mutate(() => {
      topic.collapsed = !topic.collapsed
    })
    selectedIds.value = [id]
  }

  function setCollapsed(id: string, collapsed: boolean) {
    const topic = findTopic(id)
    if (!topic) return
    if (Boolean(topic.collapsed) === collapsed) return
    mutate(() => {
      topic.collapsed = collapsed
    })
  }

  function renameTopic(id: string, title: string) {
    const topic = findTopic(id)
    if (!topic) return
    mutate(
      () => {
        topic.title = title
      },
      `title:${id}`,
    )
  }

  function updateNotes(id: string, notes: string) {
    const topic = findTopic(id)
    if (!topic) return
    mutate(
      () => {
        topic.notes = notes || undefined
      },
      `notes:${id}`,
    )
  }

  function updateHref(id: string, href: string) {
    const topic = findTopic(id)
    if (!topic) return
    mutate(() => {
      topic.href = href.trim() || undefined
    })
  }

  function addLabel(id: string, label: string) {
    const topic = findTopic(id)
    const value = label.trim()
    if (!topic || !value) return
    if (topic.labels?.includes(value)) return
    mutate(() => {
      topic.labels = [...(topic.labels || []), value]
    })
  }

  function removeLabel(id: string, value: string) {
    const topic = findTopic(id)
    if (!topic || !topic.labels) return
    mutate(() => {
      topic.labels = topic.labels!.filter((l) => l !== value)
      if (topic.labels.length === 0) topic.labels = undefined
    })
  }

  function toggleMarker(id: string, markerId: string) {
    const topic = findTopic(id)
    if (!topic) return
    mutate(() => {
      const list = topic.markers || []
      if (list.includes(markerId)) {
        topic.markers = list.filter((m) => m !== markerId)
      } else {
        topic.markers = [...list, markerId]
      }
      if (topic.markers && topic.markers.length === 0) topic.markers = undefined
    })
  }

  function toggleMarkerMany(ids: string[], markerId: string) {
    if (ids.length === 0) return
    const topics = ids.map((id) => findTopic(id)).filter((t): t is Topic => Boolean(t))
    const allHave = topics.length > 0 && topics.every((t) => t.markers?.includes(markerId))
    mutate(() => {
      for (const topic of topics) {
        const list = topic.markers || []
        if (allHave) {
          topic.markers = list.filter((m) => m !== markerId)
        } else if (!list.includes(markerId)) {
          topic.markers = [...list, markerId]
        }
        if (topic.markers && topic.markers.length === 0) topic.markers = undefined
      }
    })
  }

  function applyStyle(ids: string[], patch: StylePatch, coalesceTag = 'style') {
    if (ids.length === 0) return
    mutate(
      () => {
        for (const id of ids) {
          const topic = findTopic(id)
          if (!topic) continue
          const style: TopicStyle = { ...(topic.style || {}) }
          let changed = false
          for (const key of Object.keys(patch) as Array<keyof TopicStyle>) {
            const value = patch[key]
            if (value === null || value === '') {
              if (key in style) {
                delete style[key]
                changed = true
              }
            } else {
              ;(style as any)[key] = value
              changed = true
            }
          }
          if (changed) topic.style = Object.keys(style).length > 0 ? style : undefined
        }
      },
      `style:${coalesceTag}:${ids.join(',')}:${Object.keys(patch).sort().join(',')}`,
    )
  }

  function resetStyle(ids: string[]) {
    if (ids.length === 0) return
    mutate(() => {
      for (const id of ids) {
        const topic = findTopic(id)
        if (topic) topic.style = undefined
      }
    })
  }

  function setImage(id: string, image: TopicImage | null) {
    const topic = findTopic(id)
    if (!topic) return
    mutate(() => {
      topic.image = image || undefined
    })
  }

  function addAttachment(id: string, attachment: TopicAttachment) {
    const topic = findTopic(id)
    if (!topic) return
    mutate(() => {
      topic.attachments = [...(topic.attachments || []), attachment]
    })
  }

  function removeAttachment(id: string, index: number) {
    const topic = findTopic(id)
    if (!topic?.attachments) return
    mutate(() => {
      topic.attachments = topic.attachments!.filter((_, i) => i !== index)
      if (topic.attachments.length === 0) topic.attachments = undefined
    })
  }

  function reparentTopic(id: string, targetId: string, placement: 'child' | 'before' | 'after'): boolean {
    if (id === targetId || id === root.value.id) return false
    const entry = findEntry(id)
    const target = findEntry(targetId)
    if (!entry || !target || !entry.parent) return false
    if (isDescendant(entry.topic, targetId)) return false
    mutate(() => {
      const oldParent = entry.parent!
      const oldIndex = oldParent.children.findIndex((c) => c.id === id)
      if (oldIndex >= 0) oldParent.children.splice(oldIndex, 1)
      if (placement === 'child' || target.topic.id === root.value.id) {
        target.topic.children.push(entry.topic)
        target.topic.collapsed = false
      } else {
        const parent = target.parent
        if (!parent) {
          target.topic.children.push(entry.topic)
        } else {
          const idx = parent.children.findIndex((c) => c.id === targetId)
          const insertAt = placement === 'before' ? idx : idx + 1
          parent.children.splice(Math.max(0, insertAt), 0, entry.topic)
        }
      }
    })
    selectedIds.value = [id]
    return true
  }

  function copySelected(): boolean {
    const topic = selectedTopics.value[0]
    if (!topic) return false
    clipboard.value = JSON.parse(JSON.stringify(topic)) as Topic
    return true
  }

  function pasteTopic(targetId?: string): string | null {
    if (!clipboard.value) return null
    const target = findTopic(targetId ?? selectedIds.value[0] ?? root.value.id) ?? root.value
    const copy = cloneTopic(clipboard.value)
    mutate(() => {
      target.children.push(copy)
      target.collapsed = false
    })
    clearAuxSelection()
    selectedIds.value = [copy.id]
    return copy.id
  }

  function cutSelected(): boolean {
    if (!copySelected()) return false
    deleteSelected()
    return true
  }

  function addRelationship(from: string, to: string): string | null {
    if (!from || !to || from === to) return null
    if (activeSheet.value.relationships.some((r) => r.from === from && r.to === to)) return null
    const rel: Relationship = { id: uid('rel'), from, to, label: '', arrow: true, lineStyle: 'dashed' }
    mutate(() => {
      activeSheet.value.relationships.push(rel)
    })
    selectRelationship(rel.id)
    return rel.id
  }

  function updateRelationship(id: string, patch: Partial<Relationship>) {
    const rel = activeSheet.value.relationships.find((r) => r.id === id)
    if (!rel) return
    mutate(() => {
      Object.assign(rel, patch)
    })
  }

  function deleteRelationship(id: string) {
    mutate(() => {
      activeSheet.value.relationships = activeSheet.value.relationships.filter((r) => r.id !== id)
    })
    if (selectedRelationshipId.value === id) selectedRelationshipId.value = null
  }

  function addBoundary(topicId?: string): string | null {
    const targetId = topicId ?? selectedIds.value[0] ?? root.value.id
    const topic = findTopic(targetId)
    if (!topic) return null
    if (topicId === undefined && selectedIds.value.length > 1) {
      // create for first selected only
    }
    const boundary: Boundary = {
      id: uid('bound'),
      topicId: targetId,
      title: '边界',
      color: resolveMapTheme(activeSheet.value.theme, false).branchColors[1],
      lineStyle: 'dashed',
    }
    mutate(() => {
      activeSheet.value.boundaries = [
        ...activeSheet.value.boundaries.filter((b) => b.topicId !== targetId),
        boundary,
      ]
    })
    selectBoundary(boundary.id)
    return boundary.id
  }

  function updateBoundary(id: string, patch: Partial<Boundary>) {
    const b = activeSheet.value.boundaries.find((x) => x.id === id)
    if (!b) return
    mutate(() => {
      Object.assign(b, patch)
    })
  }

  function deleteBoundary(id: string) {
    mutate(() => {
      activeSheet.value.boundaries = activeSheet.value.boundaries.filter((b) => b.id !== id)
    })
    if (selectedBoundaryId.value === id) selectedBoundaryId.value = null
  }

  function addSummary(): string | null {
    const selected = selectedIds.value
      .map((id) => findEntry(id))
      .filter((e): e is TopicEntry => Boolean(e && e.parent))
    if (selected.length === 0) return null
    const parentIds = new Set(selected.map((e) => e.parent!.id))
    if (parentIds.size > 1) return null
    const parentId = selected[0].parent!.id
    const parent = findTopic(parentId)
    if (!parent) return null
    const targetIds = parent.children
      .filter((c) => selectedIds.value.includes(c.id))
      .map((c) => c.id)
    if (targetIds.length === 0) return null
    const summary: Summary = {
      id: uid('sum'),
      parentId,
      targetIds,
      title: '摘要',
      color: resolveMapTheme(activeSheet.value.theme, false).branchColors[2],
    }
    mutate(() => {
      activeSheet.value.summaries = [...(activeSheet.value.summaries || []), summary]
    })
    selectSummary(summary.id)
    return summary.id
  }

  function updateSummary(id: string, patch: Partial<Summary>) {
    const summary = (activeSheet.value.summaries || []).find((s) => s.id === id)
    if (!summary) return
    mutate(() => {
      Object.assign(summary, patch)
    })
  }

  function deleteSummary(id: string) {
    mutate(() => {
      activeSheet.value.summaries = (activeSheet.value.summaries || []).filter((s) => s.id !== id)
    })
    if (selectedSummaryId.value === id) selectedSummaryId.value = null
  }

  function updateSheet(patch: Partial<Pick<Sheet, 'title' | 'structure' | 'theme' | 'background' | 'lineStyle' | 'lineWidth'>>, coalesceKey?: string) {
    mutate(
      () => {
        Object.assign(activeSheet.value, patch)
      },
      coalesceKey,
    )
  }

  function addSheet(title?: string): string {
    const sheet = makeSheet(makeTopic('中心主题', []), {
      title: title || `画布 ${doc.value.sheets.length + 1}`,
      structure: 'mindmap',
      theme: activeSheet.value.theme,
    })
    mutate(() => {
      doc.value.sheets.push(sheet)
    })
    activeSheetId.value = sheet.id
    selectedIds.value = [sheet.root.id]
    clearAuxSelection()
    return sheet.id
  }

  function duplicateSheet(id: string): string | null {
    const source = doc.value.sheets.find((s) => s.id === id)
    if (!source) return null
    const idMap = new Map<string, string>()
    const root = cloneTopic(source.root, idMap)
    const sheet: Sheet = {
      id: uid('sheet'),
      title: `${source.title} 副本`,
      root,
      structure: source.structure,
      theme: source.theme,
      background: source.background,
      lineStyle: source.lineStyle,
      lineWidth: source.lineWidth,
      relationships: source.relationships
        .filter((r) => idMap.has(r.from) && idMap.has(r.to))
        .map((r) => ({ ...r, id: uid('rel'), from: idMap.get(r.from)!, to: idMap.get(r.to)! })),
      boundaries: source.boundaries
        .filter((b) => idMap.has(b.topicId))
        .map((b) => ({ ...b, id: uid('bound'), topicId: idMap.get(b.topicId)! })),
      summaries: (source.summaries || [])
        .map((s) => ({
          ...s,
          id: uid('sum'),
          parentId: idMap.get(s.parentId) ?? s.parentId,
          targetIds: s.targetIds.map((t) => idMap.get(t) || '').filter(Boolean),
        }))
        .filter((s) => s.targetIds.length > 0),
    }
    mutate(() => {
      const idx = doc.value.sheets.findIndex((s) => s.id === id)
      doc.value.sheets.splice(idx + 1, 0, sheet)
    })
    activeSheetId.value = sheet.id
    selectedIds.value = [sheet.root.id]
    clearAuxSelection()
    return sheet.id
  }

  function deleteSheet(id: string): boolean {
    if (doc.value.sheets.length <= 1) return false
    const idx = doc.value.sheets.findIndex((s) => s.id === id)
    if (idx < 0) return false
    mutate(() => {
      doc.value.sheets.splice(idx, 1)
    })
    if (activeSheetId.value === id) {
      activeSheetId.value = doc.value.sheets[Math.min(idx, doc.value.sheets.length - 1)].id
    }
    selectedIds.value = [activeSheet.value.root.id]
    clearAuxSelection()
    return true
  }

  function renameSheet(id: string, title: string) {
    const sheet = doc.value.sheets.find((s) => s.id === id)
    if (!sheet) return
    mutate(
      () => {
        sheet.title = title
      },
      `sheet-title:${id}`,
    )
  }

  function switchSheet(id: string) {
    if (!doc.value.sheets.some((s) => s.id === id)) return
    activeSheetId.value = id
    selectedIds.value = [activeSheet.value.root.id]
    clearAuxSelection()
    editingId.value = null
  }

  return {
    doc,
    activeSheetId,
    activeSheet,
    root,
    selectedIds,
    selectedTopics,
    selectedRelationshipId,
    selectedBoundaryId,
    selectedSummaryId,
    editingId,
    filePath,
    dirty,
    past,
    future,
    clipboard,
    canUndo,
    canRedo,
    undo,
    redo,
    loadDocument,
    newDocument,
    markSaved,
    findTopic,
    findEntry,
    selectTopic,
    selectMany,
    clearSelection,
    selectRelationship,
    selectBoundary,
    selectSummary,
    setEditing,
    addChild,
    addSibling,
    deleteSelected,
    moveSibling,
    indentTopic,
    outdentTopic,
    toggleCollapse,
    setCollapsed,
    renameTopic,
    updateNotes,
    updateHref,
    addLabel,
    removeLabel,
    toggleMarker,
    toggleMarkerMany,
    applyStyle,
    resetStyle,
    setImage,
    addAttachment,
    removeAttachment,
    reparentTopic,
    copySelected,
    pasteTopic,
    cutSelected,
    addRelationship,
    updateRelationship,
    deleteRelationship,
    addBoundary,
    updateBoundary,
    deleteBoundary,
    addSummary,
    updateSummary,
    deleteSummary,
    updateSheet,
    addSheet,
    duplicateSheet,
    deleteSheet,
    renameSheet,
    switchSheet,
  }
})
