import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import type { MindMapDocument, Relationship, Sheet, StructureType, Topic } from './types'
import { makeSheet, makeTopic, uid } from './templates'
import { MARKERS } from './markers'

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x4000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64
  const binary = atob(cleaned)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const STRUCTURE_TO_CLASS: Record<StructureType, string> = {
  mindmap: 'org.xmind.ui.map.unbalanced',
  'logic-right': 'org.xmind.ui.logic.right',
  'logic-left': 'org.xmind.ui.logic.left',
  org: 'org.xmind.ui.org-chart.down',
  tree: 'org.xmind.ui.tree.right',
  timeline: 'org.xmind.ui.timeline.horizontal',
  fishbone: 'org.xmind.ui.fishbone.rightHeaded',
}

function structureToClass(structure: StructureType): string {
  return STRUCTURE_TO_CLASS[structure] || STRUCTURE_TO_CLASS.mindmap
}

function classToStructure(cls: string | undefined): StructureType {
  const value = (cls || '').toLowerCase()
  if (value.includes('logic') && value.includes('left')) return 'logic-left'
  if (value.includes('logic')) return 'logic-right'
  if (value.includes('org-chart')) return 'org'
  if (value.includes('tree')) return 'tree'
  if (value.includes('timeline')) return 'timeline'
  if (value.includes('fishbone')) return 'fishbone'
  return 'mindmap'
}

function topicToXmind(topic: Topic, isRoot = false): Record<string, any> {
  const out: Record<string, any> = {
    id: topic.id,
    class: 'topic',
    title: topic.title,
  }
  if (topic.children.length > 0) {
    out.children = { attached: topic.children.map((c) => topicToXmind(c)) }
  }
  if (topic.notes) out.notes = { plain: { content: topic.notes } }
  if (topic.labels?.length) out.labels = [...topic.labels]
  if (topic.href) out.href = topic.href
  if (topic.markers?.length) out.markers = topic.markers.map((id) => ({ markerId: id }))
  if (topic.image?.src) out.image = { src: topic.image.src, alt: topic.image.alt || '' }
  if (topic.collapsed) out.branch = 'folded'
  if (topic.style) out.style = { properties: { ...topic.style } }
  if (isRoot) out.structureClass = structureToClass('mindmap')
  return out
}

function sheetToXmind(sheet: Sheet): Record<string, any> {
  const rootTopic = topicToXmind(sheet.root, true)
  rootTopic.structureClass = structureToClass(sheet.structure)
  return {
    id: sheet.id,
    class: 'sheet',
    title: sheet.title,
    rootTopic,
    relationships: (sheet.relationships || []).map((r) => ({
      id: r.id,
      class: 'relationship',
      end1Id: r.from,
      end2Id: r.to,
      title: r.label || '',
    })),
  }
}

const VALID_MARKERS = new Set(MARKERS.map((m) => m.id))

function parseXmindMarkerId(id: string): string | null {
  if (VALID_MARKERS.has(id)) return id
  if (id.startsWith('priority-') && VALID_MARKERS.has(id)) return id
  return null
}

