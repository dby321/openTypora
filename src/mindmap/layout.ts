import type {
  LayoutEdge,
  LayoutNode,
  LayoutResult,
  Sheet,
  StructureType,
  Topic,
} from './types'
import { resolveMapTheme, type ResolvedMapTheme } from './themes'

const H_GAP = 56
const V_GAP = 16
const V_H_GAP = 32
const V_V_GAP = 46
const ROOT_H_GAP = 72

interface Measure {
  lines: string[]
  width: number
  height: number
  fontSize: number
}

function isWideChar(ch: string): boolean {
  return /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(ch)
}

function charWidth(ch: string, fontSize: number): number {
  if (isWideChar(ch)) return fontSize
  if ('ilI.,:;!|\'"\\ '.includes(ch)) return fontSize * 0.34
  if (ch === ' ') return fontSize * 0.3
  if (/[MW@#%&]/.test(ch)) return fontSize * 0.86
  return fontSize * 0.58
}

export function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0
  for (const ch of text) width += charWidth(ch, fontSize)
  return width
}

export function wrapTopicText(text: string, maxWidth: number, fontSize: number): string[] {
  const rawLines = (text || '').split(/\r?\n/)
  const lines: string[] = []
  for (const raw of rawLines) {
    if (raw === '') {
      lines.push('')
      continue
    }
    let current = ''
    let currentWidth = 0
    for (const ch of raw) {
      const w = charWidth(ch, fontSize)
      if (current && currentWidth + w > maxWidth) {
        lines.push(current)
        current = ch
        currentWidth = w
      } else {
        current += ch
        currentWidth += w
      }
    }
    lines.push(current || ' ')
  }
  return lines.length > 0 ? lines : [' ']
}

function measureTopic(topic: Topic, isRoot: boolean): Measure {
  const fontSize = topic.style?.fontSize || (isRoot ? 18 : 14)
  const maxTextWidth = topic.style?.width
    ? Math.max(60, topic.style.width - 36)
    : isRoot
      ? 250
      : 200
  const lines = wrapTopicText(topic.title || ' ', maxTextWidth, fontSize)
  const textWidth = Math.max(...lines.map((line) => estimateTextWidth(line, fontSize)), 20)
  const hasLabels = Boolean(topic.labels && topic.labels.length > 0)
  const hasBadges =
    hasLabels ||
    Boolean(topic.markers && topic.markers.length > 0) ||
    Boolean(topic.notes) ||
    Boolean(topic.href) ||
    Boolean(topic.attachments && topic.attachments.length > 0)
  const imageWidth = topic.image ? Math.max(100, Math.min(220, topic.image.width || 140)) : 0
  let width = Math.max(
    textWidth + 32 + (isRoot ? 12 : 0) + (hasBadges ? 18 : 0),
    isRoot ? 112 : 70,
  )
  if (imageWidth) width = Math.max(width, imageWidth + 32)
  if (topic.style?.width) width = topic.style.width + 12
  width = Math.min(width, 360)
  const lineHeight = fontSize * 1.38
  let height = lines.length * lineHeight + 20
  if (topic.image) height += Math.min(120, imageWidth * 0.62) + 10
  if (hasLabels) height += 24
  if (hasBadges && !hasLabels) height += 8
  return { lines, width: Math.max(width, 70), height: Math.max(height, 38), fontSize }
}

function visibleChildren(topic: Topic): Topic[] {
  return topic.collapsed ? [] : topic.children || []
}

function descendantCount(topic: Topic): number {
  let count = 0
  for (const child of topic.children || []) {
    count += 1 + descendantCount(child)
  }
  return count
}

function topBranchColor(theme: ResolvedMapTheme, topic: Topic, depth: number, branchIndex: number, parentColor?: string): string {
  if (topic.style?.branchColor) return topic.style.branchColor
  if (depth <= 1) return theme.branchColors[branchIndex % theme.branchColors.length]
  return parentColor || theme.branchColors[0]
}

export function layoutMindMap(sheet: Sheet, isDark: boolean): LayoutResult {
  const theme = resolveMapTheme(sheet.theme, isDark)
  const structure = sheet.structure
  const nodes: LayoutNode[] = []
  const nodeMap = new Map<string, LayoutNode>()
  const measureCache = new Map<string, Measure>()

  function measure(topic: Topic, isRoot: boolean): Measure {
    const key = `${topic.id}:${isRoot ? 'root' : 'node'}`
    let m = measureCache.get(key)
    if (!m) {
      m = measureTopic(topic, isRoot)
      measureCache.set(key, m)
    }
    return m
  }

  function registerNode(
    topic: Topic,
    parentId: string | null,
    depth: number,
    branchIndex: number,
    branchColor: string,
    x: number,
    y: number,
  ): LayoutNode {
    const m = measure(topic, depth === 0)
    const existing = nodeMap.get(topic.id)
    if (existing) {
      existing.x = x
      existing.y = y
      existing.width = m.width
      existing.height = m.height
      existing.lines = m.lines
      existing.branchColor = branchColor
      return existing
    }
    const node: LayoutNode = {
      id: topic.id,
      topic,
      parentId,
      depth,
      branchIndex,
      branchColor,
      x,
      y,
      width: m.width,
      height: m.height,
      lines: m.lines,
      hiddenChildren: topic.collapsed ? descendantCount(topic) : 0,
    }
    nodes.push(node)
    nodeMap.set(topic.id, node)
    return node
  }

  // Precompute horizontal subtree heights (for horizontal structures)
  const subHeightCache = new Map<string, number>()
  function subtreeHeight(topic: Topic, depth: number): number {
    const key = `${topic.id}:${depth}`
    const cached = subHeightCache.get(key)
    if (cached !== undefined) return cached
    const self = measure(topic, depth === 0).height
    const children = visibleChildren(topic)
    if (children.length === 0) {
      subHeightCache.set(key, self)
      return self
    }
    let total = 0
    for (const child of children) total += subtreeHeight(child, depth + 1)
    total += V_GAP * (children.length - 1)
    const result = Math.max(self, total)
    subHeightCache.set(key, result)
    return result
  }

  const subWidthCache = new Map<string, number>()
  function subtreeWidth(topic: Topic, depth: number): number {
    const key = `${topic.id}:${depth}`
    const cached = subWidthCache.get(key)
    if (cached !== undefined) return cached
    const self = measure(topic, depth === 0).width
    const children = visibleChildren(topic)
    if (children.length === 0) {
      subWidthCache.set(key, self)
      return self
    }
    let total = 0
    for (const child of children) total += subtreeWidth(child, depth + 1)
    total += V_H_GAP * (children.length - 1)
    const result = Math.max(self, total)
    subWidthCache.set(key, result)
    return result
  }

  function placeHorizontal(
    topic: Topic,
    parentId: string | null,
    depth: number,
    branchIndex: number,
    branchColor: string,
    side: 1 | -1,
    anchorX: number,
    centerY: number,
  ) {
    const m = measure(topic, depth === 0)
    const x = side > 0 ? anchorX + m.width / 2 : anchorX - m.width / 2
    registerNode(topic, parentId, depth, branchIndex, branchColor, x, centerY)
    const children = visibleChildren(topic)
    if (children.length === 0) return
    let totalH = 0
    for (const child of children) totalH += subtreeHeight(child, depth + 1)
    totalH += V_GAP * (children.length - 1)
    let cursor = centerY - totalH / 2
    const nextAnchor = x + side * (m.width / 2 + H_GAP)
    children.forEach((child, index) => {
      const childH = subtreeHeight(child, depth + 1)
      const childCenterY = cursor + childH / 2
      const childIndex = depth === 0 ? index : branchIndex
      const childColor = topBranchColor(theme, child, depth + 1, childIndex, branchColor)
      placeHorizontal(child, topic.id, depth + 1, childIndex, childColor, side, nextAnchor, childCenterY)
      cursor += childH + V_GAP
    })
  }

  function placeVertical(
    topic: Topic,
    parentId: string | null,
    depth: number,
    branchIndex: number,
    branchColor: string,
    centerX: number,
    anchorY: number,
  ) {
    const m = measure(topic, depth === 0)
    const y = anchorY + m.height / 2
    registerNode(topic, parentId, depth, branchIndex, branchColor, centerX, y)
    const children = visibleChildren(topic)
    if (children.length === 0) return
    let totalW = 0
    for (const child of children) totalW += subtreeWidth(child, depth + 1)
    totalW += V_H_GAP * (children.length - 1)
    let cursor = centerX - totalW / 2
    const nextAnchor = y + m.height / 2 + V_V_GAP
    children.forEach((child, index) => {
      const childW = subtreeWidth(child, depth + 1)
      const childCenterX = cursor + childW / 2
      const childIndex = depth === 0 ? index : branchIndex
      const childColor = topBranchColor(theme, child, depth + 1, childIndex, branchColor)
      placeVertical(child, topic.id, depth + 1, childIndex, childColor, childCenterX, nextAnchor)
      cursor += childW + V_H_GAP
    })
  }

  function placeTimelineLike(topic: Topic, side: 1 | -1) {
    // Root on spine; top-level branches laid along horizontal axis alternating above/below.
    const rootMeasure = measure(topic, true)
    registerNode(topic, null, 0, 0, theme.branchColors[0], 0, 0)
    const children = visibleChildren(topic)
    if (children.length === 0) return

    function placeBranchColumn(
      branch: Topic,
      branchIndex: number,
      color: string,
      parentId: string,
      depth: number,
      centerX: number,
      centerY: number,
      verticalSign: 1 | -1,
    ) {
      const m = measure(branch, false)
      registerNode(branch, parentId, depth, branchIndex, color, centerX, centerY)
      let cursorY = centerY + verticalSign * (m.height / 2 + 16)
      const descendants = visibleChildren(branch)
      descendants.forEach((child) => {
        const childMeasure = measure(child, false)
        const childCenterY = cursorY + verticalSign * (childMeasure.height / 2)
        placeBranchColumn(child, branchIndex, color, branch.id, depth + 1, centerX, childCenterY, verticalSign)
        cursorY = childCenterY + verticalSign * (childMeasure.height / 2 + 14)
      })
    }

    function branchSpanWidth(branch: Topic): number {
      let maxW = measure(branch, false).width
      for (const child of branch.children || []) {
        maxW = Math.max(maxW, branchSpanWidth(child))
      }
      return maxW
    }

    let cursorX = side > 0 ? rootMeasure.width / 2 + ROOT_H_GAP : -(rootMeasure.width / 2 + ROOT_H_GAP)
    children.forEach((child, index) => {
      const colWidth = branchSpanWidth(child) + 20
      const centerX = cursorX + side * (colWidth / 2)
      const verticalSign: 1 | -1 = index % 2 === 0 ? -1 : 1
      const color = topBranchColor(theme, child, 1, index)
      const centerY = verticalSign * (64 + measure(child, false).height / 2)
      placeBranchColumn(child, index, color, topic.id, 1, centerX, centerY, verticalSign)
      cursorX += side * (colWidth + 26)
    })
  }

  const root = sheet.root
  if (structure === 'mindmap') {
    const rootMeasure = measure(root, true)
    registerNode(root, null, 0, 0, theme.branchColors[0], 0, 0)
    const children = visibleChildren(root)
    if (children.length > 0) {
      // balance left/right by subtree height
      const right: number[] = []
      const left: number[] = []
      let rightH = 0
      let leftH = 0
      children.forEach((child, index) => {
        const h = subtreeHeight(child, 1)
        if (rightH <= leftH) {
          right.push(index)
          rightH += h + V_GAP
        } else {
          left.push(index)
          leftH += h + V_GAP
        }
      })
      const placeSide = (indices: number[], side: 1 | -1) => {
        if (indices.length === 0) return
        const total = indices.reduce((sum, i) => sum + subtreeHeight(children[i], 1), 0) + V_GAP * (indices.length - 1)
        let cursor = -total / 2
        const anchorX = side * (rootMeasure.width / 2 + ROOT_H_GAP)
        indices.forEach((index) => {
          const child = children[index]
          const h = subtreeHeight(child, 1)
          const centerY = cursor + h / 2
          const color = topBranchColor(theme, child, 1, index)
          placeHorizontal(child, root.id, 1, index, color, side, anchorX, centerY)
          cursor += h + V_GAP
        })
      }
      placeSide(right, 1)
      placeSide(left, -1)
    }
  } else if (structure === 'logic-right' || structure === 'logic-left') {
    const side: 1 | -1 = structure === 'logic-right' ? 1 : -1
    const rootMeasure = measure(root, true)
    registerNode(root, null, 0, 0, theme.branchColors[0], 0, 0)
    const children = visibleChildren(root)
    if (children.length > 0) {
      let total = 0
      for (const child of children) total += subtreeHeight(child, 1)
      total += V_GAP * (children.length - 1)
      let cursor = -total / 2
      const anchorX = side * (rootMeasure.width / 2 + ROOT_H_GAP)
      children.forEach((child, index) => {
        const h = subtreeHeight(child, 1)
        const centerY = cursor + h / 2
        const color = topBranchColor(theme, child, 1, index)
        placeHorizontal(child, root.id, 1, index, color, side, anchorX, centerY)
        cursor += h + V_GAP
      })
    }
  } else if (structure === 'org' || structure === 'tree') {
    const rootMeasure = measure(root, true)
    placeVertical(root, null, 0, 0, theme.branchColors[0], 0, -rootMeasure.height / 2)
  } else if (structure === 'timeline') {
    placeTimelineLike(root, 1)
  } else if (structure === 'fishbone') {
    placeTimelineLike(root, -1)
  }

  // hidden descendant counts for all nodes
  const hiddenDescendants = new Map<string, number>()
  for (const node of nodes) {
    if (node.topic.collapsed) hiddenDescendants.set(node.id, descendantCount(node.topic))
  }
  for (const node of nodes) {
    node.hiddenChildren = hiddenDescendants.get(node.id) ?? 0
  }

  // Build edges
  const edges: LayoutEdge[] = []
  for (const node of nodes) {
    if (!node.parentId) continue
    const parent = nodeMap.get(node.parentId)
    if (!parent) continue
    const path = buildEdgePath(parent, node, structure)
    edges.push({
      id: `${parent.id}->${node.id}`,
      from: parent.id,
      to: node.id,
      branchIndex: node.branchIndex,
      depth: node.depth,
      color: node.branchColor,
      path,
    })
  }

  // Bounds
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const node of nodes) {
    minX = Math.min(minX, node.x - node.width / 2)
    maxX = Math.max(maxX, node.x + node.width / 2)
    minY = Math.min(minY, node.y - node.height / 2)
    maxY = Math.max(maxY, node.y + node.height / 2)
  }
  if (!Number.isFinite(minX)) {
    minX = -50
    maxX = 50
    minY = -25
    maxY = 25
  }

  return {
    nodes,
    nodeMap,
    edges,
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
    hiddenDescendants,
  }
}

