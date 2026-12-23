/** POSIX-style path helpers shared by relative-path embedding and annotation files. */

export function toPosixPath(path: string): string {
  return path.replace(/\\/g, '/')
}

export function isAbsolutePath(path: string): boolean {
  const posix = toPosixPath(path)
  return /^[a-zA-Z]:\//.test(posix) || (posix.startsWith('/') && !posix.startsWith('//'))
}

/** Collapse "." and ".." segments while keeping the absolute prefix when present. */
export function normalizePosixPath(path: string): string {
  const posix = toPosixPath(path)
  const driveMatch = /^([a-zA-Z]:)\//.exec(posix)
  const drive = driveMatch ? driveMatch[1] : ''
  const absolute = Boolean(drive) || posix.startsWith('/')
  const rest = drive ? posix.slice(drive.length) : posix
  const stack: string[] = []
  for (const part of rest.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (stack.length > 0 && stack[stack.length - 1] !== '..') stack.pop()
      else if (!absolute) stack.push('..')
    } else {
      stack.push(part)
    }
  }
  const joined = stack.join('/')
  if (drive) return `${drive}/${joined}`
  if (absolute) return `/${joined}`
  return joined
}

export function dirnameOf(path: string): string {
  const posix = normalizePosixPath(path)
  const index = posix.lastIndexOf('/')
  if (index === -1) return ''
  if (index === 0) return '/'
  const dir = posix.slice(0, index)
  if (/^[a-zA-Z]:$/.test(dir)) return `${dir}/`
  return dir
}

export function baseNameOf(path: string): string {
  const posix = toPosixPath(path).replace(/\/+$/, '')
  const index = posix.lastIndexOf('/')
  return index === -1 ? posix : posix.slice(index + 1)
}

export function fileStemOf(path: string): string {
  const name = baseNameOf(path)
  return name.replace(/\.[^.]+$/, '')
}

/** Resolve a relative path against the directory of `fromFile`; absolute inputs pass through. */
export function resolveRelativePath(fromFile: string, relative: string): string {
  const raw = toPosixPath(relative).trim()
  if (isAbsolutePath(raw)) return normalizePosixPath(raw)
  const base = dirnameOf(fromFile)
  if (!base) return normalizePosixPath(raw)
  const prefix = base.endsWith('/') ? base : `${base}/`
  return normalizePosixPath(`${prefix}${raw}`)
}

/** Compute a path relative to the directory of `fromFile`. Returns null across drives. */
export function relativePathBetween(fromFile: string, target: string): string | null {
  const from = normalizePosixPath(fromFile)
  const to = normalizePosixPath(target)
  const fromDir = dirnameOf(from)
  const fromParts = fromDir.split('/')
  const toParts = to.split('/')
  const fromDrive = /^[a-zA-Z]:$/.test(fromParts[0] ?? '')
  const toDrive = /^[a-zA-Z]:$/.test(toParts[0] ?? '')
  if (fromDrive !== toDrive) return null
  if (fromDrive && fromParts[0].toLowerCase() !== toParts[0].toLowerCase()) return null
  let common = 0
  while (
    common < fromParts.length &&
    common < toParts.length - 1 &&
    fromParts[common].toLowerCase() === toParts[common].toLowerCase()
  ) {
    common++
  }
  const up = fromParts.length - common
  const rest = toParts.slice(common).join('/')
  const parts: string[] = []
  for (let i = 0; i < up; i++) parts.push('..')
  if (rest) parts.push(rest)
  return parts.join('/') || baseNameOf(to)
}

/** Decode percent-encoded characters commonly found in Markdown link targets. */
export function decodePathReference(value: string): string {
  const raw = value.trim()
  if (!/%[0-9A-Fa-f]{2}/.test(raw)) return raw
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}
