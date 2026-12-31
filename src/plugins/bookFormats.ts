import { unzipSync } from 'fflate'
import { decodeNovelBuffer, extractAuthor, deriveBookTitle, isChapterHeading } from './novel'
import { cleanSingleLine } from './todo'

export type BookFormat = 'TXT' | 'EPUB' | 'MOBI' | 'AZW' | 'AZW3' | 'PRC' | 'PDF' | 'FB2' | 'DOCX' | 'HTML' | 'RTF' | 'MD'

export interface ParsedBook {
  text: string
  title: string
  author: string
  format: BookFormat
  encoding: string
}

type BinaryInput = ArrayBuffer | Uint8Array

const EXTENSION_FORMATS: Record<string, BookFormat> = {
  txt: 'TXT',
  text: 'TXT',
  epub: 'EPUB',
  mobi: 'MOBI',
  prc: 'PRC',
  azw: 'AZW',
  azw3: 'AZW3',
  pdf: 'PDF',
  fb2: 'FB2',
  fbz: 'FB2',
  docx: 'DOCX',
  html: 'HTML',
  htm: 'HTML',
  xhtml: 'HTML',
  rtf: 'RTF',
  md: 'MD',
  markdown: 'MD',
}

export const BOOK_ACCEPT =
  '.txt,.text,.epub,.mobi,.prc,.azw,.azw3,.fb2,.fbz,.pdf,.docx,.html,.htm,.xhtml,.rtf,.md,.markdown,text/plain'

export const BOOK_FORMAT_LABELS: Record<BookFormat, string> = {
  TXT: 'TXT 文本',
  EPUB: 'EPUB',
  MOBI: 'MOBI',
  PRC: 'PRC',
  AZW: 'AZW',
  AZW3: 'AZW3 / KF8',
  PDF: 'PDF',
  FB2: 'FB2',
  DOCX: 'DOCX',
  HTML: 'HTML',
  RTF: 'RTF',
  MD: 'Markdown',
}

export function detectBookFormat(fileName: string, mime = ''): BookFormat | null {
  const match = /\.([a-z0-9]+)$/i.exec(fileName.trim())
  if (match) {
    const format = EXTENSION_FORMATS[match[1].toLowerCase()]
    if (format) return format
    return null
  }
  if (mime === 'text/plain') return 'TXT'
  return null
}

export function isSupportedBookFile(fileName: string, mime = ''): boolean {
  return detectBookFormat(fileName, mime) !== null
}

function toBytes(input: BinaryInput): Uint8Array {
  return input instanceof Uint8Array ? input : new Uint8Array(input)
}

export function makeChapterHeading(title: string, index: number): string {
  const clean = cleanSingleLine(decodeHtmlEntities(title || ''))
  if (!clean) return `第 ${index} 章`
  if (isChapterHeading(clean)) return clean
  const truncated = clean.length > 30 ? `${clean.slice(0, 30)}…` : clean
  return `第 ${index} 章 ${truncated}`
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  middot: '·',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  times: '×',
  divide: '÷',
  laquo: '«',
  raquo: '»',
  deg: '°',
  plusmn: '±',
  yen: '¥',
  euro: '€',
  pound: '£',
  sect: '§',
  para: '¶',
}

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const isHex = entity[1].toLowerCase() === 'x'
      const code = isHex ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match
      try {
        return String.fromCodePoint(code)
      } catch {
        return match
      }
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match
  })
}

export function cleanBookLines(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) =>
      line
        .replace(/[\u00a0\u200b-\u200d\ufeff]/g, ' ')
        .replace(/\t/g, ' ')
        .replace(/[ ]{2,}/g, ' ')
        .trim(),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function htmlToText(html: string): string {
  let text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|template|svg|head)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<rt\b[^>]*>[\s\S]*?<\/rt>/gi, '')
    .replace(/<rp\b[^>]*>[\s\S]*?<\/rp>/gi, '')
  text = text.replace(/<br\b[^>]*\/?>/gi, '\n')
  text = text.replace(
    /<\/?(?:p|div|section|article|header|footer|aside|main|blockquote|pre|figure|figcaption|li|ul|ol|dl|dt|dd|tr|table|h[1-6])\b[^>]*>/gi,
    '\n',
  )
  text = text.replace(/<\/?(?:td|th)\b[^>]*>/gi, ' ')
  text = text.replace(/<[^>]+>/g, '')
  text = decodeHtmlEntities(text)
  return cleanBookLines(text)
}

