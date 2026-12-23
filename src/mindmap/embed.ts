import { invoke, isTauri } from '@tauri-apps/api/core'
import type { MindMapDocument } from './types'
import { base64ToBytes, importXMindBytes } from './xmindFile'
import { buildMindmapSvg } from './export'
import {
  decodePathReference,
  isAbsolutePath,
  normalizePosixPath,
  resolveRelativePath,
} from '../utils/path'

/** Whether a Markdown link target points to a local XMind archive. */
export function isXmindPath(path: string): boolean {
  const clean = decodePathReference(path).split(/[?#]/)[0] ?? ''
  return /\.xmind$/i.test(clean)
}

/** Resolve an XMind reference against the directory of the active Markdown file. */
export function resolveXmindPath(
  src: string,
  docPath: string | null,
): { abs: string | null; error: string | null } {
  const raw = decodePathReference(src).trim()
  if (!raw) return { abs: null, error: '未指定 XMind 文件路径' }
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[a-zA-Z]:[\\/]/.test(raw)) {
    return { abs: null, error: '仅支持本地 .xmind 文件路径' }
  }
  if (isAbsolutePath(raw)) return { abs: normalizePosixPath(raw), error: null }
  if (!docPath) return { abs: null, error: '请先保存当前文档，以便解析相对路径' }
  return { abs: resolveRelativePath(docPath, raw), error: null }
}

export async function readXmindDocumentFromPath(absPath: string): Promise<MindMapDocument> {
  if (!isTauri()) throw new Error('读取本地 XMind 文件仅在桌面端可用')
  const base64 = await invoke<string>('read_binary_base64', { path: absPath })
  return importXMindBytes(base64ToBytes(base64))
}

export interface XmindRenderResult {
  svg: string
  width: number
  height: number
  sheetTitle: string
  sheetCount: number
}

export function renderXmindSvg(
  doc: MindMapDocument,
  isDark: boolean,
  sheetIndex = 0,
): XmindRenderResult {
  const sheets = doc.sheets || []
  if (sheets.length === 0) throw new Error('XMind 文件中没有画布')
  const index = Math.max(0, Math.min(sheetIndex, sheets.length - 1))
  const sheet = sheets[index]
  const { svg, width, height } = buildMindmapSvg(sheet, isDark)
  return {
    svg,
    width,
    height,
    sheetTitle: sheet.title || '',
    sheetCount: sheets.length,
  }
}
