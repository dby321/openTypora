/** Scan lines and return the offset of the first line matching `matcher` outside fenced code blocks. */
export function findLineOutsideFences(
  src: string,
  matcher: (line: string) => boolean,
): number {
  let fence: { char: string; len: number } | null = null
  let offset = 0
  let lineStart = 0
  for (let i = 0; i <= src.length; i++) {
    if (i < src.length && src[i] !== '\n') continue
    const line = src.slice(lineStart, i)
    const fenceMatch = /^[ \t]*(\`{3,}|~{3,})/.exec(line)
    if (fenceMatch) {
      const marker = fenceMatch[1]
      const char = marker[0]
      if (!fence) {
        fence = { char, len: marker.length }
      } else if (fence.char === char && marker.length >= fence.len) {
        fence = null
      }
      offset = i + 1
      lineStart = i + 1
      continue
    }
    if (!fence && matcher(line)) return lineStart
    offset = i + 1
    lineStart = i + 1
  }
  return -1
}

/** Find the first single (non-doubled, unescaped) delimiter in inline source. */
export function findSingleDelimiter(src: string, char: string): number {
  for (let i = 0; i < src.length; i++) {
    if (src[i] !== char) continue
    if (i > 0 && src[i - 1] === '\\') continue
    if (src[i + 1] === char) {
      i++
      continue
    }
    if (i > 0 && src[i - 1] === char) continue
    const closing = findClosingDelimiter(src, char, i + 1)
    if (closing !== -1) return i
  }
  return -1
}

export function findClosingDelimiter(src: string, char: string, from: number): number {
  for (let j = from; j < src.length; j++) {
    if (src[j] === '\n') return -1
    if (src[j] !== char) continue
    if (j > 0 && src[j - 1] === '\\') continue
    if (src[j + 1] === char) {
      j++
      continue
    }
    return j
  }
  return -1
}