export function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const re = /([:\w-]+)\s*=\s*("([^"]*)"|'([^']*)')/g
  let match: RegExpExecArray | null
  while ((match = re.exec(tag)) !== null) {
    attrs[match[1].toLowerCase()] = decodeHtmlEntities(match[3] ?? match[4] ?? '')
  }
  return attrs
}

function normalizeZipPath(path: string): string {
  const parts: string[] = []
  for (const part of path.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return parts.join('/')
}

function resolveZipPath(baseFile: string, href: string): string {
  const withoutHash = href.split('#')[0]
  let decoded = withoutHash
  try {
    decoded = decodeURIComponent(withoutHash)
  } catch {
    decoded = withoutHash
  }
  if (decoded.startsWith('/')) return normalizeZipPath(decoded)
  const dir = baseFile.includes('/') ? baseFile.slice(0, baseFile.lastIndexOf('/')) : ''
  return normalizeZipPath(dir ? `${dir}/${decoded}` : decoded)
}

function removeLeadingHeading(text: string, heading: string): string {
  const clean = cleanSingleLine(heading)
  if (!clean) return text
  const lines = text.split('\n')
  const firstIdx = lines.findIndex((line) => line.trim() !== '')
  if (firstIdx >= 0 && cleanSingleLine(lines[firstIdx]) === clean) {
    lines.splice(firstIdx, 1)
    return lines.join('\n').trim()
  }
  return text
}

function extractHtmlTitle(html: string): string {
  const match = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  if (!match) return ''
  return cleanSingleLine(decodeHtmlEntities(match[1].replace(/<[^>]+>/g, '')))
}

function extractHtmlMetaAuthor(html: string): string {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? []
  for (const tag of tags) {
    const attrs = parseAttributes(tag)
    const name = (attrs.name || attrs.property || '').toLowerCase()
    if ((name === 'author' || name === 'books:author' || name === 'dc.creator') && attrs.content) {
      return cleanSingleLine(attrs.content)
    }
  }
  return ''
}

function makeZipIndex(files: Record<string, Uint8Array>) {
  const entries = new Map<string, Uint8Array>()
  const lower = new Map<string, string>()
  for (const [name, data] of Object.entries(files)) {
    const norm = normalizeZipPath(name.replace(/^\/+/, ''))
    if (!norm) continue
    entries.set(norm, data)
    lower.set(norm.toLowerCase(), norm)
  }
  return {
    get(path: string): { path: string; data: Uint8Array } | null {
      const norm = normalizeZipPath(path)
      if (entries.has(norm)) return { path: norm, data: entries.get(norm)! }
      const actual = lower.get(norm.toLowerCase())
      return actual ? { path: actual, data: entries.get(actual)! } : null
    },
    entries,
  }
}

function unzipBook(bytes: Uint8Array, label: string): Record<string, Uint8Array> {
  try {
    return unzipSync(bytes)
  } catch {
    throw new Error(`${label} 文件损坏，或不是有效的 ZIP 容器`)
  }
}

function parseEpub(fileName: string, bytes: Uint8Array): ParsedBook {
  const zip = makeZipIndex(unzipBook(bytes, 'EPUB'))
  const container = zip.get('META-INF/container.xml')
  let opfPath = ''
  if (container) {
    const containerXml = decodeNovelBuffer(container.data).text
    const match = /<rootfile\b[^>]*full-path\s*=\s*["']([^"']+)["']/i.exec(containerXml)
    if (match) opfPath = match[1]
  }
  if (!opfPath) {
    const fallback = [...zip.entries.keys()].find((key) => key.toLowerCase().endsWith('.opf'))
    if (fallback) opfPath = fallback
  }
  const opfEntry = opfPath ? zip.get(opfPath) : null
  if (!opfEntry) throw new Error('EPUB 缺少 OPF 清单文件，无法解析')
  const opf = decodeNovelBuffer(opfEntry.data).text
  const metaBlock = /<metadata\b[^>]*>([\s\S]*?)<\/metadata>/i.exec(opf)?.[1] ?? opf
  const titleMatch = /<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/i.exec(metaBlock)
  const title = titleMatch ? cleanSingleLine(decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ''))) : ''
  const creators: string[] = []
  for (const match of metaBlock.matchAll(/<dc:creator\b[^>]*>([\s\S]*?)<\/dc:creator>/gi)) {
    const name = cleanSingleLine(decodeHtmlEntities(match[1].replace(/<[^>]+>/g, '')))
    if (name && !creators.includes(name)) creators.push(name)
  }
  const author = creators.join('、')

  interface ManifestItem {
    id: string
    href: string
    mediaType: string
    properties: string
  }
  const manifest = new Map<string, ManifestItem>()
  for (const match of opf.matchAll(/<item\b([^>]*?)\/?>/gi)) {
    const attrs = parseAttributes(match[1])
    if (!attrs.id || !attrs.href) continue
    manifest.set(attrs.id, {
      id: attrs.id,
      href: attrs.href,
      mediaType: attrs['media-type'] ?? '',
      properties: attrs.properties ?? '',
    })
  }
  const spineAttrs = parseAttributes(/<spine\b([^>]*)>/i.exec(opf)?.[1] ?? '')
  const spineBlock = /<spine\b[^>]*>([\s\S]*?)<\/spine>/i.exec(opf)?.[1] ?? ''
  const spineRefs: Array<{ idref: string; linear: boolean }> = []
  for (const match of spineBlock.matchAll(/<itemref\b([^>]*?)\/?>/gi)) {
    const attrs = parseAttributes(match[1])
    if (attrs.idref) spineRefs.push({ idref: attrs.idref, linear: attrs.linear !== 'no' })
  }

  const tocMap = new Map<string, string>()
  const registerToc = (baseFile: string, href: string, label: string) => {
    const target = resolveZipPath(baseFile, href)
    const cleanLabel = cleanSingleLine(label)
    if (target && cleanLabel && !tocMap.has(target.toLowerCase())) tocMap.set(target.toLowerCase(), cleanLabel)
  }

  const navItem = [...manifest.values()].find((item) => item.properties.split(/\s+/).includes('nav'))
  if (navItem) {
    const navPath = resolveZipPath(opfEntry.path, navItem.href)
    const navEntry = zip.get(navPath)
    if (navEntry) {
      const navHtml = decodeNovelBuffer(navEntry.data).text
      const navBlock = /<nav\b[^>]*>([\s\S]*?)<\/nav>/i.exec(navHtml)?.[1] ?? navHtml
      for (const match of navBlock.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
        const attrs = parseAttributes(match[1])
        if (!attrs.href) continue
        registerToc(navEntry.path, attrs.href, htmlToText(match[2]))
      }
    }
  }

  if (tocMap.size === 0) {
    const ncxItem =
      (spineAttrs.toc ? manifest.get(spineAttrs.toc) : undefined) ??
      [...manifest.values()].find((item) => item.mediaType.toLowerCase().includes('dtbncx'))
    if (ncxItem) {
      const ncxPath = resolveZipPath(opfEntry.path, ncxItem.href)
      const ncxEntry = zip.get(ncxPath)
      if (ncxEntry) {
        const ncxXml = decodeNovelBuffer(ncxEntry.data).text
        let pendingLabel = ''
        const tokenRe = /<text\b[^>]*>([\s\S]*?)<\/text>|<content\b([^>]*?)\/?>/gi
        let token: RegExpExecArray | null
        while ((token = tokenRe.exec(ncxXml)) !== null) {
          if (token[1] !== undefined) {
            pendingLabel = cleanSingleLine(htmlToText(token[1]))
          } else {
            const attrs = parseAttributes(token[2] ?? '')
            if (attrs.src && pendingLabel) registerToc(ncxEntry.path, attrs.src, pendingLabel)
            pendingLabel = ''
          }
        }
      }
    }
  }

  const linearRefs = spineRefs.filter((ref) => ref.linear)
  const chosenRefs = linearRefs.length > 0 ? linearRefs : spineRefs
  let items = chosenRefs
    .map((ref) => manifest.get(ref.idref))
    .filter((item): item is ManifestItem => Boolean(item))
  if (items.length === 0) {
    items = [...manifest.values()]
      .filter((item) => /html|xhtml/i.test(item.mediaType) || /\.x?html?$/i.test(item.href))
      .sort((a, b) => a.href.localeCompare(b.href))
  }

  const chapters: string[] = []
  let chapterNumber = 0
  for (const item of items) {
    if (item.mediaType && !/html|xhtml|xml/i.test(item.mediaType)) continue
    const entry = zip.get(resolveZipPath(opfEntry.path, item.href))
    if (!entry) continue
    const html = decodeNovelBuffer(entry.data).text
    const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html)
    const bodyHtml = bodyMatch ? bodyMatch[1] : html
    const headingMatch = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(bodyHtml)
    const headingText = headingMatch ? cleanSingleLine(htmlToText(headingMatch[1])) : ''
    const tocTitle = tocMap.get(entry.path.toLowerCase()) ?? tocMap.get(resolveZipPath(opfEntry.path, item.href).toLowerCase()) ?? ''
    let bodyText = htmlToText(bodyHtml)
    const titleCandidate = cleanSingleLine(tocTitle || headingText)
    if (titleCandidate) {
      bodyText = removeLeadingHeading(bodyText, headingText || titleCandidate)
      chapterNumber++
      const heading = makeChapterHeading(titleCandidate, chapterNumber)
      chapters.push(`${heading}\n${bodyText}`.trim())
    } else if (bodyText) {
      chapters.push(bodyText)
    }
  }

  const text = chapters.join('\n\n').trim()
  if (!text) throw new Error('EPUB 中没有可读取的正文内容')
  return {
    text,
    title: title || deriveBookTitle(fileName),
    author: author || extractAuthor(text),
    format: 'EPUB',
    encoding: 'UTF-8',
  }
}