function parseXmindTopic(raw: any): Topic {
  const markers = Array.isArray(raw?.markers)
    ? raw.markers
        .map((m: any) => parseXmindMarkerId(String(m?.markerId || m?.id || '')))
        .filter((m): m is string => Boolean(m))
    : []
  const labels = Array.isArray(raw?.labels) ? raw.labels.filter((l: unknown) => typeof l === 'string') : []
  const attached = raw?.children?.attached
  const detached = raw?.children?.detached
  const childrenRaw = [...(Array.isArray(attached) ? attached : []), ...(Array.isArray(detached) ? detached : [])]
  const notes = typeof raw?.notes?.plain?.content === 'string' ? raw.notes.plain.content : undefined
  const styleProps = raw?.style?.properties
  let style: Topic['style'] = undefined
  if (styleProps && typeof styleProps === 'object') {
    style = {}
    const svgFill = styleProps['svg:fill'] || styleProps.fill
    if (typeof svgFill === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(svgFill)) style.fill = svgFill
    const color = styleProps['svg:fill'] ? undefined : styleProps['fo:color']
    if (typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color)) style.color = color
    if (styleProps['fo:font-weight'] === 'bold') style.bold = true
    if (styleProps['fo:font-style'] === 'italic') style.italic = true
    if (typeof styleProps['fo:font-size'] === 'string') {
      const n = parseFloat(styleProps['fo:font-size'])
      if (Number.isFinite(n)) style.fontSize = Math.round(n * 0.75)
    }
    if (Object.keys(style).length === 0) style = undefined
  }
  const topic: Topic = {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : uid(),
    title: typeof raw?.title === 'string' ? raw.title : '主题',
    children: childrenRaw.map(parseXmindTopic),
  }
  if (notes) topic.notes = notes
  if (labels.length > 0) topic.labels = labels
  if (typeof raw?.href === 'string' && raw.href) topic.href = raw.href
  if (markers.length > 0) topic.markers = markers
  if (raw?.branch === 'folded' || raw?.folded === true) topic.collapsed = true
  if (style) topic.style = style
  if (typeof raw?.image?.src === 'string' && raw.image.src.startsWith('data:')) {
    topic.image = { src: raw.image.src, alt: raw.image.alt || '' }
  }
  if (typeof raw?.structureClass === 'string' && raw.structureClass) {
    const st = classToStructure(raw.structureClass)
    if (st !== 'mindmap') topic.structure = st
  }
  return topic
}

function parseXmindContent(content: any[]): MindMapDocument {
  const sheets: Sheet[] = content.map((rawSheet) => {
    const rootTopic = parseXmindTopic(rawSheet?.rootTopic || { title: '中心主题' })
    const structure = classToStructure(rawSheet?.rootTopic?.structureClass)
    const relationships: Relationship[] = Array.isArray(rawSheet?.relationships)
      ? rawSheet.relationships
          .filter((r: any) => r && r.end1Id && r.end2Id)
          .map((r: any) => ({
            id: typeof r.id === 'string' ? r.id : uid('rel'),
            from: String(r.end1Id),
            to: String(r.end2Id),
            label: typeof r.title === 'string' ? r.title : '',
            arrow: true,
          }))
      : []
    return {
      id: typeof rawSheet?.id === 'string' && rawSheet.id ? rawSheet.id : uid('sheet'),
      title: typeof rawSheet?.title === 'string' && rawSheet.title ? rawSheet.title : '画布 1',
      root: rootTopic,
      structure,
      theme: 'classic',
      relationships,
      boundaries: [],
      summaries: [],
      lineStyle: 'solid',
      lineWidth: 2,
    }
  })
  if (sheets.length === 0) sheets.push(makeSheet(makeTopic('中心主题', [])))
  return { version: '1.0', sheets }
}

function localName(node: Element): string {
  return (node.localName || node.nodeName.split(':').pop() || '').toLowerCase()
}

function childElements(parent: Element, name: string): Element[] {
  const out: Element[] = []
  for (const child of Array.from(parent.children)) {
    if (localName(child) === name) out.push(child)
  }
  return out
}

function firstChild(parent: Element, name: string): Element | null {
  return childElements(parent, name)[0] ?? null
}

function parseLegacyTopic(el: Element): Topic {
  const titleEl = firstChild(el, 'title')
  const title = titleEl?.textContent?.trim() || '主题'
  const topic: Topic = {
    id: el.getAttribute('id') || uid(),
    title,
    children: [],
  }
  if (el.getAttribute('branch') === 'folded') topic.collapsed = true
  const href = el.getAttribute('href')
  if (href) topic.href = href

  const markerRefs = el.getElementsByTagName('marker-ref')
  const markers: string[] = []
  for (const ref of Array.from(markerRefs)) {
    const id = parseXmindMarkerId(ref.getAttribute('marker-id') || ref.getAttribute('markerId') || '')
    if (id) markers.push(id)
  }
  if (markers.length > 0) topic.markers = markers

  const labelsEl = el.getElementsByTagName('labels')[0]
  if (labelsEl) {
    const labels = Array.from(labelsEl.getElementsByTagName('label'))
      .map((l) => l.textContent?.trim() || '')
      .filter(Boolean)
    if (labels.length > 0) topic.labels = labels
  }

  const notesEl = el.getElementsByTagName('notes')[0]
  if (notesEl) {
    const plain = notesEl.getElementsByTagName('plain')[0]
    const html = notesEl.getElementsByTagName('html')[0]
    const content = plain?.textContent?.trim() || html?.textContent?.trim() || ''
    if (content) topic.notes = content
  }

  const childrenEl = firstChild(el, 'children')
  if (childrenEl) {
    for (const topicsEl of childElements(childrenEl, 'topics')) {
      if (topicsEl.getAttribute('type') && topicsEl.getAttribute('type') !== 'attached') continue
      for (const childTopicEl of childElements(topicsEl, 'topic')) {
        topic.children.push(parseLegacyTopic(childTopicEl))
      }
    }
  }
  return topic
}

