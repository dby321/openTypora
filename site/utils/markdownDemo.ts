export interface DemoToken { text: string; kind: string }

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function isSafeHref(url: string): boolean { return /^(https?:\/\/|mailto:)/i.test(url.trim()) }
function isSafeImageSrc(src: string): boolean { const s = src.trim(); return s.startsWith('./assets/') || /^https:\/\//i.test(s) }

const CODE_MARK = String.fromCharCode(96)
function isBlockStart(s: string): boolean {
  return /^\s*(#{1,6}\s|[-*]\s+|\d+\.\s+|>)/.test(s) || s.includes(CODE_MARK.repeat(3))
}


export function renderInlineMarkdown(raw: string): string {
  let out = ''
  let cursor = 0
  const matcher = new RegExp(
    '!\\[([^\\]]*)\\]\\(([^)\\s]+)\\)|\\[([^\\]]+)\\]\\(([^)\\s]+)\\)|\\*\\*\\*([^*]+)\\*\\*\\*|\\*\\*([^*]+)\\*\\*|~~([^~]+)~~|==([^=]+)==|' + CODE_MARK + '([^' + CODE_MARK + ']+)' + CODE_MARK + '|\\*([^*]+)\\*|\\^([^\\^]+)\\^|~([^~]+)~',
    'g',
  )
  let m: RegExpExecArray | null
  while ((m = matcher.exec(raw)) !== null) {
    out += escapeHtml(raw.slice(cursor, m.index))
    const token = m[0]
    if (m[2] !== undefined) out += isSafeImageSrc(m[2]) ? '<img src="' + escapeHtml(m[2].trim()) + '" alt="' + escapeHtml(m[1]) + '" loading="lazy">' : escapeHtml(token)
    else if (m[4] !== undefined) out += isSafeHref(m[4]) ? '<a href="' + escapeHtml(m[4].trim()) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(m[3]) + '</a>' : escapeHtml(token)
    else if (m[5] !== undefined) out += '<strong><em>' + escapeHtml(m[5]) + '</em></strong>'
    else if (m[6] !== undefined) out += '<strong>' + escapeHtml(m[6]) + '</strong>'
    else if (m[7] !== undefined) out += '<del>' + escapeHtml(m[7]) + '</del>'
    else if (m[8] !== undefined) out += '<mark>' + escapeHtml(m[8]) + '</mark>'
    else if (m[9] !== undefined) out += '<code>' + escapeHtml(m[9]) + '</code>'
    else if (m[10] !== undefined) out += '<em>' + escapeHtml(m[10]) + '</em>'
    else if (m[11] !== undefined) out += '<sup>' + escapeHtml(m[11]) + '</sup>'
    else if (m[12] !== undefined) out += '<sub>' + escapeHtml(m[12]) + '</sub>'
    cursor = m.index + token.length
  }
  out += escapeHtml(raw.slice(cursor))
  return out
}

function splitTableRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((s) => s.trim())
}
function isTableSeparator(line: string): boolean {
  return /^\s*\|?(\s*:?-+:?\s*\|)+\s*$/.test(line) && line.includes('-')
}

export function renderDemoMarkdown(markdown: string): string {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n')
  const html: string[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const fence = new RegExp('^\\s*' + CODE_MARK + '{3}([a-zA-Z0-9_-]*)\\s*$').exec(line)
    if (fence) {
      const buf: string[] = []
      i++
      const closeRe = new RegExp('^\\s*' + CODE_MARK + '{3}\\s*$')
      while (i < lines.length && !closeRe.test(lines[i])) { buf.push(lines[i]); i++ }
      if (i < lines.length) i++
      html.push('<pre><code' + (fence[1] ? ' class="language-' + fence[1] + '"' : '') + '>' + escapeHtml(buf.join('\n')) + '</code></pre>')
      continue
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line)
    if (h) { const lv = h[1].length; html.push('<h' + lv + '>' + renderInlineMarkdown(h[2]) + '</h' + lv + '>'); i++; continue }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { html.push('<hr>'); i++; continue }
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const heads = splitTableRow(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(splitTableRow(lines[i])); i++ }
      html.push('<table><thead><tr>' + heads.map((c) => '<th>' + renderInlineMarkdown(c) + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r) => '<tr>' + heads.map((_, k) => '<td>' + renderInlineMarkdown(r[k] ?? '') + '</td>').join('') + '</tr>').join('') + '</tbody></table>')
      continue
    }
    if (/^\s*>/.test(line)) {
      const buf: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, '')); i++ }
      html.push('<blockquote>' + buf.map((b) => (b ? '<p>' + renderInlineMarkdown(b) + '</p>' : '')).join('') + '</blockquote>')
      continue
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const item = lines[i].replace(/^\s*[-*]\s+/, '')
        const task = /^\[([ xX])\]\s+/.exec(item)
        if (task) {
          const checked = task[1].toLowerCase() === 'x' ? ' checked' : ''
          items.push('<li class="task-item"><input type="checkbox" disabled' + checked + '> ' + renderInlineMarkdown(item.slice(task[0].length)) + '</li>')
        } else items.push('<li>' + renderInlineMarkdown(item) + '</li>')
        i++
      }
      html.push('<ul>' + items.join('') + '</ul>')
      continue
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push('<li>' + renderInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, '')) + '</li>'); i++ }
      html.push('<ol>' + items.join('') + '</ol>')
      continue
    }
    const buf: string[] = []
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      buf.push(lines[i]); i++
    }
    html.push('<p>' + buf.map((b) => renderInlineMarkdown(b)).join('<br>') + '</p>')
  }
  return html.join('')
}

export function tokenizeDemoMarkdown(line: string): DemoToken[] {
  const tokens: DemoToken[] = []
  if (/^#{1,6}\s/.test(line)) return [{ text: line, kind: 'heading' }]
  const re = new RegExp('(' + CODE_MARK + '[^' + CODE_MARK + ']+' + CODE_MARK + ')|(\\*\\*[^*]+\\*\\*)|(~~[^~]+~~)|(==[^=]+==)|(\\[[^\\]]+\\]\\([^)]+\\))|(^\\s*>|^\\s*[-*]\\s+|^\\s*\\d+\\.\\s+)', 'gm')
  let cursor = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(line)) !== null) {
    if (m.index > cursor) tokens.push({ text: line.slice(cursor, m.index), kind: 'text' })
    const kind = m[1] ? 'code' : m[2] || m[3] || m[4] ? 'bold' : m[5] ? 'link' : 'list'
    tokens.push({ text: m[0], kind })
    cursor = m.index + m[0].length
  }
  if (cursor < line.length || tokens.length === 0) tokens.push({ text: line.slice(cursor), kind: 'text' })
  return tokens
}