function parseHtmlBook(fileName: string, bytes: Uint8Array): ParsedBook {
  const decoded = decodeNovelBuffer(bytes)
  const text = htmlToText(decoded.text)
  if (!text) throw new Error('HTML 中没有可读取的正文内容')
  return {
    text,
    title: extractHtmlTitle(decoded.text) || deriveBookTitle(fileName),
    author: extractHtmlMetaAuthor(decoded.text) || extractAuthor(text),
    format: 'HTML',
    encoding: decoded.encoding,
  }
}

function parseFb2Book(fileName: string, bytes: Uint8Array, zipped: boolean): ParsedBook {
  let xml = ''
  if (zipped) {
    const zip = makeZipIndex(unzipBook(bytes, 'FBZ'))
    const fb2Entry = [...zip.entries.entries()].find(([name]) => name.toLowerCase().endsWith('.fb2'))?.[1]
    const chosen = fb2Entry ? { data: fb2Entry } : zip.get([...zip.entries.keys()][0] ?? '')
    if (!chosen) throw new Error('FBZ 压缩包中没有找到 FB2 文件')
    xml = decodeNovelBuffer(chosen.data).text
  } else {
    xml = decodeNovelBuffer(bytes).text
  }
  if (!xml.trim()) throw new Error('FB2 文件内容为空')
  const bookTitleMatch = /<book-title\b[^>]*>([\s\S]*?)<\/book-title>/i.exec(xml)
  const title = bookTitleMatch ? cleanSingleLine(decodeHtmlEntities(bookTitleMatch[1].replace(/<[^>]+>/g, ''))) : ''
  let author = ''
  const authorBlock = /<author\b[^>]*>([\s\S]*?)<\/author>/i.exec(xml)?.[1] ?? ''
  if (authorBlock) {
    const parts: string[] = []
    for (const tag of ['first-name', 'middle-name', 'last-name', 'nickname']) {
      const match = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(authorBlock)
      const value = match ? cleanSingleLine(decodeHtmlEntities(match[1].replace(/<[^>]+>/g, ''))) : ''
      if (value && !parts.includes(value)) parts.push(value)
    }
    author = parts.join(' ')
  }

  const bodyMatches = [...xml.matchAll(/<body\b[^>]*>([\s\S]*?)<\/body>/gi)]
  const bodies = bodyMatches.length > 0 ? bodyMatches.map((match) => match[1]) : [xml]
  let chapterNumber = 0
  const chapterTexts: string[] = []
  for (const body of bodies) {
    let working = body
      .replace(/<binary\b[\s\S]*?<\/binary>/gi, '')
      .replace(/<title\b[^>]*>([\s\S]*?)<\/title>/gi, (_match, inner: string) => {
        const headingText = cleanSingleLine(decodeHtmlEntities(inner.replace(/<[^>]+>/g, ' ')))
        if (!headingText) return '\n'
        chapterNumber++
        return `\n${makeChapterHeading(headingText, chapterNumber)}\n`
      })
    working = working
      .replace(/<(?:p|v|subtitle|text-author|date)\b[^>]*>([\s\S]*?)<\/(?:p|v|subtitle|text-author|date)>/gi, '$1\n')
      .replace(/<empty-line\b[^>]*\/?>/gi, '\n')
      .replace(/<br\b[^>]*\/?>/gi, '\n')
      .replace(/<\/?(?:section|body|poem|stanza|cite|epigraph|annotation|table|tr|td|th|title-info|document-info)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, '')
    const text = cleanBookLines(decodeHtmlEntities(working))
    if (text) chapterTexts.push(text)
  }
  const text = chapterTexts.join('\n\n').trim()
  if (!text) throw new Error('FB2 中没有可读取的正文内容')
  return {
    text,
    title: title || deriveBookTitle(fileName),
    author: author || extractAuthor(text),
    format: 'FB2',
    encoding: 'UTF-8',
  }
}

