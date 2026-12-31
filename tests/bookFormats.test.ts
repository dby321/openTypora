import test from 'node:test'
import assert from 'node:assert/strict'
import { strToU8, zipSync } from 'fflate'
import {
  htmlToText,
  isSupportedBookFile,
  detectBookFormat,
  makeChapterHeading,
  parseBookBuffer,
  rtfToText,
} from '../src/plugins/bookFormats.ts'
import { parseChapterMarks, splitPlainTextChapters } from '../src/plugins/novel.ts'

test('detectBookFormat covers mainstream ebook extensions and rejects unknown files', () => {
  const cases: Array<[string, string]> = [
    ['novel.txt', 'TXT'],
    ['book.epub', 'EPUB'],
    ['book.mobi', 'MOBI'],
    ['book.prc', 'PRC'],
    ['book.azw', 'AZW'],
    ['book.azw3', 'AZW3'],
    ['book.pdf', 'PDF'],
    ['book.fb2', 'FB2'],
    ['book.fbz', 'FB2'],
    ['book.docx', 'DOCX'],
    ['book.html', 'HTML'],
    ['book.xhtml', 'HTML'],
    ['book.rtf', 'RTF'],
    ['book.md', 'MD'],
  ]
  for (const [name, expected] of cases) assert.equal(detectBookFormat(name), expected)
  assert.equal(detectBookFormat('notes.xyz'), null)
  assert.equal(isSupportedBookFile('notes.xyz'), false)
  assert.equal(detectBookFormat('README', 'text/plain'), 'TXT')
  assert.equal(makeChapterHeading('第一章 初到小镇', 1), '第一章 初到小镇')
  assert.equal(makeChapterHeading('茶馆里的老人', 2), '第 2 章 茶馆里的老人')
})

test('htmlToText removes scripts/styles and decodes entities', () => {
  const html = `
    <html><head><title>t</title><style>.x { color: red }</style></head>
    <body>
      <script>alert(1)</script>
      <h1>第一章 &amp; 开始</h1>
      <p>清晨的薄雾&nbsp;还没有散去。<br/>他走下车。</p>
      <ruby>汉字<rt>Hanzi</rt></ruby>
      <p>结尾 &#x4E16;&#30028;</p>
    </body></html>`
  const text = htmlToText(html)
  assert.ok(!text.includes('alert(1)'))
  assert.ok(!text.includes('Hanzi'))
  assert.ok(text.includes('第一章 & 开始'))
  assert.ok(text.includes('他走下车。'))
  assert.ok(text.includes('世界'))
})