function buildEdgePath(parent: LayoutNode, child: LayoutNode, structure: StructureType): string {
  const isVertical = structure === 'org' || structure === 'tree'
  if (isVertical) {
    const startX = parent.x
    const startY = parent.y + parent.height / 2
    const endX = child.x
    const endY = child.y - child.height / 2
    const midY = (startY + endY) / 2
    return `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`
  }
  const horizontal = structure === 'timeline' || structure === 'fishbone'
  if (horizontal) {
    const startX = parent.x + (child.x >= parent.x ? parent.width / 2 : -parent.width / 2)
    const startY = parent.y
    const endX = child.x
    const endY = child.y
    if (Math.abs(endX - startX) < 4) {
      return `M ${startX} ${startY} L ${endX} ${endY}`
    }
    const dx = endX - startX
    const c1x = startX + dx * 0.45
    const c2x = startX + dx * 0.65
    return `M ${startX} ${startY} C ${c1x} ${startY}, ${c2x} ${endY}, ${endX} ${endY}`
  }
  // horizontal tree (mindmap/logic)
  const toRight = child.x >= parent.x
  const startX = parent.x + (toRight ? parent.width / 2 : -parent.width / 2)
  const startY = parent.y
  const endX = child.x + (toRight ? -child.width / 2 : child.width / 2)
  const endY = child.y
  const dx = endX - startX
  const control = Math.max(26, Math.abs(dx) * 0.5) * (toRight ? 1 : -1)
  return `M ${startX} ${startY} C ${startX + control} ${startY}, ${endX - control} ${endY}, ${endX} ${endY}`
}