function parseDocxBook(fileName: string, bytes: Uint8Array): ParsedBook {
  const zip = makeZipIndex(unzipBook(bytes, 'DOCX'))
  const docEntry = zip.get('word/document.xml')
  if (!docEntry) throw new Error('DOCX 缺少 word/document.xml，无法解析')
  const xml = decodeNovelBuffer(docEntry.data).text
  const core = zip.get('docProps/core.xml')
  const coreXml = core ? decodeNovelBuffer(core.data).text : ''
  const metaTitle = /<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/i.exec(coreXml)?.[1] ?? ''
  const metaCreator = /<dc:creator\b[^>]*>([\s\S]*?)<\/dc:creator>/i.exec(coreXml)?.[1] ?? ''

  const paragraphs: string[] = []
  let chapterNumber = 0
  for (const match of xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/gi)) {
    const pXml = match[1]
    const styleMatch = /<w:pStyle\b[^>]*w:val\s*=\s*["']([^"']+)["']/i.exec(pXml)
    const style = styleMatch?.[1] ?? ''
    let paragraph = ''
    const tokenRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/?>|<w:br\b[^>]*\/?>|<w:cr\b[^>]*\/?>/gi
    let token: RegExpExecArray | null
    while ((token = tokenRe.exec(pXml)) !== null) {
      if (token[1] !== undefined) paragraph += decodeHtmlEntities(token[1].replace(/<[^>]+>/g, ''))
      else if (/^<w:tab/i.test(token[0])) paragraph += ' '
      else paragraph += ' '
    }
    const text = cleanSingleLine(paragraph)
    if (!text) continue
    const looksHeading = /(?:heading|标题)\s*[1-6]|^title$/i.test(style) || isChapterHeading(text)
    if (looksHeading) {
      chapterNumber++
      paragraphs.push(makeChapterHeading(text, chapterNumber))
    } else {
      paragraphs.push(text)
    }
  }
  const text = cleanBookLines(paragraphs.join('\n'))
  if (!text) throw new Error('DOCX 中没有可读取的正文内容')
  return {
    text,
    title: cleanSingleLine(decodeHtmlEntities(metaTitle.replace(/<[^>]+>/g, ''))) || deriveBookTitle(fileName),
    author: cleanSingleLine(decodeHtmlEntities(metaCreator.replace(/<[^>]+>/g, ''))) || extractAuthor(text),
    format: 'DOCX',
    encoding: 'UTF-8',
  }
}