test('EPUB 3 parsing resolves OPF, nav TOC, headings and spine content', async () => {
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>雾中小镇 &amp; 远方</dc:title>
    <dc:creator>测试作者</dc:creator>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="c1"/>
    <itemref idref="c2"/>
  </spine>
</package>`
  const nav = `<html xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>
    <li><a href="text/ch1.xhtml">第一章 初到小镇</a></li>
    <li><a href="text/ch2.xhtml">茶馆里的老人</a></li>
  </ol></nav></body></html>`
  const ch1 = `<html><head><title>ch1</title></head><body><h1>第一章 初到小镇</h1><p>清晨的薄雾还没有散去。</p><p>他走下车。</p></body></html>`
  const ch2 = `<html><body><h2>茶馆里的老人</h2><p>茶馆里只有一位老人。</p></body></html>`
  const epub = zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
    'OEBPS/content.opf': strToU8(opf),
    'OEBPS/nav.xhtml': strToU8(nav),
    'OEBPS/text/ch1.xhtml': strToU8(ch1),
    'OEBPS/text/ch2.xhtml': strToU8(ch2),
  })
  const parsed = await parseBookBuffer('雾中小镇.epub', epub)
  assert.equal(parsed.format, 'EPUB')
  assert.equal(parsed.title, '雾中小镇 & 远方')
  assert.equal(parsed.author, '测试作者')
  const marks = parseChapterMarks(parsed.text)
  assert.deepEqual(
    marks.map((m) => m.title),
    ['第一章 初到小镇', '第 2 章 茶馆里的老人'],
  )
  assert.ok(parsed.text.includes('清晨的薄雾还没有散去。'))
  assert.ok(parsed.text.includes('茶馆里只有一位老人。'))
  assert.equal(parsed.text.split('第一章 初到小镇').length - 1, 1)
})

test('EPUB 2 parsing builds TOC titles from NCX when XHTML has no heading', async () => {
  const opf = `<?xml version="1.0"?><package version="2.0">
    <metadata><dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">旧格式</dc:title></metadata>
    <manifest>
      <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
      <item id="c1" href="chap1.html" media-type="application/xhtml+xml"/>
    </manifest>
    <spine toc="ncx"><itemref idref="c1"/></spine>
  </package>`
  const ncx = `<ncx><navMap><navPoint id="p1"><navLabel><text>开端</text></navLabel><content src="chap1.html"/></navPoint></navMap></ncx>`
  const ch = `<html><body><p>Body text here.</p></body></html>`
  const epub = zipSync({
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?><container><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>',
    ),
    'content.opf': strToU8(opf),
    'toc.ncx': strToU8(ncx),
    'chap1.html': strToU8(ch),
  })
  const parsed = await parseBookBuffer('old.epub', epub)
  assert.ok(parsed.text.startsWith('第 1 章 开端'))
  assert.ok(parsed.text.includes('Body text here.'))
})

test('FB2 parsing extracts metadata, sections and titles', async () => {
  const fb2 = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0">
  <description><title-info>
    <book-title>测试书</book-title>
    <author><first-name>金</first-name><last-name>庸</last-name></author>
  </title-info></description>
  <body>
    <title><p>测试书</p></title>
    <section><title><p>第一章 江湖</p></title><p>第一段 &amp; 内容</p><empty-line/><p>第二段</p></section>
    <section><title><p>第二回 相逢</p></title><p>正文内容</p></section>
  </body>
</FictionBook>`
  const parsed = await parseBookBuffer('测试书.fb2', strToU8(fb2))
  assert.equal(parsed.format, 'FB2')
  assert.equal(parsed.title, '测试书')
  assert.equal(parsed.author, '金 庸')
  const marks = parseChapterMarks(parsed.text)
  assert.deepEqual(
    marks.map((m) => m.title),
    ['第 1 章 测试书', '第一章 江湖', '第二回 相逢'],
  )
  assert.ok(parsed.text.includes('第一段 & 内容'))
  assert.ok(parsed.text.includes('正文内容'))
})

