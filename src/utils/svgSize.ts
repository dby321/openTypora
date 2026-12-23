export interface SvgSize {
  width: number
  height: number
}

function readNumericAttr(tag: string, attr: string): number | null {
  const re = attr === 'width'
    ? /\bwidth\s*=\s*(["'])([^"']+)\1/i
    : /\bheight\s*=\s*(["'])([^"']+)\1/i
  const m = re.exec(tag)
  if (!m) return null
  const raw = m[2].trim()
  const numMatch = /^(\d+(?:\.\d+)?)(px|pt)?$/.exec(raw)
  if (!numMatch) return null
  const n = Number(numMatch[1])
  if (!Number.isFinite(n) || n <= 0) return null
  return numMatch[2] === 'pt' ? n * (96 / 72) : n
}

export function parseSvgSize(svg: string): SvgSize {
  const fallback: SvgSize = { width: 800, height: 450 }
  const tagMatch = /<svg\b[^>]*>/i.exec(svg || '')
  if (!tagMatch) return fallback
  const tag = tagMatch[0]
  const vb = /viewBox\s*=\s*(["'])([^"']+)\1/i.exec(tag)
  if (vb) {
    const parts = vb[2].trim().split(/[\s,]+/).map(Number)
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
      return { width: parts[2], height: parts[3] }
    }
  }
  const w = readNumericAttr(tag, 'width')
  const h = readNumericAttr(tag, 'height')
  if (w && h) return { width: w, height: h }
  return fallback
}