function parseLegacyXmindXml(xml: string): MindMapDocument {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xml, 'application/xml')
  const sheetEls = Array.from(doc.getElementsByTagName('sheet'))
  if (sheetEls.length === 0) throw new Error('无法解析 XMind XML：未找到画布')
  const sheets: Sheet[] = sheetEls.map((sheetEl, index) => {
    const rootTopicEl = firstChild(sheetEl, 'topic')
    if (!rootTopicEl) throw new Error('无法解析 XMind XML：缺少中心主题')
    const root = parseLegacyTopic(rootTopicEl)
    const titleEl = firstChild(sheetEl, 'title')
    const title = titleEl?.textContent?.trim() || sheetEl.getAttribute('title') || `画布 ${index + 1}`
    const structure = classToStructure(rootTopicEl.getAttribute('structure-class') || '')
    const relationships: Relationship[] = []
    const relRoot = firstChild(sheetEl, 'relationships')
    if (relRoot) {
      for (const relEl of childElements(relRoot, 'relationship')) {
        const from = relEl.getAttribute('end1') || relEl.getAttribute('end1Id')
        const to = relEl.getAttribute('end2') || relEl.getAttribute('end2Id')
        if (!from || !to) continue
        const titleEl2 = firstChild(relEl, 'title')
        relationships.push({
          id: relEl.getAttribute('id') || uid('rel'),
          from,
          to,
          label: titleEl2?.textContent?.trim() || relEl.getAttribute('title') || '',
          arrow: true,
        })
      }
    }
    return {
      id: sheetEl.getAttribute('id') || uid('sheet'),
      title,
      root,
      structure,
      theme: 'classic',
      relationships,
      boundaries: [],
      summaries: [],
      lineStyle: 'solid',
      lineWidth: 2,
    }
  })
  return { version: '1.0', sheets }
}

export function exportXMindBytes(doc: MindMapDocument): Uint8Array {
  const content = doc.sheets.map(sheetToXmind)
  const metadata = {
    creator: { name: 'openTypora', version: '0.5.0' },
    activeSheetId: doc.sheets[0]?.id || '',
  }
  const manifest = {
    'file-entries': {
      'content.json': {},
      'metadata.json': {},
      'openTypora.json': {},
    },
  }
  const extra = {
    format: 'openTypora-mindmap',
    version: 1,
    document: doc,
  }
  return zipSync(
    {
      'content.json': strToU8(JSON.stringify(content)),
      'metadata.json': strToU8(JSON.stringify(metadata)),
      'manifest.json': strToU8(JSON.stringify(manifest)),
      'openTypora.json': strToU8(JSON.stringify(extra)),
    },
    { level: 6 },
  )
}

export function importXMindBytes(bytes: Uint8Array): MindMapDocument {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch {
    throw new Error('不是有效的 .xmind 文件（ZIP 解析失败）')
  }
  if (files['openTypora.json']) {
    try {
      const extra = JSON.parse(strFromU8(files['openTypora.json']))
      if (extra?.document?.sheets) return extra.document as MindMapDocument
    } catch {
      // fall through
    }
  }
  if (files['content.json']) {
    try {
      const content = JSON.parse(strFromU8(files['content.json']))
      if (Array.isArray(content)) return parseXmindContent(content)
    } catch {
      // fall through
    }
  }
  if (files['content.xml']) {
    return parseLegacyXmindXml(strFromU8(files['content.xml']))
  }
  throw new Error('无法识别的 XMind 文件格式（缺少 content.json 或 content.xml）')
}