export function rtfToText(rtf: string): string {
  const codepage = /\\ansicpg(\d+)/.exec(rtf)?.[1] ?? ''
  const ignorable = new Set([
    'fonttbl',
    'colortbl',
    'stylesheet',
    'info',
    'pict',
    'header',
    'footer',
    'headerl',
    'headerr',
    'headerf',
    'footerl',
    'footerr',
    'footerf',
    'listtable',
    'listoverridetable',
    'revtbl',
    'themedata',
    'colorschememapping',
    'latentstyles',
    'datastore',
    'xmlnstbl',
    'object',
    'shp',
    'shpinst',
    'fldinst',
    'nonshppict',
    'pgdsctbl',
    'rsidtbl',
    'filetbl',
    'listnames',
    'listlevels',
    'listoverride',
  ])
  const decodePending = (bytes: number[]): string => {
    const u8 = new Uint8Array(bytes)
    const label =
      codepage === '936'
        ? 'gb18030'
        : codepage === '950'
          ? 'big5'
          : codepage === '65001'
            ? 'utf-8'
            : codepage === '1252'
              ? 'windows-1252'
              : ''
    if (label) {
      try {
        return new TextDecoder(label).decode(u8)
      } catch {
        // fall through
      }
    }
    return decodeNovelBuffer(u8).text
  }
  let out = ''
  let pendingBytes: number[] = []
  const flush = () => {
    if (pendingBytes.length > 0) {
      out += decodePending(pendingBytes)
      pendingBytes = []
    }
  }
  const append = (value: string) => {
    flush()
    out += value
  }
  const stack: boolean[] = []
  let skip = false
  let i = 0
  while (i < rtf.length) {
    const ch = rtf[i]
    if (ch === '{') {
      let j = i + 1
      while (j < rtf.length && /\s/.test(rtf[j])) j++
      let groupSkip = skip
      if (rtf[j] === '\\') {
        let k = j + 1
        if (rtf[k] === '*') {
          groupSkip = true
        } else {
          let end = k
          while (end < rtf.length && /[a-zA-Z]/.test(rtf[end])) end++
          const word = rtf.slice(k, end).toLowerCase()
          if (ignorable.has(word)) groupSkip = true
        }
      }
      stack.push(skip)
      skip = groupSkip
      i++
      continue
    }
    if (ch === '}') {
      if (!skip) flush()
      skip = stack.pop() ?? false
      i++
      continue
    }
    if (ch === '\\') {
      const next = rtf[i + 1]
      if (next === undefined) break
      if (next === '\\' || next === '{' || next === '}') {
        if (!skip) append(next)
        i += 2
        continue
      }
      if (next === '~') {
        if (!skip) append(' ')
        i += 2
        continue
      }
      if (next === '_') {
        if (!skip) append('-')
        i += 2
        continue
      }
      if (next === '-' || next === '*') {
        i += 2
        continue
      }
      if (next === "'") {
        const hex = rtf.slice(i + 2, i + 4)
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          if (!skip) pendingBytes.push(parseInt(hex, 16))
          i += 4
          continue
        }
        i += 2
        continue
      }
      if (/[a-zA-Z]/.test(next)) {
        let j = i + 1
        while (j < rtf.length && /[a-zA-Z]/.test(rtf[j])) j++
        const word = rtf.slice(i + 1, j).toLowerCase()
        let k = j
        if (rtf[k] === '-' || rtf[k] === '+') k++
        while (k < rtf.length && /[0-9]/.test(rtf[k])) k++
        const paramText = rtf.slice(j, k)
        const num = paramText ? Number(paramText) : NaN
        if (rtf[k] === ' ') k++
        i = k
        if (skip) continue
        if (word === 'par' || word === 'line') append('\n')
        else if (word === 'tab') append(' ')
        else if (word === 'u') {
          flush()
          if (Number.isFinite(num)) {
            out += String.fromCharCode(num < 0 ? num + 65536 : num)
            if (rtf[i] === '?') i++
            else if (rtf[i] === '\\' && rtf[i + 1] === "'") i += 4
          }
        }
        continue
      }
      i += 2
      continue
    }
    if (ch === '\r' || ch === '\n') {
      i++
      continue
    }
    if (!skip) append(ch)
    i++
  }
  flush()
  return cleanBookLines(out)
}

