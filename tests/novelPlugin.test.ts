import test from 'node:test'
import assert from 'node:assert/strict'
import {
  chapterContent,
  chapterParagraphs,
  decodeNovelBuffer,
  deriveBookTitle,
  extractAuthor,
  extractAuthorFromFileName,
  formatFileSize,
  formatPercent,
  formatReadTime,
  isChapterHeading,
  normalizeBookMeta,
  normalizeReaderSettings,
  parseChapterMarks,
  parseReaderSettings,
  progressPercent,
  searchChapterIndexes,
  serializeReaderSettings,
} from '../src/plugins/novel.ts'

test('chapter detection recognizes common Chinese and English headings', () => {
  assert.equal(isChapterHeading('第一章 初到小镇'), true)
  assert.equal(isChapterHeading('  第123章 风起云涌  '), true)
  assert.equal(isChapterHeading('第一卷'), true)
  assert.equal(isChapterHeading('第一千二百三十四回 大结局'), true)
  assert.equal(isChapterHeading('Chapter 12 The Return'), true)
  assert.equal(isChapterHeading('序章 雨夜'), true)
  assert.equal(isChapterHeading('第三节课我们讨论了项目进度'), false)
  assert.equal(isChapterHeading('第一章讲的是主角离开家乡的故事，后面还有很长一段说明。'), false)
  assert.equal(isChapterHeading('这是一段普通正文'), false)
})

test('parseChapterMarks indexes preface and chapter content without duplication', () => {
  const text = [
    '作者：示例作者',
    '简介内容',
    '',
    '第一章 初到小镇',
    '清晨的薄雾还没有散去。',
    '他走下车。',
    '',
    '第二章 茶馆里的老人',
    '茶馆里只有一位老人。',
  ].join('\n')
  const marks = parseChapterMarks(text)
  assert.deepEqual(marks.map((m) => m.title), ['序章', '第一章 初到小镇', '第二章 茶馆里的老人'])
  assert.equal(chapterContent(text, marks[0]), '作者：示例作者\n简介内容')
  assert.equal(chapterContent(text, marks[1]), '清晨的薄雾还没有散去。\n他走下车。')
  assert.equal(chapterContent(text, marks[2]), '茶馆里只有一位老人。')
  assert.deepEqual(chapterParagraphs(chapterContent(text, marks[1])), ['清晨的薄雾还没有散去。', '他走下车。'])
})

test('parseChapterMarks falls back to a single full-text chapter', () => {
  const text = '第一段\n\n第二段'
  const marks = parseChapterMarks(text)
  assert.deepEqual(marks, [{ title: '全文', start: 0, end: text.length }])
  assert.equal(chapterContent(text, marks[0]), text)
  assert.deepEqual(parseChapterMarks('   \n  '), [])
})

test('decodeNovelBuffer detects UTF-8, UTF-16 BOM and GBK', () => {
  const utf8 = new TextEncoder().encode('第一章 开始')
  assert.deepEqual(decodeNovelBuffer(utf8), { text: '第一章 开始', encoding: 'UTF-8' })
  const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8])
  assert.equal(decodeNovelBuffer(withBom).text, '第一章 开始')
  const utf16le = new Uint8Array([0xff, 0xfe, 0x2c, 0x7b, 0x00, 0x4e, 0xe0, 0x7a])
  assert.deepEqual(decodeNovelBuffer(utf16le), { text: '第一章', encoding: 'UTF-16LE' })
  const gbk = new Uint8Array([0xb5, 0xda, 0xd2, 0xbb, 0xd5, 0xc2])
  const decoded = decodeNovelBuffer(gbk)
  assert.equal(decoded.text, '第一章')
  assert.equal(decoded.encoding, 'GB18030')
})

test('progressPercent interpolates across chapters and clamps to 0-100', () => {
  const text = '第一章 开始\n第一段内容\n第二章 继续\n第二段内容'
  const marks = parseChapterMarks(text)
  assert.equal(marks.length, 2)
  assert.equal(progressPercent(marks, 0, 0, text.length), 0)
  assert.equal(progressPercent(marks, marks.length - 1, 1, text.length), 100)
  const mid = progressPercent(marks, 1, 0, text.length)
  assert.ok(mid > 0 && mid < 100)
  assert.equal(progressPercent([], 0, 0, 100), 0)
  assert.equal(formatPercent(0), '0.0%')
  assert.equal(formatPercent(0.04), '<0.1%')
  assert.equal(formatPercent(99.96), '100%')
})

test('metadata helpers parse titles, authors and settings safely', () => {
  assert.equal(extractAuthor('书名\n作者：天蚕土豆\n状态：完结'), '天蚕土豆')
  assert.equal(extractAuthor('没有作者信息'), '')
  assert.equal(deriveBookTitle('D:/books/《斗破苍穹》作者：天蚕土豆.txt'), '斗破苍穹')
  assert.equal(extractAuthorFromFileName('D:/books/《斗破苍穹》作者：天蚕土豆.txt'), '天蚕土豆')
  assert.equal(deriveBookTitle('novel.txt'), 'novel')
  assert.equal(formatFileSize(2048), '2 KB')
  assert.equal(formatFileSize(5 * 1024 * 1024), '5.0 MB')
  assert.equal(formatReadTime(Date.now() - 5 * 60_000), '5 分钟前')
  assert.equal(formatReadTime(0), '未阅读')

  const settings = normalizeReaderSettings({ fontSize: 99, fontFamily: 'kai', lineHeight: 2, theme: 'night' })
  assert.deepEqual(settings, { fontSize: 32, fontFamily: 'kai', lineHeight: 2, theme: 'night' })
  assert.deepEqual(parseReaderSettings('oops'), {
    fontSize: 17,
    fontFamily: 'serif',
    lineHeight: 1.9,
    theme: 'auto',
  })
  assert.deepEqual(parseReaderSettings(serializeReaderSettings(settings)), settings)
})

test('searchChapterIndexes and normalizeBookMeta preserve valid metadata', () => {
  const text = '第一章 初到小镇\n正文\n第二章 茶馆里的老人\n正文'
  const marks = parseChapterMarks(text)
  assert.deepEqual(searchChapterIndexes(marks, '茶馆'), [1])
  assert.deepEqual(searchChapterIndexes(marks, ''), [0, 1])
  assert.deepEqual(searchChapterIndexes(marks, '不存在'), [])

  const meta = normalizeBookMeta(
    {
      id: 'book-1',
      title: '测试小说',
      author: '作者',
      chapterCount: 2,
      progress: { chapterIndex: 9, scrollRatio: 2, percent: 150 },
      bookmarks: [{ chapterIndex: 1, scrollRatio: 0.5, label: '第二章', createdAt: 10 }, { chapterIndex: -1 }],
    },
    123,
  )
  assert.ok(meta)
  assert.equal(meta.progress.chapterIndex, 1)
  assert.equal(meta.progress.scrollRatio, 1)
  assert.equal(meta.progress.percent, 100)
  assert.equal(meta.bookmarks.length, 1)
  assert.equal(meta.bookmarks[0].label, '第二章')
  assert.equal(normalizeBookMeta({ id: '', title: 'x' }), null)
})
