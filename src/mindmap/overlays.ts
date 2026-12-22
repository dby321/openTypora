import type {
  Boundary,
  LayoutNode,
  LayoutResult,
  Relationship,
  Sheet,
  Summary,
} from './types'
import { buildRelationshipPath } from './layout'
import { resolveMapTheme } from './themes'

export interface BoundaryBox {
  boundary: Boundary
  x: number
  y: number
  width: number
  height: number
  color: string
}

export interface SummaryBox {
  summary: Summary
  x: number
  y: number
  width: number
  height: number
  color: string
  lines: string[]
  groupBounds: { minX: number; minY: number; maxX: number; maxY: number }
  side: 'right' | 'bottom'
}

export interface RelationshipLine {
  relationship: Relationship
  path: string
  color: string
  label: string
  labelX: number
  labelY: number
}

function collectVisibleDescendants(topicId: string, layout: LayoutResult, acc: LayoutNode[]) {
  const node = layout.nodeMap.get(topicId)
  if (!node) return
  acc.push(node)
  if (node.topic.collapsed) return
  for (const child of node.topic.children || []) {
    if (layout.nodeMap.has(child.id)) collectVisibleDescendants(child.id, layout, acc)
  }
}

export function computeBoundaryBoxes(sheet: Sheet, layout: LayoutResult): BoundaryBox[] {
  const boxes: BoundaryBox[] = []
  for (const boundary of sheet.boundaries || []) {
    const nodes: LayoutNode[] = []
    collectVisibleDescendants(boundary.topicId, layout, nodes)
    if (nodes.length === 0) continue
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
    const pad = 18
    boxes.push({
      boundary,
      x: minX - pad,
      y: minY - pad,
      width: maxX - minX + pad * 2,
      height: maxY - minY + pad * 2,
      color: boundary.color || '#94a3b8',
    })
  }
  return boxes
}

export function computeSummaries(sheet: Sheet, layout: LayoutResult): SummaryBox[] {
  const boxes: SummaryBox[] = []
  const theme = resolveMapTheme(sheet.theme, false)
  for (const summary of sheet.summaries || []) {
    const targetNodes = summary.targetIds
      .map((id) => layout.nodeMap.get(id))
      .filter((n): n is LayoutNode => Boolean(n))
    if (targetNodes.length === 0) continue
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const node of targetNodes) {
      minX = Math.min(minX, node.x - node.width / 2)
      maxX = Math.max(maxX, node.x + node.width / 2)
      minY = Math.min(minY, node.y - node.height / 2)
      maxY = Math.max(maxY, node.y + node.height / 2)
    }
    const vertical = sheet.structure === 'org' || sheet.structure === 'tree'
    const fontSize = 13
    const text = summary.title || '摘要'
    const maxChars = 14
    const lines: string[] = []
    let current = ''
    for (const ch of text) {
      current += ch
      if (current.length >= maxChars) {
        lines.push(current)
        current = ''
      }
    }
    if (current || lines.length === 0) lines.push(current || '摘要')
    const width = Math.max(88, Math.max(...lines.map((l) => l.length * fontSize)) + 28)
    const height = Math.max(38, lines.length * fontSize * 1.4 + 16)
    const color = summary.color || theme.branchColors[2]
    if (vertical) {
      boxes.push({
        summary,
        x: (minX + maxX) / 2 - width / 2,
        y: maxY + 42,
        width,
        height,
        color,
        lines,
        groupBounds: { minX, minY, maxX, maxY },
        side: 'bottom',
      })
    } else {
      boxes.push({
        summary,
        x: maxX + 48,
        y: (minY + maxY) / 2 - height / 2,
        width,
        height,
        color,
        lines,
        groupBounds: { minX, minY, maxX, maxY },
        side: 'right',
      })
    }
  }
  return boxes
}

export function computeRelationships(sheet: Sheet, layout: LayoutResult): RelationshipLine[] {
  const lines: RelationshipLine[] = []
  const theme = resolveMapTheme(sheet.theme, false)
  for (const relationship of sheet.relationships || []) {
    const from = layout.nodeMap.get(relationship.from)
    const to = layout.nodeMap.get(relationship.to)
    if (!from || !to) continue
    lines.push({
      relationship,
      path: buildRelationshipPath(from, to, sheet.structure),
      color: relationship.color || theme.lineColor,
      label: relationship.label || '',
      labelX: (from.x + to.x) / 2,
      labelY: (from.y + to.y) / 2 - 8,
    })
  }
  return lines
}