function parseRtfBook(fileName: string, bytes: Uint8Array): ParsedBook {
  const raw = new TextDecoder('latin1').decode(bytes)
  if (!raw.includes('{\\rtf')) throw new Error('不是有效的 RTF 文档')
  const text = rtfToText(raw)
  if (!text) throw new Error('RTF 中没有可读取的正文内容')
  const titleMatch = /\{\\title\s+([^{}]*)\}/.exec(raw)
  const authorMatch = /\{\\author\s+([^{}]*)\}/.exec(raw)
  const title = titleMatch ? cleanSingleLine(decodeHtmlEntities(titleMatch[1])) : ''
  const author = authorMatch ? cleanSingleLine(decodeHtmlEntities(authorMatch[1])) : ''
  return {
    text,
    title: title || deriveBookTitle(fileName),
    author: author || extractAuthor(text),
    format: 'RTF',
    encoding: 'UTF-8',
  }
}

function readUint32(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 4 > bytes.length) return 0
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0
}

function readUint16(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 2 > bytes.length) return 0
  return (bytes[offset] << 8) | bytes[offset + 1]
}

function mobiVersion(bytes: Uint8Array): number {
  if (bytes.length < 78) return 0
  const recordCount = readUint16(bytes, 76)
  if (recordCount <= 0) return 0
  const firstRecord = readUint32(bytes, 78)
  if (firstRecord + 40 > bytes.length) return 0
  const magic = String.fromCharCode(bytes[firstRecord + 16], bytes[firstRecord + 17], bytes[firstRecord + 18], bytes[firstRecord + 19])
  if (magic !== 'MOBI') return 0
  return readUint32(bytes, firstRecord + 36)
}

