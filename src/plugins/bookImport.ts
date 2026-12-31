import {
  BOOK_ACCEPT,
  BOOK_FORMAT_LABELS,
  detectBookFormat,
  isSupportedBookFile,
  parseBookBuffer,
  type BookFormat,
  type ParsedBook,
} from './bookFormats'

export async function importBookFile(
  fileName: string,
  input: ArrayBuffer | Uint8Array,
  mime = '',
): Promise<ParsedBook> {
  const format = detectBookFormat(fileName, mime)
  if (!format) {
    throw new Error('不支持的文件格式；支持 TXT、EPUB、MOBI、AZW3、PDF、FB2、DOCX、HTML、RTF 等')
  }
  if (format === 'PDF') {
    const { parsePdfBook } = await import('./pdfImport')
    return parsePdfBook(fileName, input)
  }
  return parseBookBuffer(fileName, input, mime)
}

export { BOOK_ACCEPT, BOOK_FORMAT_LABELS, detectBookFormat, isSupportedBookFile }
export type { BookFormat, ParsedBook }