test('DOCX parsing extracts heading styles, paragraphs and core metadata', async () => {
  const docXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>第一章 开始</w:t></w:r></w:p>
    <w:p><w:r><w:t>第一段 </w:t></w:r><w:r><w:t>内容</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>第二个标题</w:t></w:r></w:p>
    <w:p><w:r><w:t>第二段</w:t></w:r><w:r><w:tab/><w:t>继续</w:t></w:r></w:p>
  </w:body>
</w:document>`
  const coreXml = `<cp:coreProperties xmlns:cp="x" xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>文档测试</dc:title><dc:creator>作者乙</dc:creator>
  </cp:coreProperties>`
  const docx = zipSync({
    'word/document.xml': strToU8(docXml),
    'docProps/core.xml': strToU8(coreXml),
  })
  const parsed = await parseBookBuffer('test.docx', docx)
  assert.equal(parsed.format, 'DOCX')
  assert.equal(parsed.title, '文档测试')
  assert.equal(parsed.author, '作者乙')
  const marks = parseChapterMarks(parsed.text)
  assert.deepEqual(
    marks.map((m) => m.title),
    ['第一章 开始', '第 2 章 第二个标题'],
  )
  assert.ok(parsed.text.includes('第一段 内容'))
  assert.ok(parsed.text.includes('第二段 继续'))
})

test('HTML and RTF files are converted to readable text', async () => {
  const html = `<html><head><title>网页书</title><meta name="author" content="作者甲"><style>.a{}</style></head>
    <body><script>alert(1)</script><h1>第一章 开始</h1><p>正文 &amp; 内容</p></body></html>`
  const parsedHtml = await parseBookBuffer('web.html', strToU8(html))
  assert.equal(parsedHtml.format, 'HTML')
  assert.equal(parsedHtml.title, '网页书')
  assert.equal(parsedHtml.author, '作者甲')
  assert.ok(parsedHtml.text.includes('正文 & 内容'))
  assert.ok(!parsedHtml.text.includes('alert'))

  const rtf = "{\\rtf1\\ansi\\ansicpg936{\\fonttbl{\\f0 SimSun;}}\\f0 \\'b5\\'da\\'d2\\'bb\\'d5\\'c2 \\par Test par\\par Second \\u31532?\\u20108?}"
  const text = rtfToText(rtf)
  assert.ok(text.includes('第一章'))
  assert.ok(text.includes('Test par'))
  assert.ok(text.includes('第二'))
  const parsedRtf = await parseBookBuffer('raw.rtf', strToU8(rtf))
  assert.equal(parsedRtf.format, 'RTF')
  assert.ok(parsedRtf.text.includes('第一章'))
})

function buildMinimalMobi(html: string, title: string): Uint8Array {
  const encoder = new TextEncoder()
  const titleBytes = encoder.encode(title)
  const textBytes = encoder.encode(html)
  const record0 = new Uint8Array(300 + titleBytes.length)
  const dv = new DataView(record0.buffer)
  dv.setUint16(0, 1)
  dv.setUint32(4, textBytes.length)
  dv.setUint16(8, 1)
  dv.setUint16(10, 4096)
  dv.setUint16(12, 0)
  record0.set(encoder.encode('MOBI'), 16)
  dv.setUint32(20, 232)
  dv.setUint32(24, 2)
  dv.setUint32(28, 65001)
  dv.setUint32(32, 12345)
  dv.setUint32(36, 6)
  dv.setUint32(84, 300)
  dv.setUint32(88, titleBytes.length)
  dv.setUint32(128, 64)
  dv.setUint32(248, 0x45585448)
  dv.setUint32(252, 12)
  dv.setUint32(256, 0)
  record0.set(titleBytes, 300)
  const record0Offset = 96
  const out = new Uint8Array(record0Offset + record0.length + textBytes.length)
  const outView = new DataView(out.buffer)
  out.set(encoder.encode('Minimal Mobi'), 0)
  out.set(encoder.encode('BOOK'), 60)
  out.set(encoder.encode('MOBI'), 64)
  outView.setUint16(76, 2)
  outView.setUint32(78, record0Offset)
  outView.setUint32(86, record0Offset + record0.length)
  out.set(record0, record0Offset)
  out.set(textBytes, record0Offset + record0.length)
  return out
}

test('MOBI parsing extracts header metadata and chapter HTML', async () => {
  const mobi = buildMinimalMobi(
    '<html><head></head><body><h1>第一章 开始</h1><p>正文内容。</p></body></html>',
    '小测试书',
  )
  const parsed = await parseBookBuffer('mini.mobi', mobi)
  assert.equal(parsed.format, 'MOBI')
  assert.equal(parsed.title, '小测试书')
  assert.ok(parsed.text.includes('第一章 开始'))
  assert.ok(parsed.text.includes('正文内容。'))
})

test('long headingless text is paginated into readable sections', async () => {
  const paragraph = '这是一段没有章节标题的长篇正文内容，用来验证自动分节逻辑。\n'
  const longText = paragraph.repeat(800)
  const marks = splitPlainTextChapters(longText)
  assert.ok(marks.length > 1)
  assert.equal(marks[0].title, '第 1 节')
  assert.equal(marks[0].start, 0)
  assert.equal(marks[marks.length - 1].end, longText.length)
  for (let i = 0; i < marks.length; i++) {
    assert.ok(marks[i].end > marks[i].start)
    if (i > 0) assert.equal(marks[i].start, marks[i - 1].end)
  }
  const shortMarks = splitPlainTextChapters('短文本没有标题')
  assert.deepEqual(shortMarks, [{ title: '全文', start: 0, end: '短文本没有标题'.length }])

  const parsedTxt = await parseBookBuffer('long.txt', strToU8(longText))
  assert.equal(parsedTxt.format, 'TXT')
  assert.equal(parseChapterMarks(parsedTxt.text).length, marks.length)
})
