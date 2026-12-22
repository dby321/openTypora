export type StructureType =
  | 'mindmap'
  | 'logic-right'
  | 'logic-left'
  | 'org'
  | 'tree'
  | 'timeline'
  | 'fishbone'

export type TopicShape =
  | 'rounded'
  | 'rect'
  | 'ellipse'
  | 'capsule'
  | 'underline'
  | 'cloud'
  | 'callout'
  | 'none'

export type LineStyle = 'solid' | 'dashed' | 'dotted'

export interface TopicStyle {
  shape?: TopicShape
  fill?: string
  stroke?: string
  color?: string
  fontSize?: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  align?: 'left' | 'center' | 'right'
  branchColor?: string
  width?: number
  borderStyle?: LineStyle
}

export interface TopicImage {
  src: string
  alt?: string
  width?: number
}

export interface TopicAttachment {
  name: string
  path: string
}

export interface Topic {
  id: string
  title: string
  children: Topic[]
  notes?: string
  labels?: string[]
  href?: string
  image?: TopicImage
  attachments?: TopicAttachment[]
  markers?: string[]
  style?: TopicStyle
  collapsed?: boolean
  structure?: StructureType
}

export interface Relationship {
  id: string
  from: string
  to: string
  label?: string
  color?: string
  lineStyle?: LineStyle
  arrow?: boolean
}

export interface Boundary {
  id: string
  topicId: string
  title?: string
  color?: string
  lineStyle?: LineStyle
}

export interface Summary {
  id: string
  parentId: string
  targetIds: string[]
  title: string
  color?: string
}

export interface Sheet {
  id: string
  title: string
  root: Topic
  structure: StructureType
  theme: string
  relationships: Relationship[]
  boundaries: Boundary[]
  summaries: Summary[]
  background?: string
  lineStyle?: LineStyle
  lineWidth?: number
}

export interface MindMapDocument {
  version: string
  sheets: Sheet[]
}

export interface LayoutNode {
  id: string
  topic: Topic
  parentId: string | null
  depth: number
  branchIndex: number
  branchColor: string
  x: number
  y: number
  width: number
  height: number
  lines: string[]
  hiddenChildren: number
}

export interface LayoutEdge {
  id: string
  from: string
  to: string
  branchIndex: number
  depth: number
  color: string
  path: string
}

export interface LayoutResult {
  nodes: LayoutNode[]
  nodeMap: Map<string, LayoutNode>
  edges: LayoutEdge[]
  bounds: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number }
  hiddenDescendants: Map<string, number>
}