async function parseMobiBook(fileName: string, bytes: Uint8Array, format: BookFormat): Promise<ParsedBook> {
  if (bytes.length < 78) throw new Error('MOBI / AZW 文件过小或已损坏')
  const recordCount = readUint16(bytes, 76)
  const firstRecord = readUint32(bytes, 78)
  if (recordCount <= 0 || firstRecord + 20 > bytes.length) throw new Error('MOBI / AZW 文件头不完整')
  const encryption = readUint16(bytes, firstRecord + 12)
  if (encryption !== 0) {
    throw new Error('该电子书受 DRM 保护，无法直接读取；请导入无 DRM 的 EPUB / TXT 版本，或使用对应的官方阅读器')
  }
  const mod = await import('@lingo-reader/mobi-parser')
  const version = mobiVersion(bytes)
  const preferKf8 = version >= 8
  const tryInit = async () => {
    try {
      return await (preferKf8 ? mod.initKf8File(bytes) : mod.initMobiFile(bytes))
    } catch (error) {
      try {
        return await (preferKf8 ? mod.initMobiFile(bytes) : mod.initKf8File(bytes))
      } catch {
        throw error
      }
    }
  }
  let parser: Awaited<ReturnType<typeof mod.initMobiFile>> | Awaited<ReturnType<typeof mod.initKf8File>>
  try {
    parser = await tryInit()
  } catch {
    throw new Error('无法解析 MOBI / AZW3 文件，可能包含 DRM 保护或内部格式损坏；请尝试用 Calibre 转换为 EPUB 后导入')
  }
  try {
    const meta = parser.getMetadata()
    const spine = parser.getSpine()
    const toc = parser.getToc()
    const tocMap = new Map<string, string>()
    const walkToc = (items: Array<{ label?: string; href?: string; children?: unknown[] }>) => {
      for (const item of items) {
        if (item.href && item.label) {
          try {
            const resolved = parser.resolveHref(item.href)
            if (resolved?.id && !tocMap.has(resolved.id)) tocMap.set(resolved.id, cleanSingleLine(item.label))
          } catch {
            // ignore unresolved toc entries
          }
        }
        if (Array.isArray(item.children) && item.children.length > 0) {
          walkToc(item.children as Array<{ label?: string; href?: string; children?: unknown[] }>)
        }
      }
    }
    walkToc(toc as Array<{ label?: string; href?: string; children?: unknown[] }>)

    const chapters: string[] = []
    let chapterNumber = 0
    for (const item of spine) {
      const chapter = await parser.loadChapter(item.id)
      if (!chapter || typeof chapter.html !== 'string') continue
      const headingMatch = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(chapter.html)
      const headingText = headingMatch ? cleanSingleLine(htmlToText(headingMatch[1])) : ''
      const tocTitle = tocMap.get(item.id) ?? ''
      const titleCandidate = cleanSingleLine(tocTitle || headingText)
      let bodyText = htmlToText(chapter.html)
      if (titleCandidate) {
        bodyText = removeLeadingHeading(bodyText, headingText || titleCandidate)
        chapterNumber++
        chapters.push(`${makeChapterHeading(titleCandidate, chapterNumber)}\n${bodyText}`.trim())
      } else if (bodyText) {
        chapters.push(bodyText)
      }
    }
    const text = chapters.join('\n\n').trim()
    if (!text) throw new Error('MOBI / AZW3 中没有可读取的正文内容')
    const authors = Array.isArray(meta.author) ? meta.author.filter((name: string) => Boolean(name)) : []
    return {
      text,
      title: cleanSingleLine(meta.title || '') || deriveBookTitle(fileName),
      author: authors.join('、') || extractAuthor(text),
      format,
      encoding: 'UTF-8',
    }
  } finally {
    try {
      parser.destroy()
    } catch {
      // ignore resource cleanup errors
    }
  }
}

