import { nextTick } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import { useEditorStore } from '../stores/editor'
import { editorRef, setSourceMode, sourceMode } from './useEditor'
import { currentPalette } from './useTheme'
import { showToast } from './useToast'
import { baseName } from './useFiles'
import { settings } from './useSettings'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildHtmlDocument(title: string, bodyHtml: string): string {
  const palette = currentPalette()
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  :root {
    --background: ${palette.background};
    --foreground: ${palette.foreground};
    --panel: ${palette.panel};
    --border: ${palette.border};
    --muted: ${palette.muted};
    --primary: ${palette.primary};
    --selection: ${palette.selection};
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: var(--background); color: var(--foreground); }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .markdown-body {
    max-width: 820px;
    margin: 0 auto;
    padding: 48px 24px 64px;
    font-size: 16px;
    line-height: 1.75;
    word-break: break-word;
  }
  .markdown-body > * + * { margin-top: 0.75em; }
  .markdown-body h1, .markdown-body h2, .markdown-body h3,
  .markdown-body h4, .markdown-body h5, .markdown-body h6 {
    font-weight: 700; line-height: 1.3; margin-top: 1.4em; margin-bottom: 0.2em;
  }
  .markdown-body h1 { font-size: 2em; }
  .markdown-body h2 { font-size: 1.5em; }
  .markdown-body h3 { font-size: 1.25em; }
  .markdown-body h4 { font-size: 1.1em; }
  .markdown-body h5 { font-size: 1em; }
  .markdown-body h6 { font-size: 0.9em; color: var(--muted); }
  .markdown-body ul, .markdown-body ol { padding-left: 1.5em; }
  .markdown-body ul { list-style: disc; }
  .markdown-body ol { list-style: decimal; }
  .markdown-body li > p { margin: 0; }
  .markdown-body li + li { margin-top: 0.25em; }
  .markdown-body ul[data-type="taskList"] { list-style: none; padding-left: 0; }
  .markdown-body ul[data-type="taskList"] li { display: flex; align-items: flex-start; gap: 0.5rem; }
  .markdown-body ul[data-type="taskList"] li > label { margin-top: 0.32em; }
  .markdown-body ul[data-type="taskList"] li > div { flex: 1; min-width: 0; }
  .markdown-body ul[data-type="taskList"] li[data-checked="true"] > div { color: var(--muted); text-decoration: line-through; }
  .markdown-body blockquote { border-left: 3px solid var(--border); padding-left: 1em; color: var(--muted); }
  .markdown-body code {
    background: var(--panel); border: 1px solid var(--border); border-radius: 4px; padding: 0.1em 0.35em;
    font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace; font-size: 0.875em;
  }
  .markdown-body pre {
    background: var(--panel); border: 1px solid var(--border); border-radius: 8px;
    padding: 1em; overflow-x: auto; line-height: 1.5;
  }
  .markdown-body pre code { background: none; border: none; padding: 0; }
  .markdown-body a { color: var(--primary); text-decoration: underline; text-underline-offset: 2px; }
  .markdown-body hr { border: none; border-top: 1px solid var(--border); margin: 1.5em 0; }
  .markdown-body table { border-collapse: collapse; width: 100%; margin: 1em 0; }
  .markdown-body th, .markdown-body td { border: 1px solid var(--border); padding: 0.4em 0.6em; text-align: left; }
  .markdown-body th { background: var(--panel); font-weight: 600; }
  .markdown-body td > p, .markdown-body th > p { margin: 0; }
  .markdown-body img { max-width: 100%; border-radius: 6px; }
  .markdown-body .tableWrapper { overflow-x: auto; }
</style>
</head>
<body>
<article class="markdown-body">
${bodyHtml}
</article>
</body>
</html>
`
}

export async function exportHtml() {
  if (!isTauri()) {
    showToast('导出功能仅在桌面端可用', 'error')
    return
  }
  const store = useEditorStore()
  const tab = store.activeTab
  const editor = editorRef.value
  if (!tab || !editor) return
  if (sourceMode.value) setSourceMode(false)
  const title = tab.title.replace(/\.(md|markdown|txt)$/i, '') || '未命名'
  const html = buildHtmlDocument(title, editor.getHTML())
  const defaultPath = tab.path
    ? tab.path.replace(/\.[^./\\]+$/, '.html')
    : `${title}.html`
  try {
    const chosen = await save({
      filters: [{ name: 'HTML', extensions: ['html', 'htm'] }],
      defaultPath,
    })
    if (typeof chosen !== 'string') return
    await invoke('save_markdown', { path: chosen, content: html })
    showToast(`已导出 HTML：${baseName(chosen)}`, 'success')
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}

function applyPdfPrintStyle() {
  const pdf = settings.pdf
  let style = document.getElementById('opentypora-pdf-page-style') as HTMLStyleElement | null
  if (!style) {
    style = document.createElement('style')
    style.id = 'opentypora-pdf-page-style'
    document.head.appendChild(style)
  }
  const pageSize = pdf.pageSize.toLowerCase()
  const margins = `${pdf.marginTop}mm ${pdf.marginRight}mm ${pdf.marginBottom}mm ${pdf.marginLeft}mm`
  const colorAdjust = pdf.printBackground ? 'exact' : 'economy'
  const backgroundRule = pdf.printBackground
    ? ''
    : '.tiptap-prose pre, .tiptap-prose code, .tiptap-prose th { background: transparent !important; }'
  style.textContent = `@page { size: ${pageSize} ${pdf.orientation}; margin: ${margins}; }
@media print {
  html, body, #app, .app-root, .app-main { -webkit-print-color-adjust: ${colorAdjust} !important; print-color-adjust: ${colorAdjust} !important; }
  .tiptap-prose h1, .tiptap-prose h2, .tiptap-prose h3, .tiptap-prose h4, .tiptap-prose h5, .tiptap-prose h6 { break-after: avoid; page-break-after: avoid; }
  .tiptap-prose pre, .tiptap-prose table, .tiptap-prose blockquote, .tiptap-prose img, .tiptap-prose ul[data-type="taskList"] li { break-inside: avoid; page-break-inside: avoid; }
  ${backgroundRule}
}`
}

export async function exportPdf() {
  if (sourceMode.value) setSourceMode(false)
  applyPdfPrintStyle()
  await nextTick()
  window.print()
}