export function buildRelationshipPath(
  from: LayoutNode,
  to: LayoutNode,
  structure: StructureType,
): string {
  const boxCenter = (n: LayoutNode) => ({ x: n.x, y: n.y })
  const a = boxCenter(from)
  const b = boxCenter(to)
  const horizontalBias = structure !== 'org' && structure !== 'tree'
  let sx = a.x
  let sy = a.y
  let ex = b.x
  let ey = b.y
  if (Math.abs(b.x - a.x) > Math.abs(b.y - a.y)) {
    sx = a.x + (b.x > a.x ? from.width / 2 : -from.width / 2)
    ex = b.x + (b.x > a.x ? -to.width / 2 : to.width / 2)
  } else {
    sy = a.y + (b.y > a.y ? from.height / 2 : -from.height / 2)
    ey = b.y + (b.y > a.y ? -to.height / 2 : to.height / 2)
  }
  if (horizontalBias) {
    const dx = ex - sx
    return `M ${sx} ${sy} C ${sx + dx * 0.35} ${sy}, ${sx + dx * 0.65} ${ey}, ${ex} ${ey}`
  }
  const dy = ey - sy
  return `M ${sx} ${sy} C ${sx} ${sy + dy * 0.35}, ${ex} ${ey - dy * 0.35}, ${ex} ${ey}`
}