export async function parseBookBuffer(
  fileName: string,
  input: BinaryInput,
  mime = '',
): Promise<ParsedBook> {
  const format = detectBookFormat(fileName, mime)
  if (!format) throw new Error('不支持的文件格式')
  if (format === 'PDF') throw new Error('PDF 需要由异步导入器处理')
  const bytes = toBytes(input)
  if (format === 'TXT' || format === 'MD') {
    const decoded = decodeNovelBuffer(bytes)
    const text = format === 'MD' ? decoded.text.trim() : decoded.text
    if (!text.trim()) throw new Error('文本文件内容为空')
    return {
      text,
      title: deriveBookTitle(fileName),
      author: extractAuthor(text),
      format,
      encoding: decoded.encoding,
    }
  }
  if (format === 'EPUB') return parseEpub(fileName, bytes)
  if (format === 'HTML') return parseHtmlBook(fileName, bytes)
  if (format === 'FB2') return parseFb2Book(fileName, bytes, /\.fbz$/i.test(fileName))
  if (format === 'DOCX') return parseDocxBook(fileName, bytes)
  if (format === 'RTF') return parseRtfBook(fileName, bytes)
  if (format === 'MOBI' || format === 'PRC' || format === 'AZW' || format === 'AZW3') {
    return parseMobiBook(fileName, bytes, format)
  }
  throw new Error('不支持的文件格式')
}
