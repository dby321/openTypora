import type { LayoutNode, Sheet } from './types'
import { layoutMindMap } from './layout'
import { computeBoundaryBoxes, computeRelationships, computeSummaries } from './overlays'
import { resolveMapTheme } from './themes'
import { getMarker } from './markers'

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function dashArray(style?: string): string {
  if (style === 'dashed') return 'stroke-dasharray="7 5"'
  if (style === 'dotted') return 'stroke-dasharray="2 4"'
  return ''
}

function badgeMarkup(node: LayoutNode, themeMuted: string): string {
  const markers = node.topic.markers || []
  if (markers.length === 0) return ''
  const parts: string[] = []
  const badgeSize = 16
  let x = node.x - node.width / 2 + 8
  const y = node.y - node.height / 2 - 8
  for (const id of markers) {
    const m = getMarker(id)
    if (!m) continue
    let inner = ''
    if (m.group === 'smiley') {
      inner = `<text x="${x + badgeSize / 2}" y="${y}" font-size="13" text-anchor="middle" dominant-baseline="central">${esc(m.icon)}</text>`
    } else {
      inner = `<circle cx="${x + badgeSize / 2}" cy="${y}" r="8" fill="${m.color || themeMuted}"/><text x="${x + badgeSize / 2}" y="${y}" font-size="10" fill="#fff" font-weight="700" text-anchor="middle" dominant-baseline="central">${esc(m.icon)}</text>`
    }
    parts.push(inner)
    x += badgeSize + 4
  }
  return `<g>${parts.join('')}</g>`
}

function labelMarkup(node: LayoutNode, themeTopicStroke: string, themePanel: string, themeMuted: string): string {
  const labels = node.topic.labels || []
  if (labels.length === 0) return ''
  const parts: string[] = []
  let x = node.x - node.width / 2 + 12
  const y = node.y + node.height / 2 - 18
  for (const label of labels) {
    const w = Math.max(28, label.length * 8 + 14)
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="18" rx="9" fill="${themePanel}" stroke="${themeTopicStroke}" stroke-width="1"/>`,
      `<text x="${x + w / 2}" y="${y + 9}" font-size="10.5" fill="${themeMuted}" text-anchor="middle" dominant-baseline="central">${esc(label)}</text>`,
    )
    x += w + 5
  }
  return `<g>${parts.join('')}</g>`
}

function iconMarkup(node: LayoutNode): string {
  const topic = node.topic
  const parts: string[] = []
  const icons: string[] = []
  if (topic.notes) icons.push('📝')
  if (topic.href) icons.push('🔗')
  if (topic.attachments?.length) icons.push('📎')
  if (icons.length > 0) {
    const x = node.x + node.width / 2 - 8 - icons.length * 13
    const y = node.y - node.height / 2 + 11
    parts.push(
      `<text x="${x}" y="${y}" font-size="11" text-anchor="start" dominant-baseline="central">${esc(icons.join(' '))}</text>`,
    )
  }
  if (node.hiddenChildren > 0) {
    const cx = node.x + node.width / 2 - 4
    const cy = node.y + node.height / 2 - 4
    parts.push(
      `<circle cx="${cx}" cy="${cy}" r="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2"/>`,
      `<text x="${cx}" y="${cy}" font-size="10" fill="#475569" font-weight="700" text-anchor="middle" dominant-baseline="central">${node.hiddenChildren > 99 ? '99+' : node.hiddenChildren}</text>`,
    )
  }
  return parts.length > 0 ? `<g>${parts.join('')}</g>` : ''
}

function nodeMarkup(
  node: LayoutNode,
  isRoot: boolean,
  colors: {
    rootFill: string
    rootText: string
    rootStroke: string
    topicFill: string
    topicText: string
    topicStroke: string
    panel: string
    muted: string
  },
): string {
  const topic = node.topic
  const style = topic.style || {}
  const fill = style.fill || (isRoot ? colors.rootFill : colors.topicFill)
  const stroke = style.stroke || (isRoot ? colors.rootStroke : colors.topicStroke)
  const textColor = style.color || (isRoot ? colors.rootText : colors.topicText)
  const shape = style.shape || 'rounded'
  const x = node.x - node.width / 2
  const y = node.y - node.height / 2
  const w = node.width
  const h = node.height
  const parts: string[] = []

  if (shape === 'ellipse' || shape === 'cloud') {
    parts.push(`<ellipse cx="${node.x}" cy="${node.y}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`)
  } else if (shape === 'capsule') {
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`)
  } else if (shape === 'rect' || shape === 'callout') {
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${shape === 'callout' ? 5 : 1}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`)
  } else if (shape === 'underline') {
    parts.push(`<line x1="${x}" y1="${y + h}" x2="${x + w}" y2="${y + h}" stroke="${stroke}" stroke-width="2"/>`)
  } else if (shape === 'none') {
    // no background
  } else {
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${isRoot ? 14 : 10}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`)
  }

  if (topic.image?.src) {
    const imageW = Math.max(100, Math.min(220, topic.image.width || 140))
    const imageH = Math.min(120, imageW * 0.62)
    const ix = node.x - imageW / 2
    const iy = y + 10
    parts.push(`<image href="${esc(topic.image.src)}" x="${ix}" y="${iy}" width="${imageW}" height="${imageH}" preserveAspectRatio="xMidYMid meet"/>`)
  }

  const fontSize = style.fontSize || (isRoot ? 18 : 14)
  const lineHeight = fontSize * 1.38
  const hasLabels = Boolean(topic.labels?.length)
  const hasImage = Boolean(topic.image?.src)
  const imageOffset = hasImage ? Math.min(120, Math.max(100, Math.min(220, topic.image?.width || 140)) * 0.62) + 10 : 0
  const textBlockHeight = node.lines.length * lineHeight
  const areaHeight = h - imageOffset - (hasLabels ? 22 : 0)
  let baseline = y + (areaHeight - textBlockHeight) / 2 + lineHeight * 0.7
  if (hasImage) baseline = y + imageOffset + (areaHeight - textBlockHeight) / 2 + lineHeight * 0.7
  const fontWeight = style.bold || isRoot ? 700 : 500
  const tspans = node.lines
    .map((line, index) => `<tspan x="${node.x}" dy="${index === 0 ? 0 : lineHeight}">${esc(line)}</tspan>`)
    .join('')
  parts.push(
    `<text x="${node.x}" y="${baseline}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="${fontSize}" font-weight="${fontWeight}" font-style="${style.italic ? 'italic' : 'normal'}" text-decoration="${style.underline ? 'underline' : 'none'}" fill="${textColor}" text-anchor="middle">${tspans}</text>`,
  )
  parts.push(badgeMarkup(node, colors.muted))
  parts.push(labelMarkup(node, colors.topicStroke, colors.panel, colors.muted))
  parts.push(iconMarkup(node))
  return `<g data-node-id="${esc(node.id)}">${parts.join('')}</g>`
}

