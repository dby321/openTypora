import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import { deriveBookTitle, extractAuthor } from './novel'
import type { ParsedBook } from './bookFormats'

export async function parsePdfBook(fileName: string, input: ArrayBuffer | Uint8Array): Promise<ParsedBook> {
  GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const loadingTask = getDocument({
    data: bytes,
    isEvalSupported: false,
    useWorkerFetch: false,
    verbosity: 0,
  })
  const doc = await loadingTask.promise
  try {
    let metaTitle = ''
    let metaAuthor = ''
    try {
      const metadata = await doc.getMetadata()
      const info = (metadata.info ?? {}) as Record<string, unknown>
      if (typeof info.Title === 'string') metaTitle = info.Title.trim()
      if (typeof info.Author === 'string') metaAuthor = info.Author.trim()
    } catch {
      // PDF metadata is optional.
    }
    const pages: string[] = []
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      let pageText = ''
      let lastY: number | null = null
      let lastX: number | null = null
      for (const item of content.items) {
        if (!('str' in item)) continue
        const str = item.str
        if (!str) continue
        const x = item.transform[4]
        const y = item.transform[5]
        if (lastY !== null && Math.abs(y - lastY) > 2.5) {
          if (pageText && !pageText.endsWith('\n')) pageText += '\n'
        } else if (lastX !== null && x - lastX > Math.max(12, (item.height || 0) * 1.8)) {
          if (pageText && !/[ \n]$/.test(pageText)) pageText += ' '
        }
        pageText += str
        lastY = y
        lastX = x + (item.width || 0)
      }
      const cleaned = pageText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n')
      if (cleaned) pages.push(cleaned)
      page.cleanup()
    }
    const text = pages.join('\n\n').trim()
    if (text.length < 10) {
      throw new Error('PDF 中没有可提取的文字（可能是扫描版图片 PDF，需要先 OCR 或转换为 EPUB / TXT 后再导入）')
    }
    return {
      text,
      title: metaTitle || deriveBookTitle(fileName),
      author: metaAuthor || extractAuthor(text),
      format: 'PDF',
      encoding: 'UTF-8',
    }
  } finally {
    try {
      await doc.destroy()
    } catch {
      // ignore cleanup errors
    }
  }
}