export function buildMindmapSvg(sheet: Sheet, isDark: boolean): { svg: string; width: number; height: number } {
  const layout = layoutMindMap(sheet, isDark)
  const theme = resolveMapTheme(sheet.theme, isDark)
  const boundaries = computeBoundaryBoxes(sheet, layout)
  const summaries = computeSummaries(sheet, layout)
  const relationships = computeRelationships(sheet, layout)

  let minX = layout.bounds.minX
  let minY = layout.bounds.minY
  let maxX = layout.bounds.maxX
  let maxY = layout.bounds.maxY
  for (const b of boundaries) {
    minX = Math.min(minX, b.x)
    minY = Math.min(minY, b.y)
    maxX = Math.max(maxX, b.x + b.width)
    maxY = Math.max(maxY, b.y + b.height)
  }
  for (const s of summaries) {
    minX = Math.min(minX, s.x)
    minY = Math.min(minY, s.y)
    maxX = Math.max(maxX, s.x + s.width)
    maxY = Math.max(maxY, s.y + s.height)
  }
  const pad = 56
  const width = Math.max(240, Math.ceil(maxX - minX + pad * 2))
  const height = Math.max(160, Math.ceil(maxY - minY + pad * 2))
  const ox = pad - minX
  const oy = pad - minY

  const background = sheet.background || theme.background
  const lineWidth = sheet.lineWidth || theme.lineWidth
  const defs: string[] = []
  const body: string[] = []

  for (const box of boundaries) {
    const title = box.boundary.title || ''
    body.push(
      `<g><rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="22" fill="${box.color}" fill-opacity="0.08" stroke="${box.color}" stroke-width="1.6" ${dashArray(box.boundary.lineStyle || 'dashed')}/>`,
      title ? `<text x="${box.x + 14}" y="${box.y + 16}" font-size="11" fill="${box.color}" font-weight="600">${esc(title)}</text>` : '',
      '</g>',
    )
  }

  for (const edge of layout.edges) {
    body.push(
      `<path d="${edge.path}" fill="none" stroke="${edge.color}" stroke-width="${lineWidth}" stroke-linecap="round" ${dashArray(sheet.lineStyle)}/>`,
    )
  }

  const colors = {
    rootFill: theme.rootFill,
    rootText: theme.rootText,
    rootStroke: theme.rootStroke,
    topicFill: theme.topicFill,
    topicText: theme.topicText,
    topicStroke: theme.topicStroke,
    panel: theme.panel,
    muted: theme.muted,
  }
  for (const node of layout.nodes) {
    body.push(nodeMarkup(node, node.depth === 0, colors))
  }

  for (const box of summaries) {
    const bracketPath =
      box.side === 'right'
        ? `M ${box.groupBounds.maxX + 8} ${box.groupBounds.minY + 4} L ${box.groupBounds.maxX + 16} ${box.groupBounds.minY + 4} L ${box.groupBounds.maxX + 16} ${box.groupBounds.maxY - 4} L ${box.groupBounds.maxX + 8} ${box.groupBounds.maxY - 4} M ${box.groupBounds.maxX + 16} ${(box.groupBounds.minY + box.groupBounds.maxY) / 2} L ${box.x} ${box.y + box.height / 2}`
        : `M ${box.groupBounds.minX + 4} ${box.groupBounds.maxY + 8} L ${box.groupBounds.minX + 4} ${box.groupBounds.maxY + 16} L ${box.groupBounds.maxX - 4} ${box.groupBounds.maxY + 16} L ${box.groupBounds.maxX - 4} ${box.groupBounds.maxY + 8} M ${(box.groupBounds.minX + box.groupBounds.maxX) / 2} ${box.groupBounds.maxY + 16} L ${box.x + box.width / 2} ${box.y}`
    const lineTspans = box.lines
      .map((line, i) => `<tspan x="${box.x + box.width / 2}" dy="${i === 0 ? 0 : 13 * 1.4}">${esc(line)}</tspan>`)
      .join('')
    const textY = box.y + box.height / 2 - ((box.lines.length - 1) * 13 * 1.4) / 2 + 4
    body.push(
      `<g data-summary-id="${esc(box.summary.id)}"><path d="${bracketPath}" fill="none" stroke="${box.color}" stroke-width="1.6"/>`,
      `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="10" fill="${box.color}" fill-opacity="0.12" stroke="${box.color}" stroke-width="1.6"/>`,
      `<text x="${box.x + box.width / 2}" y="${textY}" font-size="13" font-weight="600" fill="${box.color}" text-anchor="middle">${lineTspans}</text></g>`,
    )
  }

  relationships.forEach((line, index) => {
    const markerId = `mm-rel-arrow-${index}`
    defs.push(
      `<marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${line.color}"/></marker>`,
    )
    const arrow = line.relationship.arrow !== false ? ` marker-end="url(#${markerId})"` : ''
    body.push(
      `<path d="${line.path}" fill="none" stroke="${line.color}" stroke-width="1.8" stroke-linecap="round" ${dashArray(line.relationship.lineStyle || 'dashed')}${arrow}/>`,
    )
    if (line.label) {
      const labelW = Math.max(36, line.label.length * 12 + 14)
      const lx = line.labelX - labelW / 2
      const ly = line.labelY - 11
      body.push(
        `<rect x="${lx}" y="${ly}" width="${labelW}" height="22" rx="11" fill="${background}" stroke="${line.color}" stroke-width="1"/>`,
        `<text x="${line.labelX}" y="${line.labelY}" font-size="11.5" fill="${line.color}" text-anchor="middle" dominant-baseline="central">${esc(line.label)}</text>`,
      )
    }
  })

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs>${defs.join('')}</defs>
<rect width="${width}" height="${height}" fill="${background}"/>
<g transform="translate(${ox} ${oy})">
${body.join('\n')}
</g>
</svg>`
  return { svg, width, height }
}

export async function renderMindmapPngBase64(sheet: Sheet, isDark: boolean, scale = 2): Promise<string> {
  const { svg, width, height } = buildMindmapSvg(sheet, isDark)
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('渲染 SVG 失败'))
      image.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法创建画布')
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/png')
    return dataUrl.slice(dataUrl.indexOf(',') + 1)
  } finally {
    URL.revokeObjectURL(url)
  }
}
